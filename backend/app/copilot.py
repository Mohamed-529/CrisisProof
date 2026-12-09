from __future__ import annotations

from typing import List, Set

from .models import (
    ClaimRecord,
    CopilotAlert,
    CopilotSummary,
    EvidenceState,
    RecommendedAction,
    ReportRecord,
    VerificationPrompt,
)


def build_copilot_summary(
    claims: List[ClaimRecord],
    reports: List[ReportRecord],
    sent_prompt_ids: Set[str],
) -> CopilotSummary:
    """
    Synthesize Operator Co-Pilot alerts, deduplicated 1-click verification prompts,
    and evidence-grounded Action Recommendations requiring explicit human approval.
    """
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
        loc_names = ", ".join(
            c.text.replace("Incident is located at ", "").rstrip(".") for c in unconfirmed_loc
        )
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

    structured_actions = _build_structured_actions(
        claims=claims,
        conflicting_claims=conflicting_claims,
        unconfirmed_loc=unconfirmed_loc,
        unverified_claims=unverified_claims,
    )

    return CopilotSummary(
        headline=headline,
        alerts=alerts,
        evidence_gaps=evidence_gaps,
        verification_prompts=prompts,
        recommended_actions=[a.title for a in structured_actions],
        structured_actions=structured_actions,
    )


def _build_structured_actions(
    *,
    claims: List[ClaimRecord],
    conflicting_claims: List[ClaimRecord],
    unconfirmed_loc: List[ClaimRecord],
    unverified_claims: List[ClaimRecord],
) -> List[RecommendedAction]:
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

    return structured_actions
