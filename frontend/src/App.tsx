import { useCallback, useEffect, useState } from 'react';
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
import { GuidedTour } from './components/GuidedTour';
import { HomePage } from './pages/HomePage';
import { CitizenPortalPage } from './pages/CitizenPortalPage';
import { OverviewPage } from './pages/OverviewPage';
import { LiveMapPage } from './pages/LiveMapPage';
import { TriageInboxPage } from './pages/TriageInboxPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { EvidenceGraphPage } from './pages/EvidenceGraphPage';
import { InspectorPage } from './pages/InspectorPage';
import { DecisionReviewPage } from './pages/DecisionReviewPage';
import type {
  IncidentDetailResponse,
  IncidentSummary,
  ReportRecord,
} from './types';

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

  // Editorial Landing Home Page — renders IMMEDIATELY on load (never flashes Operator Sidebar)
  if (activePage === 'home') {
    return (
      <MotionConfig reducedMotion="user">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-navy focus:px-md focus:py-sm focus:text-on-navy focus:font-label focus:text-label-md focus:shadow-lg"
        >
          Skip to main content
        </a>
        <HomePage
          detail={detail}
          onNavigate={setActivePage}
          onStartTour={() => setTourOpen(true)}
        />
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
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-navy focus:px-md focus:py-sm focus:text-on-navy focus:font-label focus:text-label-md focus:shadow-lg"
        >
          Skip to main content
        </a>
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
              <div className="w-10 h-10 rounded-sm bg-surface flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src="/images/crisisproof-logo.png"
                  alt="CrisisProof owl emblem"
                  className="w-full h-full object-contain"
                />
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
            {loading || !detail ? (
              <section
                aria-label="Loading incident workspace"
                className="p-base lg:p-lg flex flex-col gap-lg animate-pulse"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-base">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-28 rounded-md bg-surface border border-ink/10 p-base flex flex-col justify-between"
                    >
                      <div className="h-3 w-28 rounded-sm bg-surface-ice/80" />
                      <div className="h-8 w-16 rounded-sm bg-surface-ice" />
                      <div className="h-2.5 w-36 rounded-sm bg-canvas" />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
                  <div className="lg:col-span-7 h-80 rounded-md bg-surface-ice/60 border border-ink/10 p-base flex flex-col gap-md">
                    <div className="h-5 w-48 rounded-sm bg-surface/80" />
                    <div className="flex-1 rounded-sm bg-surface/70" />
                  </div>
                  <div className="lg:col-span-5 h-80 rounded-md bg-surface border border-ink/10 p-base flex flex-col gap-md">
                    <div className="h-5 w-44 rounded-sm bg-surface-ice/80" />
                    <div className="h-4 w-full rounded-sm bg-canvas" />
                    <div className="h-4 w-5/6 rounded-sm bg-canvas" />
                    <div className="h-4 w-3/4 rounded-sm bg-canvas" />
                    <div className="h-4 w-4/5 rounded-sm bg-canvas" />
                  </div>
                </div>
              </section>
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
