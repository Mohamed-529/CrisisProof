import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { IncidentDetailResponse, IncidentSummary, SystemMetricsResponse } from '../types';
import { fetchSystemMetrics } from '../api';
import { GeoMapCanvas } from '../components/GeoMapCanvas';
import { formatIST } from '../components/StatusBadge';

export type NavPageId =
  | 'citizen-report'
  | 'citizen-confirm'
  | 'overview'
  | 'map'
  | 'inbox'
  | 'workspace'
  | 'graph'
  | 'inspector'
  | 'decision';

interface OverviewPageProps {
  incidents: IncidentSummary[];
  detail: IncidentDetailResponse;
  onNavigate: (page: NavPageId) => void;
  onSelectIncident: (id: string) => void;
}

function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 600);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{String(n).padStart(2, '0')}</>;
}

export function OverviewPage({
  incidents,
  detail,
  onNavigate,
  onSelectIncident,
}: OverviewPageProps) {
  const stats = detail.graph.stats;
  const [metrics, setMetrics] = useState<SystemMetricsResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchSystemMetrics()
      .then((m) => {
        if (active) setMetrics(m);
      })
      .catch(() => {
        // Non-blocking telemetry fetch
      });
    return () => {
      active = false;
    };
  }, [detail.reports.length, detail.audit_trail.length]);
  const formalDecisions = detail.audit_trail.filter(
    (a) => a.action_type !== 'VERIFICATION_PROMPT_SENT'
  );
  const totalClaims = Math.max(detail.claims.length, 1);
  const contestedCount =
    (stats.conflicting ?? 0) +
    (stats.unverified ?? 0) +
    (stats.location_unconfirmed ?? 0);

  const eventLog = [
    ...detail.reports.map((r) => ({
      id: `ev-${r.id}`,
      time: r.submitted_at,
      badge: r.modality.toUpperCase(),
      tone: 'neutral' as const,
      text: `${r.id} received from ${r.reporter_name} (${r.reporter_role}): "${(r.transcript || r.raw_text).slice(0, 78)}"`,
    })),
    ...detail.claims
      .filter((c) => c.evidence_state === 'CONFLICTING')
      .map((c) => ({
        id: `ev-con-${c.id}`,
        time: c.updated_at,
        badge: 'CONTRADICTION',
        tone: 'danger' as const,
        text: `${c.id}: ${c.text} — ${c.state_rationale}`,
      })),
    ...detail.audit_trail.map((a) => ({
      id: `ev-aud-${a.id}`,
      time: a.created_at,
      badge: 'DECISION',
      tone: 'navy' as const,
      text: `${a.operator_name}: ${a.action_label}`,
    })),
  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  const pct = (count: number) => Math.round((count / totalClaims) * 100);

  return (
    <main className="flex-1 p-base lg:p-lg flex flex-col gap-lg">
      {/* Exact Stitch Page Title Row */}
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <h1 className="font-headline text-headline-lg text-ink">Operations Overview</h1>
          <p className="font-body text-body-sm text-muted">
            Claim-level verification posture across active sector incidents. No aggregate confidence
            score is computed.
          </p>
        </div>
        <span className="font-mono text-mono-xs text-muted tabular-nums">
          GRAPH SYNC · {formatIST(detail.incident.created_at)}
        </span>
      </div>

      {/* Exact Stitch Top Row: 4 Clickable KPI Cards (Card 3 Ice Blue Alert with Sparkline) */}
      <section
        aria-label="Key operational metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-base items-stretch"
      >
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="bg-surface border border-ink/15 rounded-md p-base flex flex-col justify-between gap-sm hover:border-navy text-left transition-colors duration-100"
        >
          <div className="flex items-center justify-between gap-sm w-full">
            <span className="font-label text-label-md text-muted">Active Incidents</span>
            <span className="material-symbols-outlined text-[18px] text-navy" aria-hidden="true">
              crisis_alert
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-sm w-full">
            <span className="font-headline text-display-lg text-ink tabular-nums">
              <CountUp value={incidents.length} />
            </span>
            <span className="font-mono text-mono-xs text-muted">
              {detail.incident.region.split(',')[0].toUpperCase()}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inbox')}
          className="bg-surface border border-ink/15 rounded-md p-base flex flex-col justify-between gap-sm hover:border-navy text-left transition-colors duration-100"
        >
          <div className="flex items-center justify-between gap-sm w-full">
            <span className="font-label text-label-md text-muted">Incoming Reports</span>
            <span className="material-symbols-outlined text-[18px] text-navy" aria-hidden="true">
              move_to_inbox
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-sm w-full">
            <span className="font-headline text-display-lg text-ink tabular-nums">
              <CountUp value={detail.reports.length} />
            </span>
            <span className="font-mono text-mono-xs text-muted tabular-nums">MULTIMODAL</span>
          </div>
        </button>

        {/* Active Alert Card in Ice Blue with Micro-Sparkline */}
        <button
          type="button"
          onClick={() => onNavigate('graph')}
          className="bg-surface-ice border border-navy rounded-md p-base flex flex-col justify-between gap-sm hover:border-primary text-left transition-colors duration-100"
        >
          <div className="flex items-center justify-between gap-sm w-full">
            <span className="font-label text-label-md text-ink">Contradicted / Unverified</span>
            <span className="inline-flex items-center gap-xs px-xs py-xs bg-primary text-on-primary rounded-sm font-mono text-mono-xs">
              ALERT
            </span>
          </div>
          <div className="flex items-end justify-between gap-sm w-full">
            <span className="font-headline text-display-lg text-ink tabular-nums">
              <CountUp value={contestedCount} />
            </span>
            <svg className="w-20 h-7" viewBox="0 0 80 28" fill="none" aria-label="Claim alert trend">
              <motion.path
                d="M 2 22 L 14 18 L 26 20 L 38 12 L 50 15 L 62 7 L 76 5"
                stroke="#0F1E3C"
                strokeWidth="1.5"
                fill="none"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
              <circle cx="76" cy="5" r="2.5" fill="#E8544A" />
            </svg>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('decision')}
          className="bg-surface border border-ink/15 rounded-md p-base flex flex-col justify-between gap-sm hover:border-navy text-left transition-colors duration-100"
        >
          <div className="flex items-center justify-between gap-sm w-full">
            <span className="font-label text-label-md text-muted">Pending Human Reviews</span>
            <span className="material-symbols-outlined text-[18px] text-navy" aria-hidden="true">
              person_search
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-sm w-full">
            <span className="font-headline text-display-lg text-ink tabular-nums">
              <CountUp value={formalDecisions.length === 0 ? 1 : 0} />
            </span>
            <span className="font-mono text-mono-xs text-muted">
              {formalDecisions.length === 0 ? 'QUEUE OPEN' : 'LOGGED'}
            </span>
          </div>
        </button>
      </section>

      {/* Exact Stitch Center Split-Grid: 7 cols Ice Blue 2.5D Map | 5 cols White Claim Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-stretch">
        <article className="lg:col-span-7 relative bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
          <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
          <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
          <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
          <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

          <header className="flex items-center justify-between gap-sm">
            <div>
              <h2 className="font-headline text-headline-md text-ink">
                2.5D Live Incident Sector Map
              </h2>
              <p className="font-body text-body-sm text-ink/80">
                {detail.incident.region} · Pulsing Coral Red hotspot indicates disputed corridor
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="shrink-0 whitespace-nowrap inline-flex items-center gap-xs px-sm py-xs bg-surface text-ink border border-ink/15 rounded-sm hover:border-navy font-label text-label-md"
            >
              <span>Expand Map</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                open_in_new
              </span>
            </button>
          </header>

          <GeoMapCanvas
            reports={detail.reports}
            claims={detail.claims}
            region={detail.incident.region}
            compact
            tilted
            crosshair
            onSelectReport={() => onNavigate('map')}
          />
        </article>

        <article className="lg:col-span-5 bg-surface border border-ink/15 rounded-md p-base flex flex-col justify-between gap-md">
          <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
            <div>
              <h2 className="font-headline text-headline-md text-ink">
                Claim-Level Verification Breakdown
              </h2>
              <p className="font-body text-body-sm text-muted">
                {detail.claims.length} atomic claims extracted across {detail.reports.length} reports
              </p>
            </div>
            <span className="font-mono text-mono-xs text-muted tabular-nums">
              N = {detail.claims.length}
            </span>
          </header>

          <div className="flex flex-col gap-base">
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="px-sm py-xs bg-supported-bg text-supported-text border border-supported-border rounded-full font-mono text-mono-xs">
                  SUPPORTED
                </span>
                <span className="font-mono text-mono-sm text-ink tabular-nums">
                  {stats.supported ?? 0} claims ({pct(stats.supported ?? 0)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-canvas border border-ink/15 rounded-sm overflow-hidden">
                <div className="h-full bg-navy" style={{ width: `${pct(stats.supported ?? 0)}%` }} />
              </div>
            </div>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="px-sm py-xs bg-primary text-on-primary rounded-full font-mono text-mono-xs">
                  CONTRADICTED
                </span>
                <span className="font-mono text-mono-sm text-ink tabular-nums">
                  {stats.conflicting ?? 0} claims ({pct(stats.conflicting ?? 0)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-canvas border border-ink/15 rounded-sm overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${pct(stats.conflicting ?? 0)}%` }} />
              </div>
            </div>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="px-sm py-xs bg-unverified-bg text-unverified-text border border-unverified-border rounded-full font-mono text-mono-xs">
                  UNVERIFIED / ABSTAIN
                </span>
                <span className="font-mono text-mono-sm text-ink tabular-nums">
                  {stats.unverified ?? 0} claims ({pct(stats.unverified ?? 0)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-canvas border border-ink/15 rounded-sm overflow-hidden">
                <div className="h-full bg-unverified-text" style={{ width: `${pct(stats.unverified ?? 0)}%` }} />
              </div>
            </div>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="px-sm py-xs bg-location-unconfirmed-bg text-location-unconfirmed-text border border-location-unconfirmed-border rounded-full font-mono text-mono-xs">
                  LOCATION_UNCONFIRMED
                </span>
                <span className="font-mono text-mono-sm text-ink tabular-nums">
                  {stats.location_unconfirmed ?? 0} claims ({pct(stats.location_unconfirmed ?? 0)}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-canvas border border-ink/15 rounded-sm overflow-hidden">
                <div className="h-full bg-border-strong" style={{ width: `${pct(stats.location_unconfirmed ?? 0)}%` }} />
              </div>
            </div>
          </div>

          {metrics && (
            <div
              aria-label="Live verification telemetry metrics"
              className="mt-md pt-md border-t border-ink/10 grid grid-cols-2 sm:grid-cols-4 gap-sm"
            >
              <div className="px-sm py-xs bg-canvas border border-ink/10 rounded-sm">
                <div className="font-mono text-mono-xs text-muted uppercase">Duplicates Caught</div>
                <div className="font-mono text-mono-sm text-ink font-semibold tabular-nums">
                  {metrics.duplicates_detected}
                </div>
              </div>
              <div className="px-sm py-xs bg-canvas border border-ink/10 rounded-sm">
                <div className="font-mono text-mono-xs text-muted uppercase">Verified Claims</div>
                <div className="font-mono text-mono-sm text-ink font-semibold tabular-nums">
                  {metrics.claims_supported_pct}%
                </div>
              </div>
              <div className="px-sm py-xs bg-canvas border border-ink/10 rounded-sm">
                <div className="font-mono text-mono-xs text-muted uppercase">Human Review Req</div>
                <div className="font-mono text-mono-sm text-ink font-semibold tabular-nums">
                  {metrics.claims_requiring_review_pct}%
                </div>
              </div>
              <div className="px-sm py-xs bg-canvas border border-ink/10 rounded-sm">
                <div className="font-mono text-mono-xs text-muted uppercase">Avg Verify Time</div>
                <div className="font-mono text-mono-sm text-ink font-semibold tabular-nums">
                  {metrics.avg_verification_ms} ms
                </div>
              </div>
            </div>
          )}

          <footer className="pt-sm border-t border-ink/15 flex items-center justify-between">
            <span className="font-body text-body-sm text-muted">
              Independent 2-source rule enforced
            </span>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="font-label text-label-md text-ink underline"
            >
              Review Queue
            </button>
          </footer>
        </article>
      </section>

      {/* Bottom Split: Command Event Log + Critical Alerts & Incident Queue */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
        <article className="lg:col-span-7 bg-surface border border-ink/15 rounded-md overflow-hidden">
          <header className="px-base py-md bg-surface-ice border-b border-ink/15 flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-ink">Command Event Log</h2>
            <span className="font-mono text-mono-xs text-ink tabular-nums">
              {eventLog.length} EVENTS · IST
            </span>
          </header>
          <div className="divide-y divide-ink/15 max-h-72 overflow-y-auto eoc-scroll">
            {eventLog.map((ev) => (
              <div key={ev.id} className="px-base py-sm flex items-start gap-md text-body-sm">
                <span className="font-mono text-mono-xs text-muted whitespace-nowrap tabular-nums pt-0.5">
                  {formatIST(ev.time)}
                </span>
                <span
                  className={`font-mono text-mono-xs px-xs py-0.5 rounded-sm shrink-0 ${
                    ev.tone === 'danger'
                      ? 'bg-primary text-on-primary'
                      : ev.tone === 'navy'
                      ? 'bg-navy text-on-navy'
                      : 'bg-canvas text-ink border border-ink/15'
                  }`}
                >
                  {ev.badge}
                </span>
                <p className="text-ink">{ev.text}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="lg:col-span-5 bg-surface border border-ink/15 rounded-md overflow-hidden">
          <header className="px-base py-md bg-surface-ice border-b border-ink/15 flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-ink">Critical Alerts &amp; Queue</h2>
            <span className="font-mono text-mono-xs text-primary font-bold">
              {detail.copilot.alerts.length} ACTIVE
            </span>
          </header>
          <div className="p-md flex flex-col gap-sm">
            {detail.copilot.alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigate('workspace')}
                className={`w-full text-left p-sm rounded-sm border transition-colors duration-100 ${
                  alert.severity === 'CRITICAL'
                    ? 'bg-contradicted-bg border-contradicted-border'
                    : 'bg-unverified-bg border-unverified-border'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-mono-xs">
                  <span className={alert.severity === 'CRITICAL' ? 'text-primary font-bold' : 'text-unverified-text font-bold'}>
                    {alert.severity}
                  </span>
                  <span className="text-ink">INSPECT →</span>
                </div>
                <div className="font-body text-body-sm font-semibold text-ink mt-xs">{alert.title}</div>
              </button>
            ))}
            {incidents.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => {
                  onSelectIncident(inc.id);
                  onNavigate('workspace');
                }}
                className="w-full text-left p-sm rounded-sm border border-ink/15 bg-canvas hover:border-navy flex items-center justify-between gap-sm"
              >
                <span className="font-mono text-mono-xs text-ink font-semibold truncate">
                  {inc.id} · {inc.title}
                </span>
                <span className="font-mono text-mono-xs text-muted shrink-0">
                  {inc.report_count} RPT
                </span>
              </button>
            ))}
          </div>
        </article>
      </section>
    </main>
  );
}
