import { useState } from 'react';
import { motion } from 'motion/react';
import type { IncidentDetailResponse } from '../types';
import { formatISTDateTime } from '../components/StatusBadge';

interface DecisionReviewPageProps {
  detail: IncidentDetailResponse;
  busy: boolean;
  onSendPrompt: (promptId: string, operatorName: string) => Promise<void>;
  onApproveDecision: (payload: {
    operator_name: string;
    action_type: string;
    action_label: string;
    operator_notes: string;
  }) => Promise<void>;
}

const ACTION_CHOICES = [
  {
    type: 'SCOUT_VISUAL_CHECK',
    short: 'Scout Check',
    label: 'Dispatch Scout Drone / Local Volunteer for Visual Check',
  },
  {
    type: 'HOLD_PENDING_CONFLICT',
    short: 'Hold Dispatch',
    label: 'Hold Ambulance / Boat Dispatch Until Contradiction Resolved',
  },
  {
    type: 'REQUEST_GPS_LANDMARK',
    short: 'Request GPS',
    label: 'Hold Heavy Dispatch — Request Live GPS Pin & Landmark Photo',
  },
  {
    type: 'ESCALATE_WITH_UNCERTAINTY',
    short: 'Escalate Lead',
    label: 'Escalate to Municipal Flood Control Lead with Uncertainty Brief',
  },
];

export function DecisionReviewPage({
  detail,
  busy,
  onSendPrompt,
  onApproveDecision,
}: DecisionReviewPageProps) {
  const [operatorName, setOperatorName] = useState('EOC Duty Officer');
  const [selectedAction, setSelectedAction] = useState(ACTION_CHOICES[0].type);
  const [rationale, setRationale] = useState(
    `Reviewed ${detail.claims.length} independent claim(s) and deterministic EXIF checks. Holding heavy rescue dispatch until active contradictions and unconfirmed locations are visually verified.`
  );
  const [sendingPromptId, setSendingPromptId] = useState<string | null>(null);
  const [sealPulseKey, setSealPulseKey] = useState(0);
  const [approvedBanner, setApprovedBanner] = useState(false);

  const stats = detail.graph.stats;

  const handlePrompt = async (promptId: string) => {
    setSendingPromptId(promptId);
    try {
      await onSendPrompt(promptId, operatorName.trim() || 'EOC Duty Officer');
      setSealPulseKey((k) => k + 1);
    } finally {
      setSendingPromptId(null);
    }
  };

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      ACTION_CHOICES.find((a) => a.type === selectedAction) ?? ACTION_CHOICES[0];
    await onApproveDecision({
      operator_name: operatorName.trim() || 'EOC Duty Officer',
      action_type: chosen.type,
      action_label: chosen.label,
      operator_notes: rationale.trim(),
    });
    setSealPulseKey((k) => k + 1);
    setApprovedBanner(true);
    setTimeout(() => setApprovedBanner(false), 3000);
  };

  return (
    /* Exact Stitch 09 Governance & Audit Workspace */
    <main className="flex-1 p-base lg:p-lg flex flex-col gap-base">
      {/* Top 5 Claim & Audit Counters */}
      <section
        aria-label="Claim and audit counters"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-sm"
      >
        <div className="bg-surface border border-ink/15 rounded-md p-sm flex items-center justify-between">
          <span className="font-label text-label-md text-muted">Supported</span>
          <span className="font-mono text-mono-md text-ink tabular-nums">
            {String(stats.supported ?? 0).padStart(2, '0')}
          </span>
        </div>
        <div className="bg-surface border border-ink/15 rounded-md p-sm flex items-center justify-between">
          <span className="font-label text-label-md text-muted">Contradicted</span>
          <span className="font-mono text-mono-md text-primary tabular-nums">
            {String(stats.conflicting ?? 0).padStart(2, '0')}
          </span>
        </div>
        <div className="bg-surface border border-ink/15 rounded-md p-sm flex items-center justify-between">
          <span className="font-label text-label-md text-muted">Unverified</span>
          <span className="font-mono text-mono-md text-unverified-text tabular-nums">
            {String(stats.unverified ?? 0).padStart(2, '0')}
          </span>
        </div>
        <div className="bg-surface border border-ink/15 rounded-md p-sm flex items-center justify-between">
          <span className="font-label text-label-md text-muted">Loc. Unconfirmed</span>
          <span className="font-mono text-mono-md text-ink tabular-nums">
            {String(stats.location_unconfirmed ?? 0).padStart(2, '0')}
          </span>
        </div>
        <div className="bg-surface-ice border border-navy rounded-md p-sm flex items-center justify-between">
          <span className="font-label text-label-md text-ink">Audit Decisions</span>
          <span className="font-mono text-mono-md text-ink tabular-nums">
            {String(detail.audit_trail.length).padStart(2, '0')}
          </span>
        </div>
      </section>

      {/* 3-Column Governance Workspace (3 Left Accordions | 5 Center Brief & Audit | 4 Right Ice Blue Console) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-base items-start">
        <aside
          aria-label="Claims and missing evidence checklists"
          className="lg:col-span-3 flex flex-col gap-sm"
        >
          <details open className="bg-surface border border-ink/15 rounded-md p-md">
            <summary className="font-headline text-headline-sm text-ink cursor-pointer">
              Claims Considered ({detail.claims.length})
            </summary>
            <ul className="mt-sm flex flex-col gap-xs font-mono text-mono-xs text-ink">
              {detail.claims.map((c) => (
                <li key={c.id} className="flex justify-between gap-xs">
                  <span>{c.id}</span>
                  <span
                    className={
                      c.evidence_state === 'CONFLICTING'
                        ? 'text-primary font-bold'
                        : c.evidence_state === 'UNVERIFIED'
                        ? 'text-unverified-text font-bold'
                        : 'text-ink'
                    }
                  >
                    {c.evidence_state}
                  </span>
                </li>
              ))}
            </ul>
          </details>

          <details open className="bg-surface border border-ink/15 rounded-md p-md">
            <summary className="font-headline text-headline-sm text-ink cursor-pointer">
              Missing Evidence ({detail.copilot.evidence_gaps.length})
            </summary>
            <ul className="mt-sm list-disc pl-base font-body text-body-sm text-muted flex flex-col gap-xs">
              {detail.copilot.evidence_gaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </details>
        </aside>

        {/* Center Column (5 cols): Editorial Operator Brief + 1-Click Prompts + Immutable Audit Timeline */}
        <section
          aria-label="Operator brief and immutable audit timeline"
          className="lg:col-span-5 flex flex-col gap-base"
        >
          <article className="bg-surface border border-ink/15 rounded-md p-base flex flex-col gap-sm">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <h2 className="font-headline text-headline-md text-ink">Editorial Operator Brief</h2>
              <div className="relative overflow-hidden inline-flex items-center gap-xs px-sm py-xs bg-canvas border border-ink/15 rounded-sm font-mono text-mono-xs text-ink">
                <span className="w-2 h-2 rounded-full bg-primary animate-telemetry" aria-hidden="true" />
                <span>GRAPH SEAL: {detail.graph.graph_hash}</span>
                {sealPulseKey > 0 && (
                  <span
                    key={`shimmer-${sealPulseKey}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-white/75 skew-x-[-20deg] animate-sha-shimmer"
                  />
                )}
              </div>
            </div>
            <p className="font-body text-body-sm text-ink">{detail.copilot.headline}</p>
            <div className="flex flex-wrap items-center gap-xs pt-xs border-t border-ink/15">
              {detail.copilot.verification_prompts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={p.sent || busy || sendingPromptId === p.id}
                  onClick={() => void handlePrompt(p.id)}
                  className={`px-sm py-xs border rounded-sm font-mono text-mono-xs ${
                    p.sent
                      ? 'bg-supported-bg text-supported-text border-supported-border cursor-default'
                      : 'bg-canvas text-ink border-ink/15 hover:border-navy'
                  }`}
                >
                  {p.sent ? `✓ ${p.title}` : sendingPromptId === p.id ? 'Sending…' : p.title}
                </button>
              ))}
            </div>
          </article>

          <article className="bg-surface border border-ink/15 rounded-md p-base flex flex-col gap-sm">
            <header className="flex items-center justify-between pb-xs border-b border-ink/15">
              <h2 className="font-headline text-headline-md text-ink">Immutable Audit Timeline</h2>
              <span className="font-mono text-mono-xs text-muted">APPEND-ONLY</span>
            </header>

            {detail.audit_trail.length === 0 ? (
              <p className="font-body text-body-sm text-muted py-sm">
                No decisions recorded yet. Submit a human decision in the Action Console to stamp an
                immutable audit record.
              </p>
            ) : (
              detail.audit_trail.map((rec, idx) => (
                <motion.div
                  key={rec.id}
                  initial={idx === 0 ? { opacity: 0, scale: 1.03 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                  className="p-sm bg-canvas border border-ink/15 rounded-sm flex flex-col gap-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-xs">
                    <span className="font-mono text-mono-xs text-ink">
                      {rec.id} · {formatISTDateTime(rec.created_at)}
                    </span>
                    <span className="px-xs py-xs bg-surface border border-ink/15 rounded-sm font-mono text-mono-xs text-muted">
                      SHA: {rec.graph_hash.slice(0, 8)}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-ink">
                    <strong>{rec.operator_name}:</strong> {rec.action_label} — {rec.operator_notes}
                  </p>
                  <details className="pt-xs">
                    <summary className="font-mono text-mono-xs text-ink cursor-pointer">
                      Frozen Claim-State Snapshot ({Object.keys(rec.claim_states_snapshot).length})
                    </summary>
                    <pre className="mt-xs p-xs bg-surface border border-ink/15 rounded-sm font-mono text-mono-xs text-muted overflow-x-auto whitespace-pre-wrap">
                      {Object.entries(rec.claim_states_snapshot)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join('\n')}
                    </pre>
                  </details>
                </motion.div>
              ))
            )}
          </article>
        </section>

        {/* Right Column (4 cols): Primary Focal Box — Human Action Console */}
        <aside
          aria-label="Human action console"
          className="lg:col-span-4 bg-surface-ice border-2 border-navy rounded-md p-base flex flex-col gap-md"
        >
          <form onSubmit={handleApprove} className="flex flex-col gap-md">
            <header className="pb-xs border-b border-ink/15">
              <span className="font-mono text-mono-xs text-ink uppercase">ZERO AUTO-DISPATCH</span>
              <h2 className="font-headline text-headline-md text-ink">Human Action Console</h2>
            </header>

            <div className="grid grid-cols-2 gap-xs">
              {ACTION_CHOICES.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => setSelectedAction(opt.type)}
                  className={`px-sm py-sm rounded-sm font-label text-label-md transition-colors duration-100 ${
                    selectedAction === opt.type
                      ? 'bg-navy text-on-navy'
                      : 'bg-surface text-ink border border-ink/15 hover:border-navy'
                  }`}
                >
                  {opt.short}
                </button>
              ))}
            </div>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-ink">
                Duty Operator Name (Required)
              </span>
              <input
                type="text"
                required
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full px-sm py-xs bg-surface text-ink border border-ink/15 rounded-sm font-body text-body-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy"
              />
            </label>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-ink">
                Decision Rationale (Required)
              </span>
              <textarea
                rows={3}
                required
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                className="w-full px-sm py-xs bg-surface text-ink border border-ink/15 rounded-sm font-body text-body-sm focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy"
              />
            </label>

            <button
              type="submit"
              data-tour="approve-decision-btn"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-sm px-base py-md bg-primary text-on-primary border border-primary rounded-sm hover:bg-primary-hover disabled:opacity-50 font-label text-label-lg font-semibold"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                verified
              </span>
              <span>
                {approvedBanner ? 'Recorded in Immutable Audit Log' : 'Record Human Decision'}
              </span>
            </button>
          </form>
        </aside>
      </div>
    </main>
  );
}
