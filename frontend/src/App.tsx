import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  fetchIncidentDetail,
  fetchIncidents,
  recordOperatorDecision,
  resetSignatureDemo,
  sendVerificationPrompt,
  submitReport,
  type SubmitReportParams,
} from './api';
import type { NavPageId } from './pages/OverviewPage';
import { formatIST } from './components/StatusBadge';
import { ForensicCursor } from './components/ForensicCursor';
import { GuidedTour } from './components/GuidedTour';
import type {
  IncidentDetailResponse,
  IncidentSummary,
  ReportRecord,
} from './types';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage }))
);
const CitizenPortalPage = lazy(() =>
  import('./pages/CitizenPortalPage').then((m) => ({ default: m.CitizenPortalPage }))
);
const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const LiveMapPage = lazy(() =>
  import('./pages/LiveMapPage').then((m) => ({ default: m.LiveMapPage }))
);
const TriageInboxPage = lazy(() =>
  import('./pages/TriageInboxPage').then((m) => ({ default: m.TriageInboxPage }))
);
const WorkspacePage = lazy(() =>
  import('./pages/WorkspacePage').then((m) => ({ default: m.WorkspacePage }))
);
const EvidenceGraphPage = lazy(() =>
  import('./pages/EvidenceGraphPage').then((m) => ({ default: m.EvidenceGraphPage }))
);
const InspectorPage = lazy(() =>
  import('./pages/InspectorPage').then((m) => ({ default: m.InspectorPage }))
);
const DecisionReviewPage = lazy(() =>
  import('./pages/DecisionReviewPage').then((m) => ({ default: m.DecisionReviewPage }))
);

const OPERATOR_NAV: Array<{ id: NavPageId; label: string; icon: string }> = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'map', label: 'Live Map', icon: 'map' },
  { id: 'inbox', label: 'Triage Inbox', icon: 'inbox' },
  { id: 'workspace', label: 'Workspace', icon: 'workspaces' },
  { id: 'graph', label: 'Evidence Graph', icon: 'hub' },
  { id: 'inspector', label: 'Inspector', icon: 'fact_check' },
  { id: 'decision', label: 'Decision Review', icon: 'gavel' },
];

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('home');
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<IncidentDetailResponse | null>(null);
  const [lastSubmittedReport, setLastSubmittedReport] = useState<ReportRecord | null>(null);
  const [graphFocusClaimId, setGraphFocusClaimId] = useState<string | null>(null);
  const [inspectorFocusReportId, setInspectorFocusReportId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  const loadAll = useCallback(async (preferredId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchIncidents();
      setIncidents(list);
      const targetId = preferredId ?? list[0]?.id ?? null;
      if (targetId) {
        setActiveId(targetId);
        const full = await fetchIncidentDetail(targetId);
        setDetail(full);
      } else {
        const seeded = await resetSignatureDemo();
        setDetail(seeded);
        setActiveId(seeded.incident.id);
        setIncidents([seeded.incident]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach CrisisProof backend API.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
  }, [activePage]);

  const handleSelectIncident = async (id: string) => {
    setActiveId(id);
    setBusy(true);
    try {
      const full = await fetchIncidentDetail(id);
      setDetail(full);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incident');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    setError(null);
    try {
      const seeded = await resetSignatureDemo();
      setDetail(seeded);
      setActiveId(seeded.incident.id);
      setLastSubmittedReport(null);
      const list = await fetchIncidents();
      setIncidents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset demo');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReport = async (
    params: SubmitReportParams
  ): Promise<ReportRecord | null> => {
    setBusy(true);
    try {
      const updated = await submitReport(params);
      setDetail(updated);
      const list = await fetchIncidents();
      setIncidents(list);
      const latest = updated.reports[updated.reports.length - 1] ?? null;
      setLastSubmittedReport(latest);
      return latest;
    } finally {
      setBusy(false);
    }
  };

  const handleSendPrompt = async (promptId: string, operatorName: string) => {
    if (!detail) return;
    setBusy(true);
    try {
      const updated = await sendVerificationPrompt(
        detail.incident.id,
        promptId,
        operatorName
      );
      setDetail(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveDecision = async (payload: {
    operator_name: string;
    action_type: string;
    action_label: string;
    operator_notes: string;
  }) => {
    if (!detail) return;
    setBusy(true);
    try {
      const updated = await recordOperatorDecision(detail.incident.id, payload);
      setDetail(updated);
    } finally {
      setBusy(false);
    }
  };

  // Editorial Landing Home Page (Full-bleed, no operator sidebar)
  if (!loading && detail && activePage === 'home') {
    return (
      <MotionConfig reducedMotion="user">
        <ForensicCursor />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-navy focus:px-md focus:py-sm focus:text-on-navy focus:font-label focus:text-label-md focus:shadow-lg"
        >
          Skip to main content
        </a>
        <Suspense
          fallback={
            <div className="p-xl text-center font-mono text-mono-sm text-muted">
              LOADING CRISISPROOF…
            </div>
          }
        >
          <HomePage
            detail={detail}
            onNavigate={setActivePage}
            onStartTour={() => setTourOpen(true)}
          />
        </Suspense>
        <GuidedTour
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          onNavigate={setActivePage}
        />
      </MotionConfig>
    );
  }

  // Pages 01 & 02 render WITHOUT the Operator Sidebar — 1:1 Stitch Citizen Portal
  if (
    !loading &&
    detail &&
    (activePage === 'citizen-report' || activePage === 'citizen-confirm')
  ) {
    return (
      <MotionConfig reducedMotion="user">
        <ForensicCursor />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-navy focus:px-md focus:py-sm focus:text-on-navy focus:font-label focus:text-label-md focus:shadow-lg"
        >
          Skip to main content
        </a>
        <Suspense
          fallback={
            <div className="p-xl text-center font-mono text-mono-sm text-muted">
              LOADING CITIZEN PORTAL…
            </div>
          }
        >
          <CitizenPortalPage
            detail={detail}
            activeSubPage={activePage === 'citizen-report' ? 'report' : 'confirm'}
            lastSubmittedReport={lastSubmittedReport}
            onSubPageChange={(sub) =>
              setActivePage(sub === 'report' ? 'citizen-report' : 'citizen-confirm')
            }
            onSubmitReport={handleSubmitReport}
            onOpenOperatorWorkspace={() => setActivePage('workspace')}
            onStartTour={() => setTourOpen(true)}
          />
        </Suspense>
        <GuidedTour
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          onNavigate={setActivePage}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <ForensicCursor />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-navy focus:px-md focus:py-sm focus:text-on-navy focus:font-label focus:text-label-md"
      >
        Skip to main content
      </a>
      <div className="min-h-screen flex flex-col lg:flex-row bg-canvas text-ink font-body overflow-x-hidden">
        {/* Exact Stitch Shared Compact Deep Navy Left Navigation Rail (Pages 03-09) */}
        <aside className="w-full lg:w-56 shrink-0 bg-navy text-on-navy border-b lg:border-b-0 lg:border-r border-ink/15 flex flex-col justify-between">
          <div className="p-base flex flex-col gap-lg">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="flex items-center gap-sm pb-md border-b border-surface-ice/20 text-left hover:opacity-90 transition-opacity"
              aria-label="Return to CrisisProof Home"
            >
              <div className="w-8 h-8 rounded-sm bg-surface text-navy flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  verified_user
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-headline-sm text-on-navy tracking-tight">
                  CrisisProof
                </span>
                <span className="font-mono text-mono-xs text-surface-ice uppercase tracking-wider">
                  EOC COMMAND
                </span>
              </div>
            </button>

            <nav aria-label="Workspace navigation" className="flex lg:flex-col gap-xs overflow-x-auto">
              {OPERATOR_NAV.map((item) => {
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActivePage(item.id)}
                    className={`inline-flex items-center gap-sm px-md py-sm rounded-sm font-label text-label-md whitespace-nowrap text-left ${
                      active
                        ? 'bg-surface text-ink font-semibold'
                        : 'text-surface-ice hover:bg-navy-hover hover:text-on-navy'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="hidden lg:block my-xs border-t border-surface-ice/20" />

              <button
                type="button"
                onClick={() => setActivePage('citizen-report')}
                className="inline-flex items-center gap-sm px-md py-sm rounded-sm text-surface-ice hover:bg-primary hover:text-on-primary font-label text-label-md whitespace-nowrap text-left"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  smartphone
                </span>
                <span>Citizen Portal</span>
              </button>

              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="inline-flex items-center gap-sm px-md py-sm rounded-sm text-surface-ice hover:bg-navy-hover hover:text-on-navy font-label text-label-md whitespace-nowrap text-left"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  help
                </span>
                <span>How to Use</span>
              </button>
            </nav>
          </div>

          <div className="hidden lg:flex flex-col gap-xs p-base border-t border-surface-ice/20">
            <span className="font-mono text-mono-xs text-surface-ice">
              OPERATOR · EOC-CONTROL
            </span>
            <span className="font-mono text-mono-xs text-surface-ice/80 tabular-nums">
              ZERO AUTO-DISPATCH · IST
            </span>
          </div>
        </aside>

        {/* Main Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Exact Stitch Top Operator Bar */}
          <header className="bg-surface border-b border-ink/15 px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
            <div className="flex flex-wrap items-center gap-md">
              <div className="flex items-center gap-sm">
                <span className="font-mono text-mono-xs text-muted uppercase tracking-wider">
                  ACTIVE INCIDENT
                </span>
                {incidents.length > 0 && (
                  <select
                    aria-label="Select active incident"
                    value={activeId ?? ''}
                    onChange={(e) => void handleSelectIncident(e.target.value)}
                    className="h-8 truncate whitespace-nowrap px-md bg-canvas text-ink border border-ink/15 rounded-sm hover:border-navy font-label text-label-md max-w-[260px]"
                  >
                    {incidents.map((inc) => (
                      <option key={inc.id} value={inc.id}>
                        {inc.id} — {inc.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {detail && (
                <span className="px-sm py-xs bg-supported-bg text-supported-text border border-supported-border rounded-full font-mono text-mono-xs">
                  {detail.incident.region.toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              {detail && (
                <span className="hidden sm:inline font-mono text-mono-xs text-muted tabular-nums">
                  {detail.reports.length} REPORTS · {detail.claims.length} CLAIMS ·{' '}
                  {formatIST(detail.incident.created_at)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActivePage('citizen-report')}
                className="inline-flex items-center gap-xs px-md py-xs bg-primary text-on-primary border border-primary rounded-sm hover:bg-primary-hover font-label text-label-md font-semibold"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  add
                </span>
                <span>Public Report</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetDemo()}
                className="inline-flex items-center gap-xs px-md py-xs bg-canvas text-ink border border-ink/15 rounded-sm hover:border-navy disabled:opacity-50 font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  refresh
                </span>
                <span>Reset Demo</span>
              </button>
            </div>
          </header>

          {error && (
            <div
              role="alert"
              className="mx-base mt-base rounded-sm border border-contradicted-border bg-contradicted-bg px-base py-sm text-body-sm text-contradicted-text"
            >
              {error}
            </div>
          )}

          <div id="main-content" className="flex-1 flex flex-col min-w-0">
            <Suspense
              fallback={
                <div className="p-xl text-center font-mono text-mono-sm text-muted">
                  LOADING WORKSPACE VIEW…
                </div>
              }
            >
              {loading || !detail ? (
                <div className="p-xl text-center font-mono text-mono-sm text-muted">
                  LOADING CRISISPROOF EOC COMMAND…
                </div>
              ) : activePage === 'overview' ? (
                <OverviewPage
                  incidents={incidents}
                  detail={detail}
                  onNavigate={setActivePage}
                  onSelectIncident={(id) => void handleSelectIncident(id)}
                />
              ) : activePage === 'map' ? (
                <LiveMapPage
                  detail={detail}
                  onNavigate={setActivePage}
                  onInspectReport={(rid) => setInspectorFocusReportId(rid)}
                />
              ) : activePage === 'inbox' ? (
                <TriageInboxPage
                  detail={detail}
                  onNavigate={setActivePage}
                  onInspectReport={(rid) => setInspectorFocusReportId(rid)}
                />
              ) : activePage === 'workspace' ? (
                <WorkspacePage
                  detail={detail}
                  onNavigate={setActivePage}
                  onSelectClaimForGraph={(cid) => setGraphFocusClaimId(cid)}
                  onInspectReport={(rid) => setInspectorFocusReportId(rid)}
                />
              ) : activePage === 'graph' ? (
                <EvidenceGraphPage
                  detail={detail}
                  initialSelectedClaimId={graphFocusClaimId}
                />
              ) : activePage === 'inspector' ? (
                <InspectorPage
                  detail={detail}
                  initialReportId={inspectorFocusReportId}
                />
              ) : (
                <DecisionReviewPage
                  detail={detail}
                  busy={busy}
                  onSendPrompt={handleSendPrompt}
                  onApproveDecision={handleApproveDecision}
                />
              )}
            </Suspense>
          </div>
        </div>
      </div>
      <GuidedTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigate={setActivePage}
      />
    </MotionConfig>
  );
}
