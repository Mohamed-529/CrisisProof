import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { IncidentDetailResponse } from '../types';
import { GeoMapCanvas } from '../components/GeoMapCanvas';
import { StatusBadge, formatIST } from '../components/StatusBadge';
import type { NavPageId } from './OverviewPage';

interface WorkspacePageProps {
  detail: IncidentDetailResponse;
  onNavigate: (page: NavPageId) => void;
  onSelectClaimForGraph: (claimId: string) => void;
  onInspectReport: (reportId: string) => void;
}

export function WorkspacePage({
  detail,
  onNavigate,
  onSelectClaimForGraph,
  onInspectReport,
}: WorkspacePageProps) {
  const [selectedClaimId, setSelectedClaimId] = useState<string>(
    detail.claims[0]?.id ?? ''
  );

  const activeClaim =
    detail.claims.find((c) => c.id === selectedClaimId) ?? detail.claims[0] ?? null;

  const linkedReportIds = useMemo(() => {
    if (!activeClaim) return new Set<string>();
    return new Set([
      ...activeClaim.supporting_report_ids,
      ...activeClaim.contradicting_report_ids,
      ...activeClaim.mentioning_report_ids,
    ]);
  }, [activeClaim]);

  const linkedReports = useMemo(
    () => detail.reports.filter((r) => linkedReportIds.has(r.id)),
    [detail.reports, linkedReportIds]
  );

  return (
    /* Exact Stitch 06 Unified 3-Column Workspace (4 Left Ice Blue | 3 Center Spine | 5 Right Brief) */
    <main className="flex-1 p-base lg:p-lg grid grid-cols-1 lg:grid-cols-12 gap-base items-start">
      {/* LEFT COLUMN (4 cols): Ice Blue Extracted Atomic Claims List */}
      <section
        aria-label="Extracted atomic claims"
        className="lg:col-span-4 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-sm"
      >
        <header className="flex items-center justify-between pb-sm border-b border-ink/15">
          <h1 className="font-headline text-headline-md text-ink">Extracted Atomic Claims</h1>
          <span className="font-mono text-mono-xs text-ink tabular-nums">
            {detail.claims.length} CLAIMS
          </span>
        </header>

        {detail.claims.map((claim) => {
          const selected = activeClaim?.id === claim.id;
          return (
            <button
              key={claim.id}
              type="button"
              onClick={() => setSelectedClaimId(claim.id)}
              className={`relative w-full text-left bg-surface rounded-sm p-md flex flex-col gap-xs transition-colors duration-100 ${
                selected ? 'border-2 border-navy' : 'border border-ink/15 hover:border-navy'
              }`}
            >
              {selected && (
                <motion.span
                  layoutId="stitch-active-claim"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy"
                />
              )}
              <div className="flex items-center justify-between gap-xs w-full">
                <span className="font-mono text-mono-xs text-ink tabular-nums">
                  {claim.id} · {claim.category.toUpperCase()}
                </span>
                <StatusBadge state={claim.evidence_state} compact />
              </div>
              <p className="font-body text-body-sm text-ink">{claim.text}</p>
            </button>
          );
        })}
      </section>

      {/* CENTER SPINE (3 cols): Compact 2.5D Sector Mini-Map + Static Chronological Report Timeline */}
      <section
        aria-label="Sector spatial context and report timeline"
        className="lg:col-span-3 flex flex-col gap-base"
      >
        <article className="bg-surface border border-ink/15 rounded-md p-sm flex flex-col gap-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-mono-xs text-ink uppercase">2.5D SECTOR CONTEXT</span>
            <span className="font-mono text-mono-xs text-muted">
              {detail.incident.region.split(',')[0].toUpperCase()}
            </span>
          </div>
          <GeoMapCanvas
            reports={detail.reports}
            claims={detail.claims}
            region={detail.incident.region}
            compact
            tilted
            crosshair
            onSelectReport={(rid) => {
              onInspectReport(rid);
              onNavigate('inspector');
            }}
          />
        </article>

        <article className="bg-surface border border-ink/15 rounded-md p-md flex flex-col gap-sm">
          <header className="flex items-center justify-between pb-xs border-b border-ink/15">
            <h2 className="font-headline text-headline-sm text-ink">Report Timeline</h2>
            <span className="font-mono text-mono-xs text-muted">IST</span>
          </header>
          <ol className="divide-y divide-ink/15">
            {detail.reports.map((r) => {
              const isLinked = linkedReportIds.has(r.id);
              return (
                <li
                  key={r.id}
                  className={`py-xs flex flex-col gap-xs ${isLinked ? 'opacity-100' : 'opacity-55'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-mono-xs text-ink font-semibold">
                      {r.id} · {r.modality.toUpperCase()}
                    </span>
                    <span className="font-mono text-mono-xs text-muted tabular-nums">
                      {formatIST(r.submitted_at)}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-ink line-clamp-2">
                    {r.transcript || r.raw_text}
                  </span>
                </li>
              );
            })}
          </ol>
        </article>
      </section>

      {/* RIGHT COLUMN (5 cols): Primary Focal Box — Editorial Claim Evidence Brief */}
      <section
        aria-label="Claim evidence brief"
        className="lg:col-span-5 bg-surface border-2 border-navy rounded-md p-base flex flex-col gap-md"
      >
        {activeClaim ? (
          <>
            <header className="flex flex-wrap items-start justify-between gap-sm pb-sm border-b border-ink/15">
              <div>
                <span className="font-mono text-mono-xs text-muted">
                  CLAIM EVIDENCE BRIEF · {activeClaim.id}
                </span>
                <h2 className="font-headline text-headline-lg text-ink">{activeClaim.text}</h2>
              </div>
              <StatusBadge state={activeClaim.evidence_state} />
            </header>

            <div className="bg-canvas border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <h3 className="font-headline text-headline-sm text-ink">
                What Current Evidence Demonstrates
              </h3>
              <p className="font-body text-body-sm text-ink">{activeClaim.what_is_proven}</p>
            </div>

            <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <h3 className="font-headline text-headline-sm text-ink">
                Missing Evidence / Cannot Be Inferred
              </h3>
              <p className="font-body text-body-sm text-muted">{activeClaim.what_is_missing}</p>
            </div>

            {activeClaim.abstention_reason && (
              <div
                className="bg-unverified-bg border border-unverified-border rounded-sm p-md flex items-start gap-sm"
                role="note"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-unverified-text shrink-0 mt-xs"
                  aria-hidden="true"
                >
                  info
                </span>
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-mono-xs text-unverified-text uppercase">
                    EXPLICIT ABSTENTION POLICY
                  </span>
                  <p className="font-body text-body-sm text-ink">{activeClaim.abstention_reason}</p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-xs pt-xs border-t border-ink/15">
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-xs text-muted uppercase">
                  ORIGINATING SOURCE REPORTS ({linkedReports.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSelectClaimForGraph(activeClaim.id);
                    onNavigate('graph');
                  }}
                  className="font-mono text-mono-xs text-ink underline"
                >
                  OPEN IN GRAPH →
                </button>
              </div>
              {linkedReports.map((r) => {
                const stance = activeClaim.supporting_report_ids.includes(r.id)
                  ? 'SUPPORTS'
                  : activeClaim.contradicting_report_ids.includes(r.id)
                  ? 'CONTRADICTS'
                  : 'MENTIONS';
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onInspectReport(r.id);
                      onNavigate('inspector');
                    }}
                    className="w-full text-left flex flex-wrap items-center justify-between gap-sm p-sm bg-canvas border border-ink/15 hover:border-navy rounded-sm"
                  >
                    <span className="font-mono text-mono-xs text-ink">
                      {r.id} · {r.reporter_name} ({r.modality.toUpperCase()})
                    </span>
                    <span
                      className={`px-sm py-xs rounded-full border font-mono text-mono-xs ${
                        stance === 'SUPPORTS'
                          ? 'bg-supported-bg text-supported-text border-supported-border'
                          : stance === 'CONTRADICTS'
                          ? 'bg-contradicted-bg text-contradicted-text border-contradicted-border'
                          : 'bg-unverified-bg text-unverified-text border-unverified-border'
                      }`}
                    >
                      {stance}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="font-body text-body-sm text-muted">
            Select a claim on the left to inspect its evidence brief.
          </p>
        )}
      </section>
    </main>
  );
}
