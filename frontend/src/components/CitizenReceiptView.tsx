import type { ClaimRecord, ReportRecord } from '../types';
import { StatusBadge, formatISTDateTime } from './StatusBadge';

interface CitizenReceiptViewProps {
  confirmedReport: ReportRecord | null;
  claims: ClaimRecord[];
  graphHash: string;
  onAddFollowUp: () => void;
  onOpenOperatorWorkspace: () => void;
}

export function CitizenReceiptView({
  confirmedReport,
  claims,
  graphHash,
  onAddFollowUp,
  onOpenOperatorWorkspace,
}: CitizenReceiptViewProps) {
  const hasGps = Boolean(
    confirmedReport?.exif?.has_gps || confirmedReport?.latitude !== null
  );

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink font-body">
      <header className="bg-navy text-on-navy border-b border-ink/15">
        <div className="max-w-5xl mx-auto px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-md">
            <div className="w-10 h-10 rounded-sm bg-surface flex items-center justify-center overflow-hidden">
              <img
                src="/images/crisisproof-logo.png"
                alt="CrisisProof owl emblem"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex items-center gap-sm">
              <span className="font-headline text-headline-md text-on-navy tracking-tight">
                CrisisProof
              </span>
              <span className="font-mono text-mono-xs text-surface-ice uppercase tracking-wider">
                FORENSIC INTAKE RECEIPT
              </span>
            </div>
          </div>
          <div className="flex items-center gap-md">
            <span className="font-mono text-mono-sm text-surface-ice tabular-nums">
              {confirmedReport?.id ?? 'RPT-04'}
            </span>
            <button
              type="button"
              onClick={onOpenOperatorWorkspace}
              className="inline-flex items-center gap-xs px-md py-xs bg-navy-hover text-surface-ice hover:text-on-navy border border-surface-ice/30 rounded-sm font-label text-label-md"
            >
              <span>Operator EOC</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-5xl w-full mx-auto px-base lg:px-lg py-lg flex flex-col gap-lg focus:outline-none"
      >
        <section
          aria-label="Submission confirmation"
          className="bg-surface-ice border-2 border-navy rounded-md p-lg flex flex-col gap-base"
        >
          <div className="flex flex-wrap items-start justify-between gap-md pb-base border-b border-ink/15">
            <div className="flex flex-col gap-sm">
              <div>
                <span
                  role="status"
                  className="inline-flex items-center gap-xs px-md py-xs bg-unverified-bg text-unverified-text border border-unverified-border rounded-full"
                >
                  <span
                    className="w-2 h-2 rounded-full bg-unverified-text animate-telemetry"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-mono-sm">Received · Pending Verification</span>
                </span>
              </div>
              <h1 className="font-headline text-headline-lg text-ink">
                Report {confirmedReport?.id ?? 'RPT-04'} logged for claim-level verification
              </h1>
              <p className="font-body text-body-md text-ink/85 max-w-prose">
                Your multimodal evidence has been hashed and preserved verbatim. {claims.length}{' '}
                atomic claim(s) were extracted and queued for independent EOC operator
                corroboration.
              </p>
            </div>

            <span
              role="status"
              className={`inline-flex items-center gap-xs px-md py-xs rounded-full border ${
                hasGps
                  ? 'bg-supported-bg text-supported-text border-supported-border'
                  : 'bg-location-unconfirmed-bg text-location-unconfirmed-text border-location-unconfirmed-border'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                my_location
              </span>
              <span className="font-mono text-mono-xs">
                {hasGps ? 'GPS PROVENANCE ATTACHED' : 'LOCATION UNCONFIRMED'}
              </span>
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
            <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <dt className="font-label text-label-sm text-muted uppercase">Report Reference ID</dt>
              <dd className="font-mono text-mono-md text-ink tabular-nums">
                {confirmedReport?.id ?? '—'}
              </dd>
            </div>
            <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <dt className="font-label text-label-sm text-muted uppercase">Intake Timestamp (IST)</dt>
              <dd className="font-mono text-mono-md text-ink tabular-nums">
                {confirmedReport ? formatISTDateTime(confirmedReport.submitted_at) : '—'}
              </dd>
            </div>
            <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <dt className="font-label text-label-sm text-muted uppercase">Captured Coordinates</dt>
              <dd className="font-mono text-mono-md text-ink tabular-nums">
                {confirmedReport &&
                confirmedReport.latitude !== null &&
                confirmedReport.longitude !== null
                  ? `${confirmedReport.latitude}° N, ${confirmedReport.longitude}° E`
                  : confirmedReport?.location_hint || 'Unconfirmed'}
              </dd>
            </div>
            <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
              <dt className="font-label text-label-sm text-muted uppercase">Graph SHA-256</dt>
              <dd className="font-mono text-mono-sm text-ink truncate tabular-nums">
                {graphHash}
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-label="Evidence and atomic claims comparison"
          className="grid grid-cols-1 lg:grid-cols-12 gap-base items-stretch"
        >
          <div className="lg:col-span-5 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-base">
            <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
              <div>
                <h2 className="font-headline text-headline-md text-ink">
                  Preserved Verbatim Evidence
                </h2>
                <p className="font-body text-body-sm text-ink/80">Immutable citizen inputs</p>
              </div>
              <span className="font-mono text-mono-xs text-ink">
                {confirmedReport?.modality.toUpperCase()}
              </span>
            </header>

            {confirmedReport?.media_url && confirmedReport.modality === 'photo' && (
              <article className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm">
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <span className="inline-flex items-center gap-xs font-label text-label-md text-ink">
                    <span className="material-symbols-outlined text-[16px] text-navy" aria-hidden="true">
                      photo_camera
                    </span>
                    <span>Photo Upload</span>
                  </span>
                  <span className="font-mono text-mono-xs text-muted tabular-nums">
                    {confirmedReport.exif?.timestamp ? 'EXIF OK' : 'NO EXIF'}
                  </span>
                </div>
                <div className="relative rounded-sm overflow-hidden border border-ink/15">
                  <img
                    src={confirmedReport.media_url}
                    alt="Preserved photograph"
                    className="w-full h-40 object-cover"
                  />
                </div>
              </article>
            )}

            {confirmedReport && (
              <article className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm">
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <span className="inline-flex items-center gap-xs font-label text-label-md text-ink">
                    <span className="material-symbols-outlined text-[16px] text-navy" aria-hidden="true">
                      edit_note
                    </span>
                    <span>Verbatim Submission</span>
                  </span>
                  <span className="font-mono text-mono-xs text-muted">UNALTERED</span>
                </div>
                <blockquote className="font-body text-body-sm text-ink bg-canvas border border-ink/15 rounded-sm p-sm">
                  “{confirmedReport.transcript || confirmedReport.raw_text || confirmedReport.visual_observations}”
                </blockquote>
              </article>
            )}
          </div>

          <section
            className="lg:col-span-2 flex lg:flex-col items-center justify-center gap-md py-sm"
            aria-label="Claim decomposition pipeline"
          >
            <div className="hidden lg:flex flex-col items-center justify-around h-full w-full py-xl">
              {(['EXTRACT', 'PARSE', 'INDEX'] as const).map((step) => (
                <div key={step} className="flex flex-col items-center gap-xs w-full">
                  <span className="font-mono text-mono-xs text-ink bg-surface border border-navy px-xs py-xs rounded-sm">
                    {step}
                  </span>
                  <svg className="w-full h-6" viewBox="0 0 120 24" fill="none" aria-hidden="true">
                    <line
                      x1="4"
                      y1="12"
                      x2="108"
                      y2="12"
                      stroke="#0F1E3C"
                      strokeWidth="1.5"
                      strokeDasharray="6 6"
                      className="animate-edge-flow"
                    />
                    <polygon points="108,8 116,12 108,16" fill="#0F1E3C" />
                  </svg>
                </div>
              ))}
            </div>
            <div className="flex lg:hidden items-center gap-xs px-md py-xs bg-surface text-ink border border-navy rounded-full">
              <span className="font-mono text-mono-xs">EXTRACT → PARSE → INDEX</span>
            </div>
          </section>

          <div className="lg:col-span-5 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-base">
            <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
              <div>
                <h2 className="font-headline text-headline-md text-ink">
                  Extracted Atomic Claims
                </h2>
                <p className="font-body text-body-sm text-ink/80">
                  Independent verification queue
                </p>
              </div>
              <span className="font-mono text-mono-xs text-ink">{claims.length} CLAIMS</span>
            </header>

            {claims.map((c) => (
              <article
                key={c.id}
                className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm hover:border-navy transition-colors duration-100"
              >
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <span className="font-mono text-mono-xs text-muted tabular-nums">
                    {c.id} · {c.category.toUpperCase()}
                  </span>
                  <StatusBadge state={c.evidence_state} compact />
                </div>
                <p className="font-body text-body-sm text-ink">{c.text}</p>
                <p className="pt-xs border-t border-ink/15 font-mono text-mono-xs text-muted">
                  {c.state_rationale}
                </p>
              </article>
            ))}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-md pt-base border-t border-ink/15">
          <button
            type="button"
            onClick={onAddFollowUp}
            className="inline-flex items-center gap-xs px-base py-md bg-surface text-ink border border-ink/25 rounded-sm hover:border-navy font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_circle
            </span>
            <span>Add Follow-Up Report</span>
          </button>
          <button
            type="button"
            onClick={onOpenOperatorWorkspace}
            className="inline-flex items-center gap-xs px-lg py-md bg-navy text-on-navy border border-navy rounded-sm hover:bg-navy-hover font-label text-label-lg"
          >
            <span>Open Operator Workspace</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </footer>
      </main>
    </div>
  );
}
