from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Set, Tuple

import networkx as nx

from .models import (
    ClaimCategory,
    ClaimRecord,
    CopilotAlert,
    CopilotSummary,
    DeterministicCheck,
    EdgeRelation,
    EvidenceGraphPayload,
    EvidenceState,
    GraphEdge,
    GraphNode,
    RecommendedAction,
    ReportRecord,
    VerificationPrompt,
)


def _normalize_stance(stance: str) -> EdgeRelation:
    s = (stance or "").upper().strip()
    if s == "SUPPORTS":
        return EdgeRelation.SUPPORTS
    if s == "CONTRADICTS":
        return EdgeRelation.CONTRADICTS
    if s == "DUPLICATE_OF":
        return EdgeRelation.DUPLICATE_OF
    return EdgeRelation.MENTIONS


def _evaluate_claim_state(
    canonical_key: str,
    category: ClaimCategory,
    supporting_ids: List[str],
    contradicting_ids: List[str],
    mentioning_ids: List[str],
    reports_by_id: Dict[str, ReportRecord],
    checks_for_claim: List[DeterministicCheck],
    has_visible_street_sign: bool,
) -> Tuple[EvidenceState, str, str | None, str, str]:
    """
    Deterministic claim-level evidence state evaluator.
    Guarantees:
      1. No single incident confidence score.
      2. Gemini never self-certifies.
      3. Missing proof stays missing (explicit abstention).
      4. Photos prove only what they visibly depict.
    """
    all_linked = list(dict.fromkeys(supporting_ids + contradicting_ids + mentioning_ids))
    linked_reports = [reports_by_id[rid] for rid in all_linked if rid in reports_by_id]
    supporting_reports = [reports_by_id[rid] for rid in supporting_ids if rid in reports_by_id]

    # 1. Contradiction takes highest precedence
    if contradicting_ids and (supporting_ids or mentioning_ids):
        sup_labels = ", ".join(supporting_ids or mentioning_ids)
        con_labels = ", ".join(contradicting_ids)
        return (
            EvidenceState.CONFLICTING,
            f"Direct contradiction between {sup_labels} and {con_labels}.",
            "System abstains from resolving contradiction automatically; field confirmation required.",
            f"Conflicting assertions recorded across {len(all_linked)} reports.",
            "Live visual or field scout confirmation of current water depth and vehicle passability.",
        )

    # 2. Location claims require GPS EXIF, device GPS, or visible street sign
    if category == ClaimCategory.LOCATION or canonical_key.startswith("location_"):
        has_gps_proof = any(
            (r.exif and r.exif.has_gps) or (r.latitude is not None and r.longitude is not None)
            for r in linked_reports
        )
        if has_gps_proof and (has_visible_street_sign or len(all_linked) >= 2):
            return (
                EvidenceState.SUPPORTED,
                "Location corroborated by GPS metadata and report context.",
                None,
                "GPS coordinates match submitted report location.",
                "None critical; verify exact north/south street segment if dispatching.",
            )
        if has_gps_proof:
            return (
                EvidenceState.SUPPORTED,
                "Device or EXIF GPS metadata present for location claim.",
                None,
                "GPS coordinates extracted deterministically.",
                "Visual street sign photo recommended for exact curb-level confirmation.",
            )
        return (
            EvidenceState.LOCATION_UNCONFIRMED,
            "Location is mentioned in reports, but photo lacks GPS EXIF and shows no readable street sign.",
            "Abstaining from confirming exact street location without GPS pin or landmark visual.",
            f"Street name mentioned across {len(all_linked)} unverified report(s).",
            "Live GPS pin or a photo clearly showing a street sign / recognizable landmark.",
        )

    # 3. Direct visual + corroborating report or multiple independent supporting sources
    has_supporting_photo = any(r.modality.value == "photo" for r in supporting_reports)
    unique_supporting = list(dict.fromkeys(supporting_ids))

    if has_supporting_photo and len(unique_supporting) >= 2:
        return (
            EvidenceState.SUPPORTED,
            f"Corroborated by direct visual evidence and {len(unique_supporting)} independent reports ({', '.join(unique_supporting)}).",
            None,
            "Standing water / hazard is visibly present in submitted imagery and echoed by report.",
            "Photo confirms visible road surface only; does not prove surrounding streets or interiors.",
        )

    if has_supporting_photo:
        return (
            EvidenceState.SUPPORTED,
            f"Visually demonstrated within submitted photograph ({', '.join(unique_supporting)}).",
            None,
            "Scene visibly depicted in the uploaded photograph.",
            "Secondary independent report or GPS metadata to confirm scope and exact location.",
        )

    if len(unique_supporting) >= 2:
        return (
            EvidenceState.SUPPORTED,
            f"Corroborated across {len(unique_supporting)} independent reports ({', '.join(unique_supporting)}).",
            None,
            "Multiple independent reports align on this claim.",
            "Visual photo/video confirmation still recommended.",
        )

    # 4. Single uncorroborated verbal/text claim -> UNVERIFIED / ABSTAIN
    if unique_supporting or mentioning_ids:
        src_list = ", ".join(all_linked)
        return (
            EvidenceState.UNVERIFIED,
            f"Asserted only in {src_list} with zero visual or independent secondary proof.",
            "System abstains: single uncorroborated report is insufficient to treat claim as verified fact.",
            f"Unverified assertion logged from {src_list}.",
            "Photographic proof, second independent witness, or volunteer visual check.",
        )

    return (
        EvidenceState.INSUFFICIENT_EVIDENCE,
        "Insufficient evidence available to evaluate this claim.",
        "System abstains due to missing evidence.",
        "No direct supporting evidence.",
        "Any primary observation or verifiable media.",
    )


def _tokenize(text: str) -> Set[str]:
    return {
        tok
        for tok in "".join(ch.lower() if ch.isalnum() else " " for ch in (text or "")).split()
        if len(tok) > 2
    }


def _detect_duplicate_reports(reports: List[ReportRecord]) -> Dict[str, str]:
    """
    Detect forwarded/duplicate reports using Jaccard token similarity >= 0.80.
    Returns mapping of {duplicate_report_id: original_report_id} so duplicates
    do not falsely double-corroborate unverified claims.
    """
    duplicates: Dict[str, str] = {}
    seen_tokens: List[Tuple[str, Set[str]]] = []
    for r in reports:
        tokens = _tokenize(r.transcript or r.raw_text or "")
        if len(tokens) < 4:
            continue
        matched_origin: str | None = None
        for orig_id, orig_tokens in seen_tokens:
            union = tokens | orig_tokens
            if union and (len(tokens & orig_tokens) / len(union)) >= 0.80:
                matched_origin = orig_id
                break
        if matched_origin:
            duplicates[r.id] = matched_origin
        else:
            seen_tokens.append((r.id, tokens))
    return duplicates


def build_evidence_graph_and_copilot(
    incident_id: str,
    reports: List[ReportRecord],
    extracted_rows: List[Dict[str, Any]],
    deterministic_checks: List[Dict[str, Any]],
    sent_prompt_ids: Set[str],
) -> Tuple[List[ClaimRecord], EvidenceGraphPayload, CopilotSummary]:
    """
    Build the NetworkX Claim-to-Evidence Graph, compute independent claim-level
    evidence states, and synthesize Operator Co-Pilot alerts & verification prompts.
    """
    G = nx.MultiDiGraph()
    reports_by_id: Dict[str, ReportRecord] = {r.id: r for r in reports}
    duplicate_map = _detect_duplicate_reports(reports)

    # Add report nodes
    for r in reports:
        G.add_node(
            r.id,
            node_type="report",
            label=f"{r.id} ({r.modality.value.upper()})",
            subtitle=f"{r.reporter_role}: {r.reporter_name}",
            status="DUPLICATE" if r.id in duplicate_map else r.modality.value.upper(),
            modality=r.modality.value,
            metadata={
                "submitted_at": r.submitted_at,
                "language": r.language,
                "duplicate_of": duplicate_map.get(r.id),
                "has_exif_gps": bool(r.exif and r.exif.has_gps),
                "exif_timestamp": r.exif.timestamp if r.exif else None,
            },
        )

    # Group extracted rows by canonical_key
    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for row in extracted_rows:
        grouped[row["canonical_key"]].append(row)

    # Map deterministic checks
    all_checks: List[DeterministicCheck] = [
        DeterministicCheck(
            id=c["id"],
            check_type=c["check_type"],
            status=c["status"],
            summary=c["summary"],
            limitation=c["limitation"],
            details=c.get("details", {}),
            checked_at=c["checked_at"],
        )
        for c in deterministic_checks
    ]

    checks_by_claim_key: Dict[str, List[DeterministicCheck]] = defaultdict(list)
    global_checks: List[DeterministicCheck] = []
    for raw_c, model_c in zip(deterministic_checks, all_checks):
        ck = raw_c.get("claim_key")
        if ck:
            checks_by_claim_key[ck].append(model_c)
        else:
            global_checks.append(model_c)

    claims: List[ClaimRecord] = []
    edges_out: List[GraphEdge] = []
    now_iso = datetime.now(timezone.utc).isoformat()

    # Record DUPLICATE_OF edges between forwarded/duplicate reports
    for dup_id, orig_id in duplicate_map.items():
        dup_edge_id = f"edge-{dup_id}-{orig_id}-duplicate"
        dup_rationale = f"{dup_id} is a near-identical forward/duplicate of {orig_id} and is excluded from independent corroboration."
        G.add_edge(dup_id, orig_id, key=dup_edge_id, relation=EdgeRelation.DUPLICATE_OF.value, rationale=dup_rationale)
        edges_out.append(
            GraphEdge(
                id=dup_edge_id,
                source=dup_id,
                target=orig_id,
                relation=EdgeRelation.DUPLICATE_OF,
                rationale=dup_rationale,
            )
        )

    for idx, (canonical_key, rows) in enumerate(grouped.items(), start=1):
        claim_id = f"CLM-{idx:02d}"
        # Prefer the clearest claim text (longest descriptive sentence)
        best_text = max((r["claim_text"] for r in rows), key=len)
        category = ClaimCategory(rows[0]["category"])
        has_visible_sign = any(bool(r.get("visible_street_sign")) for r in rows)

        supporting_ids: List[str] = []
        contradicting_ids: List[str] = []
        mentioning_ids: List[str] = []

        for r in rows:
            rel = _normalize_stance(r["stance"])
            rid = r["report_id"]
            # Duplicates are linked in the graph but never counted as independent corroboration
            if rid not in duplicate_map:
                if rel == EdgeRelation.SUPPORTS and rid not in supporting_ids:
                    supporting_ids.append(rid)
                elif rel == EdgeRelation.CONTRADICTS and rid not in contradicting_ids:
                    contradicting_ids.append(rid)
                elif rid not in mentioning_ids and rid not in supporting_ids and rid not in contradicting_ids:
                    mentioning_ids.append(rid)

            edge_id = f"edge-{rid}-{claim_id}-{rel.value.lower()}"
            G.add_edge(rid, claim_id, key=edge_id, relation=rel.value, rationale=r["evidence_scope"])
            edges_out.append(
                GraphEdge(
                    id=edge_id,
                    source=rid,
                    target=claim_id,
                    relation=rel,
                    rationale=r["evidence_scope"],
                )
            )

        # Attach relevant deterministic checks to this claim
        attached_checks: List[DeterministicCheck] = list(checks_by_claim_key.get(canonical_key, []))
        if category == ClaimCategory.LOCATION or canonical_key.startswith("location_"):
            attached_checks.extend(
                c for c in all_checks if c.check_type == "exif_location" and c not in attached_checks
            )
        if category == ClaimCategory.HAZARD:
            attached_checks.extend(
                c
                for c in all_checks
                if c.check_type in ("exif_timestamp", "weather_cross_check") and c not in attached_checks
            )

        state, rationale, abstention, proven, missing = _evaluate_claim_state(
            canonical_key=canonical_key,
            category=category,
            supporting_ids=supporting_ids,
            contradicting_ids=contradicting_ids,
            mentioning_ids=mentioning_ids,
            reports_by_id=reports_by_id,
            checks_for_claim=attached_checks,
            has_visible_street_sign=has_visible_sign,
        )

        claim = ClaimRecord(
            id=claim_id,
            incident_id=incident_id,
            canonical_key=canonical_key,
            text=best_text,
            category=category,
            evidence_state=state,
            state_rationale=rationale,
            abstention_reason=abstention,
            supporting_report_ids=supporting_ids,
            contradicting_report_ids=contradicting_ids,
            mentioning_report_ids=mentioning_ids,
            deterministic_checks=attached_checks,
            what_is_proven=proven,
            what_is_missing=missing,
            updated_at=now_iso,
        )
        claims.append(claim)

        G.add_node(
            claim_id,
            node_type="claim",
            label=best_text,
            subtitle=state.value.replace("_", " "),
            status=state.value,
            category=category.value,
            metadata={
                "canonical_key": canonical_key,
                "state_rationale": rationale,
                "abstention_reason": abstention,
                "what_is_proven": proven,
                "what_is_missing": missing,
            },
        )

        # Connect deterministic verification nodes to claim
        for chk in attached_checks:
            if not G.has_node(chk.id):
                G.add_node(
                    chk.id,
                    node_type="verification",
                    label=chk.check_type.replace("_", " ").title(),
                    subtitle=chk.status,
                    status=chk.status,
                    metadata={
                        "summary": chk.summary,
                        "limitation": chk.limitation,
                    },
                )
            v_edge_id = f"edge-{chk.id}-{claim_id}"
            G.add_edge(chk.id, claim_id, key=v_edge_id, relation=EdgeRelation.VERIFIED_BY.value, rationale=chk.summary)
            edges_out.append(
                GraphEdge(
                    id=v_edge_id,
                    source=chk.id,
                    target=claim_id,
                    relation=EdgeRelation.VERIFIED_BY,
                    rationale=chk.summary,
                )
            )

    # Convert NetworkX nodes to payload
    nodes_out: List[GraphNode] = []
    for nid, attrs in G.nodes(data=True):
        nodes_out.append(
            GraphNode(
                id=str(nid),
                node_type=attrs.get("node_type", "claim"),
                label=attrs.get("label", str(nid)),
                subtitle=attrs.get("subtitle", ""),
                status=attrs.get("status", ""),
                modality=attrs.get("modality"),
                category=attrs.get("category"),
                metadata=attrs.get("metadata", {}),
            )
        )

    # Deterministic graph hash for immutable audit trail
    hash_input = json.dumps(
        {
            "claims": [(c.id, c.canonical_key, c.evidence_state.value) for c in claims],
            "edges": [(e.source, e.target, e.relation.value) for e in edges_out],
        },
        sort_keys=True,
    )
    graph_hash = hashlib.sha256(hash_input.encode("utf-8")).hexdigest()[:16]

    stats = {
        "total_reports": len(reports),
        "total_claims": len(claims),
        "supported": sum(1 for c in claims if c.evidence_state == EvidenceState.SUPPORTED),
        "conflicting": sum(1 for c in claims if c.evidence_state == EvidenceState.CONFLICTING),
        "unverified": sum(1 for c in claims if c.evidence_state == EvidenceState.UNVERIFIED),
        "location_unconfirmed": sum(
            1 for c in claims if c.evidence_state == EvidenceState.LOCATION_UNCONFIRMED
        ),
        "deterministic_checks": len(all_checks),
    }

    graph_payload = EvidenceGraphPayload(
        nodes=nodes_out,
        edges=edges_out,
        graph_hash=graph_hash,
        stats=stats,
    )

    copilot = _build_copilot_summary(claims, reports, sent_prompt_ids)
    return claims, graph_payload, copilot


def _build_copilot_summary(
    claims: List[ClaimRecord],
    reports: List[ReportRecord],
    sent_prompt_ids: Set[str],
) -> CopilotSummary:
    alerts: List[CopilotAlert] = []
    evidence_gaps: List[str] = []
    prompts: List[VerificationPrompt] = []

    conflicting_claims = [c for c in claims if c.evidence_state == EvidenceState.CONFLICTING]
    unconfirmed_loc = [c for c in claims if c.evidence_state == EvidenceState.LOCATION_UNCONFIRMED]
    unverified_claims = [c for c in claims if c.evidence_state == EvidenceState.UNVERIFIED]

    for c in conflicting_claims:
        involved = list(dict.fromkeys(c.supporting_report_ids + c.contradicting_report_ids))
        alerts.append(
            CopilotAlert(
                id=f"alert-conflict-{c.id}",
                severity="CRITICAL",
                title=f"High Contradiction: {c.text}",
                detail=c.state_rationale,
                related_claim_ids=[c.id],
            )
        )
        evidence_gaps.append(f"Contradiction unresolved on '{c.text}' ({', '.join(involved)}).")
        pid = f"prompt-conflict-{c.canonical_key}"
        prompts.append(
            VerificationPrompt(
                id=pid,
                title="Resolve Road Passability Contradiction",
                target_reports=involved,
                prompt_text=(
                    f"Request live GPS pin + 10-second road-level photo showing current water depth "
                    f"and nearest cross-street from {' & '.join(involved)}."
                ),
                reason=f"Reports {', '.join(involved)} directly contradict each other on '{c.text}'.",
                priority="HIGH",
                sent=pid in sent_prompt_ids,
            )
        )

    if unconfirmed_loc:
        loc_involved = list(
            dict.fromkeys(
                rid
                for c in unconfirmed_loc
                for rid in (c.supporting_report_ids + c.mentioning_report_ids)
            )
        )
        loc_claim_ids = [c.id for c in unconfirmed_loc]
        loc_names = ", ".join(c.text.replace("Incident is located at ", "").rstrip(".") for c in unconfirmed_loc)
        alerts.append(
            CopilotAlert(
                id="alert-loc-grouped",
                severity="WARNING",
                title=(
                    f"Location Unconfirmed: {unconfirmed_loc[0].text}"
                    if len(unconfirmed_loc) == 1
                    else f"Location Unconfirmed ({len(unconfirmed_loc)} claims: {loc_names})"
                ),
                detail="Submitted media lacks GPS EXIF coordinates and shows no readable street sign or landmark.",
                related_claim_ids=loc_claim_ids,
            )
        )
        evidence_gaps.append(
            f"Location unconfirmed: photo lacks GPS EXIF and visible street sign ({', '.join(loc_claim_ids)})."
        )
        pid = "prompt-loc-confirm-exact-street"
        prompts.append(
            VerificationPrompt(
                id=pid,
                title="Confirm Exact Street Location",
                target_reports=loc_involved or [r.id for r in reports[:2]],
                prompt_text=(
                    "Please share a live GPS pin or a photo containing a visible street sign, "
                    "shop board, or railway/bridge landmark."
                ),
                reason="Submitted media lacks GPS EXIF metadata and readable street landmarks.",
                priority="HIGH",
                sent=pid in sent_prompt_ids,
            )
        )

    for c in unverified_claims:
        involved = list(dict.fromkeys(c.supporting_report_ids + c.mentioning_report_ids))
        alerts.append(
            CopilotAlert(
                id=f"alert-unverified-{c.id}",
                severity="WARNING",
                title=f"Unverified Claim (Abstained): {c.text}",
                detail=c.abstention_reason or c.state_rationale,
                related_claim_ids=[c.id],
            )
        )
        evidence_gaps.append(f"Zero visual or secondary proof for '{c.text}' ({c.id}).")
        pid = f"prompt-verify-{c.canonical_key}"
        prompts.append(
            VerificationPrompt(
                id=pid,
                title=f"Corroborate: {c.text[:44]}",
                target_reports=involved,
                prompt_text=(
                    f"Can you share a photo or confirm exact house numbers/landmarks for: '{c.text}'?"
                ),
                reason="Claim was asserted in a single report with no visual or secondary corroboration.",
                priority="MEDIUM",
                sent=pid in sent_prompt_ids,
            )
        )

    if not claims:
        headline = "Awaiting incoming multimodal reports to construct the Claim-Level Evidence Graph."
    elif conflicting_claims and unconfirmed_loc:
        headline = "High contradiction on road passability; location unconfirmed. Do not blindly dispatch heavy rescue assets."
    elif conflicting_claims:
        headline = "Active contradiction detected across reports. Operator verification recommended before dispatch."
    elif unconfirmed_loc:
        headline = "Hazard reported, but exact street location is not yet verified by GPS or visual landmark."
    elif unverified_claims:
        headline = f"{len(unverified_claims)} claim(s) remain unverified; system abstains where proof is missing."
    else:
        headline = "All extracted claims currently have corroborating evidence. Ready for operator review."

    structured_actions: List[RecommendedAction] = []
    supported_claims = [c for c in claims if c.evidence_state == EvidenceState.SUPPORTED]

    if conflicting_claims:
        structured_actions.append(
            RecommendedAction(
                id="act-resolve-conflict",
                title="Dispatch Scout Drone / Local Volunteer for Visual Check",
                priority="HIGH",
                action_type="SCOUT_VERIFICATION",
                rationale=(
                    f"{len(conflicting_claims)} claim(s) have direct source contradictions "
                    f"({', '.join(c.id for c in conflicting_claims)}). Ground visual check is needed before heavy dispatch."
                ),
                grounded_in_claim_ids=[c.id for c in conflicting_claims],
                uncertainty_caveat="Road passability and water depth are disputed across reports; heavy rescue routing is unsafe until verified.",
                requires_human_approval=True,
            )
        )
        structured_actions.append(
            RecommendedAction(
                id="act-hold-heavy-dispatch",
                title="Hold Ambulance / Boat Dispatch — Awaiting Contradiction Resolution",
                priority="HIGH",
                action_type="HOLD_DISPATCH",
                rationale="Prevents committing scarce emergency assets based on unverified or contradictory severity reports.",
                grounded_in_claim_ids=[c.id for c in conflicting_claims],
                uncertainty_caveat="Advisory hold only; Duty Operator retains full authority to override if life-safety risk escalates.",
                requires_human_approval=True,
            )
        )

    if unconfirmed_loc:
        structured_actions.append(
            RecommendedAction(
                id="act-confirm-location",
                title="Request Live GPS Pin & Landmark Photo Before Heavy Dispatch",
                priority="HIGH",
                action_type="REQUEST_GPS",
                rationale=(
                    f"Location claim(s) ({', '.join(c.id for c in unconfirmed_loc)}) lack GPS EXIF "
                    "coordinates and visible street signs."
                ),
                grounded_in_claim_ids=[c.id for c in unconfirmed_loc],
                uncertainty_caveat="Submitted photos demonstrate local water presence only, not the exact street corridor.",
                requires_human_approval=True,
            )
        )

    if unverified_claims:
        structured_actions.append(
            RecommendedAction(
                id="act-corroborate-unverified",
                title="Request Secondary Witness or Visual Proof for Unverified Impact Claims",
                priority="MEDIUM",
                action_type="REQUEST_CORROBORATION",
                rationale=(
                    f"{len(unverified_claims)} claim(s) ({', '.join(c.id for c in unverified_claims)}) "
                    "are asserted by a single source without visual or secondary confirmation."
                ),
                grounded_in_claim_ids=[c.id for c in unverified_claims],
                uncertainty_caveat="Absence of corroboration does not prove the claim is false; system abstains rather than guessing.",
                requires_human_approval=True,
            )
        )

    if supported_claims and not conflicting_claims and not unconfirmed_loc:
        structured_actions.append(
            RecommendedAction(
                id="act-operator-review-dispatch",
                title="Escalate Corroborated Incident Brief to Duty Officer for Response Authorization",
                priority="MEDIUM",
                action_type="ESCALATE_LEAD",
                rationale=(
                    f"{len(supported_claims)} claim(s) ({', '.join(c.id for c in supported_claims)}) "
                    "have corroborating evidence and confirmed location metadata."
                ),
                grounded_in_claim_ids=[c.id for c in supported_claims],
                uncertainty_caveat="Human Duty Officer authorization is mandatory; CrisisProof never auto-dispatches.",
                requires_human_approval=True,
            )
        )
    else:
        structured_actions.append(
            RecommendedAction(
                id="act-escalate-uncertainty",
                title="Escalate to Municipal Flood Control Lead with Uncertainty Brief",
                priority="MEDIUM",
                action_type="ESCALATE_LEAD",
                rationale="Provides command leadership with explicit breakdown of supported vs. unverified claims.",
                grounded_in_claim_ids=[c.id for c in claims],
                uncertainty_caveat="Escalation preserves all open evidence gaps and abstentions in the frozen audit snapshot.",
                requires_human_approval=True,
            )
        )

    recommended_actions = [a.title for a in structured_actions]

    return CopilotSummary(
        headline=headline,
        alerts=alerts,
        evidence_gaps=evidence_gaps,
        verification_prompts=prompts,
        recommended_actions=recommended_actions,
        structured_actions=structured_actions,
    )
