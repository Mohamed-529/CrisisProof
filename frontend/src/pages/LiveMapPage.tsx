import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { IncidentDetailResponse } from '../types';
import { GeoMapCanvas } from '../components/GeoMapCanvas';
import { formatIST } from '../components/StatusBadge';
import type { NavPageId } from './OverviewPage';

interface LiveMapPageProps {
  detail: IncidentDetailResponse;
  onNavigate: (page: NavPageId) => void;
  onInspectReport: (reportId: string) => void;
}

export function LiveMapPage({
  detail,
  onNavigate,
  onInspectReport,
}: LiveMapPageProps) {
  const [showConfirmed, setShowConfirmed] = useState(true);
  const [showUncertain, setShowUncertain] = useState(true);
  const [modalityFilter, setModalityFilter] = useState<'all' | 'voice' | 'photo' | 'text'>('all');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    detail.reports[0]?.id ?? null
  );
  const [drawerOpen, setDrawerOpen] = useState(true);

  const filteredReports = detail.reports.filter((r) =>
    modalityFilter === 'all' ? true : r.modality === modalityFilter
  );

  const selectedReport =
    filteredReports.find((r) => r.id === selectedReportId) ?? filteredReports[0] ?? null;

  const confirmedCount = filteredReports.filter(
    (r) => Boolean(r.exif?.has_gps || r.latitude !== null)
  ).length;
  const uncertainCount = filteredReports.length - confirmedCount;

  const weatherCheck = detail.claims
    .flatMap((c) => c.deterministic_checks)
    .find((chk) => chk.check_type === 'weather_cross_check');

  return (
    /* Exact Stitch Full-Bleed Responsive Google Maps Stage (Mobile + Laptop) */
    <main className="flex-1 relative min-h-[540px] lg:min-h-[720px] bg-surface-ice overflow-hidden flex flex-col justify-between">
      {/* Full-Bleed Background 2.5D Map */}
      <div className="absolute inset-0">
        <GeoMapCanvas
          reports={filteredReports}
          claims={detail.claims}
          region={detail.incident.region}
          selectedReportId={selectedReport?.id ?? null}
          onSelectReport={(id) => {
            setSelectedReportId(id);
            setDrawerOpen(true);
          }}
          showConfirmed={showConfirmed}
          showUncertain={showUncertain}
          tilted
        />
      </div>

      {/* Floating Top-Left Layer Toggles & Modality Filter Pills */}
      <section
        aria-label="Map layer and modality controls"
        className="relative z-10 p-base flex flex-wrap items-center justify-between gap-md pointer-events-none"
      >
        <div className="flex flex-wrap items-center gap-sm pointer-events-auto">
          <div className="inline-flex items-center gap-xs p-xs bg-surface border border-ink/15 rounded-md">
            <button
              type="button"
              aria-pressed={showConfirmed}
              onClick={() => setShowConfirmed((v) => !v)}
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm font-label text-label-md ${
                showConfirmed
                  ? 'bg-navy text-on-navy'
                  : 'bg-canvas text-muted border border-ink/15'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-surface" aria-hidden="true" />
              <span>Confirmed GPS ({confirmedCount})</span>
            </button>
            <button
              type="button"
              aria-pressed={showUncertain}
              onClick={() => setShowUncertain((v) => !v)}
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm font-label text-label-md border ${
                showUncertain
                  ? 'bg-unverified-bg text-unverified-text border-unverified-border'
                  : 'bg-canvas text-muted border-ink/15'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full border border-dashed border-unverified-text"
                aria-hidden="true"
              />
              <span>Uncertain Locations ({uncertainCount})</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-xs p-xs bg-surface border border-ink/15 rounded-full">
            {(['all', 'voice', 'photo', 'text'] as const).map((mod) => (
              <button
                key={mod}
                type="button"
                aria-pressed={modalityFilter === mod}
                onClick={() => setModalityFilter(mod)}
                className={`px-sm py-xs rounded-full font-label text-label-md capitalize ${
                  modalityFilter === mod
                    ? 'bg-navy text-on-navy'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {mod}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Right-Side Crisp Slide-Over Marker Detail Card (with Deep Navy [ ] Brackets) */}
      <AnimatePresence mode="wait">
        {drawerOpen && selectedReport && (
          <motion.aside
            key={selectedReport.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            aria-label="Selected marker details"
            className="relative lg:absolute lg:top-20 lg:right-base z-20 m-base lg:m-0 w-auto lg:w-96 bg-surface border border-navy rounded-md p-base flex flex-col gap-md"
          >
            <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

            <header className="flex items-start justify-between gap-sm pb-sm border-b border-ink/15">
              <div>
                <span className="font-mono text-mono-xs text-muted">
                  SELECTED PIN · {selectedReport.id}
                </span>
                <h2 className="font-headline text-headline-sm text-ink">
                  {selectedReport.location_hint || 'Location Unconfirmed'}
                </h2>
              </div>
              <div className="flex items-center gap-xs">
                <span
                  className={`px-sm py-xs rounded-full border font-mono text-mono-xs ${
                    selectedReport.exif?.has_gps || selectedReport.latitude !== null
                      ? 'bg-supported-bg text-supported-text border-supported-border'
                      : 'bg-unverified-bg text-unverified-text border-unverified-border'
                  }`}
                >
                  {selectedReport.exif?.has_gps || selectedReport.latitude !== null
                    ? 'GPS LOCKED'
                    : 'UNCONFIRMED'}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close marker details"
                  className="text-muted hover:text-ink p-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            </header>

            <dl className="grid grid-cols-2 gap-sm">
              <div>
                <dt className="font-label text-label-sm text-muted">Reporter</dt>
                <dd className="font-mono text-mono-xs text-ink truncate">
                  {selectedReport.reporter_name}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-muted">Intake Time</dt>
                <dd className="font-mono text-mono-xs text-ink tabular-nums">
                  {formatIST(selectedReport.submitted_at)}
                </dd>
              </div>
            </dl>

            <p className="font-body text-body-sm text-ink bg-canvas border border-ink/15 rounded-sm p-sm">
              “{selectedReport.transcript || selectedReport.raw_text}”
            </p>

            <div className="flex items-center justify-between gap-sm pt-xs border-t border-ink/15">
              <button
                type="button"
                onClick={() => {
                  onInspectReport(selectedReport.id);
                  onNavigate('inspector');
                }}
                className="font-label text-label-md text-ink underline"
              >
                Inspect Provenance
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-xs px-md py-xs bg-navy text-on-navy rounded-sm hover:bg-navy-hover font-label text-label-md"
              >
                Open Workspace
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Bottom-Left Quiet Static Open-Meteo Regional Weather Telemetry Card (above map pin bar) */}
      <aside
        aria-label="Regional weather telemetry"
        className="relative lg:absolute lg:bottom-16 lg:left-base z-20 m-base lg:m-0 w-[calc(100%-2rem)] lg:w-96 bg-surface border border-ink/15 rounded-md p-md flex flex-col gap-xs shadow-sm"
      >
        <div className="flex items-center justify-between gap-sm">
          <span className="font-mono text-mono-xs text-ink uppercase">OPEN-METEO TELEMETRY</span>
          <span className="font-mono text-mono-xs text-muted tabular-nums">
            {weatherCheck?.status ?? 'LIVE'}
          </span>
        </div>
        <p className="font-body text-body-sm text-ink">
          {weatherCheck?.summary ??
            `Regional precipitation telemetry active for ${detail.incident.region}.`}
        </p>
        <p className="font-mono text-mono-xs text-muted">
          LIMITATION: {weatherCheck?.limitation ?? 'Regional grid resolution; does not confirm street-level water depth.'}
        </p>
      </aside>

      {/* Screen-Reader Accessible Location & Provenance List (WCAG 2.2 AA) */}
      <section aria-label="Accessible Location Provenance List" className="sr-only">
        <h2>Incident Map Locations and GPS Verification Status</h2>
        <ul>
          {filteredReports.map((r) => {
            const hasGps = Boolean(r.exif?.has_gps || r.latitude !== null);
            return (
              <li key={r.id}>
                Report {r.id} ({r.modality}) by {r.reporter_name}:{' '}
                {hasGps
                  ? `Confirmed GPS (${r.latitude ?? r.exif?.latitude}, ${r.longitude ?? r.exif?.longitude})`
                  : `Location unconfirmed — no EXIF GPS or device pin (${r.location_hint ?? 'no street hint'})`}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
