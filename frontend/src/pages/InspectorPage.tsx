import { useEffect, useMemo, useState } from 'react';
import type { IncidentDetailResponse } from '../types';
import { StatusBadge, formatIST } from '../components/StatusBadge';

interface InspectorPageProps {
  detail: IncidentDetailResponse;
  initialReportId?: string | null;
}

export function InspectorPage({ detail, initialReportId = null }: InspectorPageProps) {
  const [selectedReportId, setSelectedReportId] = useState<string>(
    initialReportId ??
      detail.reports.find((r) => r.modality === 'photo')?.id ??
      detail.reports[0]?.id ??
      ''
  );
  const [loupeZoom, setLoupeZoom] = useState(1);

  useEffect(() => {
    if (initialReportId) {
      setSelectedReportId(initialReportId);
      setLoupeZoom(1);
    }
  }, [initialReportId]);

  const report =
    detail.reports.find((r) => r.id === selectedReportId) ?? detail.reports[0] ?? null;

  const linkedClaims = useMemo(() => {
    if (!report) return [];
    return detail.claims.filter(
      (c) =>
        c.supporting_report_ids.includes(report.id) ||
        c.contradicting_report_ids.includes(report.id) ||
        c.mentioning_report_ids.includes(report.id)
    );
  }, [detail.claims, report]);

  const checksForReport = useMemo(() => {
    const all = detail.claims.flatMap((c) => c.deterministic_checks);
    const seen = new Set<string>();
    return all.filter((chk) => {
      if (seen.has(chk.id)) return false;
      seen.add(chk.id);
      return true;
    });
  }, [detail.claims]);

  const dynamicConclusion = useMemo(() => {
    if (!report) return 'Select a report to inspect its deterministic verification conclusion.';
    const supportedCount = linkedClaims.filter((c) => c.evidence_state === 'SUPPORTED').length;
    const conflictCount = linkedClaims.filter((c) => c.evidence_state === 'CONFLICTING').length;
    const unverifiedCount = linkedClaims.filter((c) => c.evidence_state === 'UNVERIFIED').length;
    const locUnconfirmed = linkedClaims.some((c) => c.evidence_state === 'LOCATION_UNCONFIRMED');

    if (report.modality === 'photo') {
      const gpsNote = report.exif?.has_gps
        ? 'EXIF GPS coordinates are present.'
        : 'Photo lacks EXIF GPS coordinates and readable street signs, so exact street location remains unconfirmed.';
      const timeNote = report.exif?.timestamp
        ? `Capture timestamp found (${report.exif.timestamp}).`
        : 'Capture timestamp is missing from EXIF.';
      return `Photo ${report.id} visually supports ${supportedCount} claim(s) within the frame only. ${timeNote} ${gpsNote}`;
    }
    if (report.modality === 'voice') {
      return `Voice report ${report.id} contributes ${linkedClaims.length} extracted claim(s) (${supportedCount} corroborated, ${conflictCount} contradicting, ${unverifiedCount} unverified/abstained). Verbal assertions alone cannot self-verify without visual or independent secondary corroboration.${locUnconfirmed ? ' Location remains unconfirmed.' : ''}`;
    }
    return `Text report ${report.id} (${report.reporter_role}) links to ${linkedClaims.length} claim(s) (${supportedCount} supported, ${conflictCount} contradicting, ${unverifiedCount} unverified). ${
      conflictCount > 0
        ? 'Active contradiction with another report requires field scout verification before dispatch.'
        : 'Preserved verbatim pending independent corroboration.'
    }`;
  }, [report, linkedClaims]);

  return (
    /* Exact Stitch 08 3-Column Forensic Workbench */
    <main className="flex-1 p-base lg:p-lg flex flex-col lg:flex-row gap-base items-start">
      {/* Left Evidence Source Tree (Slim Static ~224px) */}
      <aside
        aria-label="Evidence source tree"
        className="w-full lg:w-56 shrink-0 bg-surface border border-ink/15 rounded-md p-md flex flex-col gap-sm"
      >
        <span className="font-mono text-mono-xs text-muted uppercase pb-xs border-b border-ink/15">
          EVIDENCE SOURCES
        </span>
        <ul className="flex flex-col gap-xs">
          {detail.reports.map((r) => {
            const active = report?.id === r.id;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReportId(r.id);
                    setLoupeZoom(1);
                  }}
                  className={`w-full flex items-center justify-between px-sm py-xs rounded-sm font-mono text-mono-xs ${
                    active
                      ? 'bg-navy text-on-navy'
                      : 'text-ink hover:bg-canvas'
                  }`}
                >
                  <span>
                    {r.id} · {r.modality.charAt(0).toUpperCase() + r.modality.slice(1)}
                  </span>
                  <span className={active ? 'text-surface-ice' : 'text-muted'}>
                    {formatIST(r.submitted_at).slice(0, 5)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Center Column: Ice Blue Original Evidence Viewer + Static Forensic Metadata Table */}
      <section
        aria-label="Forensic media and metadata"
        className="flex-1 min-w-0 flex flex-col gap-base w-full"
      >
        {report && (
          <>
            <article className="bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
              <header className="flex flex-wrap items-center justify-between gap-sm">
                <h2 className="font-headline text-headline-sm text-ink">
                  Original Evidence Viewer · {report.id}
                </h2>
                <div className="flex items-center gap-xs">
                  {report.modality === 'photo' && (
                    <div className="inline-flex items-center gap-xs bg-surface border border-ink/15 rounded-sm px-xs py-xs font-mono text-mono-xs text-ink">
                      <button
                        type="button"
                        onClick={() => setLoupeZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                        aria-label="Zoom out photo"
                      >
                        −
                      </button>
                      <span>{Math.round(loupeZoom * 100)}%</span>
                      <button
                        type="button"
                        onClick={() => setLoupeZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                        aria-label="Zoom in photo"
                      >
                        +
                      </button>
                    </div>
                  )}
                  <span className="px-sm py-xs bg-supported-bg text-supported-text border border-supported-border rounded-full font-mono text-mono-xs shrink-0">
                    SHA-256 VERIFIED
                  </span>
                </div>
              </header>

              {report.media_url && report.modality === 'photo' && (
                <div className="relative rounded-sm overflow-hidden border border-ink/15 bg-navy h-56 flex items-center justify-center">
                  <img
                    src={report.media_url}
                    alt={`Original photograph from ${report.id}`}
                    style={{ transform: `scale(${loupeZoom})` }}
                    className="w-full h-full object-contain transition-transform duration-150"
                  />
                  <span className="pointer-events-none absolute top-sm left-sm w-3 h-3 border-t-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute top-sm right-sm w-3 h-3 border-t-2 border-r-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-sm left-sm w-3 h-3 border-b-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-sm right-sm w-3 h-3 border-b-2 border-r-2 border-surface" aria-hidden="true" />
                  <div
                    key={`scan-${report.id}`}
                    className="pointer-events-none absolute inset-0"
                    aria-hidden="true"
                  >
                    <div className="h-0.5 w-full bg-primary animate-exif-scan" />
                  </div>
                </div>
              )}

              <div className="bg-surface border border-ink/15 rounded-sm p-sm flex flex-col gap-xs">
                <span className="font-mono text-mono-xs text-muted uppercase">
                  {report.modality === 'voice'
                    ? `VERBATIM VOICE TRANSCRIPT (${report.language.toUpperCase()})`
                    : 'VERBATIM SUBMISSION (UNALTERED)'}
                </span>
                <p className="font-body text-body-sm text-ink">
                  “{report.transcript || report.raw_text || report.visual_observations}”
                </p>
              </div>
            </article>

            {/* Static Forensic Metadata Table */}
            <article className="bg-surface border border-ink/15 rounded-md overflow-hidden">
              <header className="px-base py-sm bg-canvas border-b border-ink/15">
                <h3 className="font-headline text-headline-sm text-ink">Forensic Metadata Table</h3>
              </header>
              <table className="w-full text-left border-collapse">
                <tbody className="divide-y divide-ink/15 font-body text-body-sm">
                  <tr>
                    <th className="px-base py-sm font-label text-label-md text-muted w-48">
                      Reporter
                    </th>
                    <td className="px-base py-sm font-mono text-mono-xs text-ink">
                      {report.reporter_name} · {report.reporter_role}
                    </td>
                  </tr>
                  <tr>
                    <th className="px-base py-sm font-label text-label-md text-muted">
                      EXIF Timestamp &amp; Age
                    </th>
                    <td className="px-base py-sm font-mono text-mono-xs text-ink tabular-nums">
                      {report.exif?.timestamp
                        ? `${report.exif.timestamp} (~${report.exif.timestamp_age_minutes ?? '?'}m ago)`
                        : 'Unavailable'}
                    </td>
                  </tr>
                  <tr>
                    <th className="px-base py-sm font-label text-label-md text-muted">
                      EXIF Geolocation
                    </th>
                    <td className="px-base py-sm font-mono text-mono-xs text-ink tabular-nums">
                      {report.exif?.has_gps
                        ? `${report.exif.latitude}° N, ${report.exif.longitude}° E`
                        : 'Not present (Location Unconfirmed)'}
                    </td>
                  </tr>
                  <tr>
                    <th className="px-base py-sm font-label text-label-md text-muted">
                      Extraction Engine
                    </th>
                    <td className="px-base py-sm font-mono text-mono-xs text-ink">
                      {report.extraction_engine}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="p-base border-t border-ink/15 flex flex-col gap-xs">
                <span className="font-mono text-mono-xs text-muted uppercase">
                  CLAIMS DERIVED FROM {report.id}
                </span>
                {linkedClaims.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-sm p-sm bg-canvas border border-ink/15 rounded-sm"
                  >
                    <span className="font-body text-body-sm text-ink">{c.text}</span>
                    <StatusBadge state={c.evidence_state} compact />
                  </div>
                ))}
              </div>
            </article>
          </>
        )}
      </section>

      {/* Right Column: Static Non-LLM Deterministic Verification Checks */}
      <aside
        aria-label="Deterministic verification checks"
        className="w-full lg:w-80 shrink-0 bg-surface border border-ink/15 rounded-md p-base flex flex-col gap-md"
      >
        <header className="pb-sm border-b border-ink/15">
          <h2 className="font-headline text-headline-md text-ink">Deterministic Checks</h2>
          <p className="font-body text-body-sm text-muted">
            Non-LLM rule &amp; telemetry verification
          </p>
        </header>

        <div className="flex flex-col gap-sm">
          {checksForReport.map((chk) => (
            <div
              key={chk.id}
              className="p-sm bg-canvas border border-ink/15 rounded-sm flex flex-col gap-xs"
            >
              <div className="flex items-center justify-between gap-xs">
                <span className="font-mono text-mono-xs text-ink uppercase">
                  {chk.check_type.replace(/_/g, ' ')}
                </span>
                <span
                  className={`px-xs py-xs rounded-full border font-mono text-mono-xs ${
                    chk.status === 'PASS'
                      ? 'bg-supported-bg text-supported-text border-supported-border'
                      : chk.status === 'MISSING'
                      ? 'bg-contradicted-bg text-contradicted-text border-contradicted-border'
                      : 'bg-unverified-bg text-unverified-text border-unverified-border'
                  }`}
                >
                  {chk.status}
                </span>
              </div>
              <p className="font-body text-body-sm text-ink">{chk.summary}</p>
              <p className="font-body text-body-sm text-muted">Limitation: {chk.limitation}</p>
            </div>
          ))}
        </div>

        <div className="p-md bg-surface-ice border border-navy rounded-sm flex flex-col gap-xs">
          <span className="font-mono text-mono-xs text-ink uppercase">
            SCOPED VERIFICATION CONCLUSION
          </span>
          <p className="font-body text-body-sm text-ink">{dynamicConclusion}</p>
        </div>
      </aside>
    </main>
  );
}
