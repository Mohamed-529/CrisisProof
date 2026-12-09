import { useEffect, useState } from 'react';
import type { NavPageId } from '../pages/OverviewPage';

export interface TourStep {
  id: string;
  page: NavPageId;
  badge: string;
  title: string;
  selector: string;
  whatToDo: string;
  whatHappens: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'step-home',
    page: 'home',
    badge: 'STEP 1 · START',
    title: 'Welcome to CrisisProof',
    selector: 'main h1',
    whatToDo: 'Start here to choose either the Citizen Portal (to report an emergency) or Operator EOC (to verify incoming reports).',
    whatHappens: 'Every report enters our Claim-Level Evidence Graph—no single confidence score and zero automatic emergency dispatch.',
  },
  {
    id: 'step-citizen-input',
    page: 'citizen-report',
    badge: 'STEP 2 · CITIZEN INTAKE',
    title: 'Report in Voice, Photo, or Text',
    selector: 'textarea',
    whatToDo: 'Select your language (English / தமிழ் / हिन्दी), then record a voice note, attach a flood photo, or type what you directly observe.',
    whatHappens: 'Your exact words and original photo EXIF metadata are preserved untouched; meaningless gibberish is automatically blocked.',
  },
  {
    id: 'step-citizen-map',
    page: 'citizen-report',
    badge: 'STEP 3 · LOCATION & SUBMIT',
    title: 'Pin Exact Location & Submit',
    selector: 'button[type="submit"]',
    whatToDo: 'Type a street name for live address suggestions or click "Attach Live GPS" to pin Google Maps, then click "Submit Emergency Report".',
    whatHappens: 'Gemini 2.5 Flash extracts individual atomic claims and issues an honest "Received · Pending Verification" receipt ID.',
  },
  {
    id: 'step-overview',
    page: 'overview',
    badge: 'STEP 4 · OPERATIONS OVERVIEW',
    title: 'Monitor Live Incident Metrics',
    selector: 'section[aria-label="Key incident metrics"], main section',
    whatToDo: 'Operators review clickable KPI cards (Incoming Reports, Contradicted/Unverified Claims, Pending Reviews) and live verification telemetry.',
    whatHappens: 'Clicking any metric jumps straight to the exact filtered queue—no decorative charts or hidden contradictions.',
  },
  {
    id: 'step-livemap',
    page: 'map',
    badge: 'STEP 5 · LIVE SITUATION MAP',
    title: 'Separate Confirmed GPS vs. Unconfirmed Zones',
    selector: 'section[aria-label="Map layer and modality controls"]',
    whatToDo: 'Toggle "Confirmed GPS" vs. "Uncertain Locations" or click RPT-01 / RPT-02 / RPT-03 pins on the live Google Map.',
    whatHappens: 'Unverified street mentions stay clearly separated from GPS-confirmed pins alongside regional Open-Meteo rainfall telemetry.',
  },
  {
    id: 'step-workspace',
    page: 'workspace',
    badge: 'STEP 6 · INCIDENT WORKSPACE',
    title: 'Inspect Independent Claim States',
    selector: 'section[aria-label="Claim evidence brief"]',
    whatToDo: 'Click each atomic claim on the left (e.g., Road Flooded, Road Blocked, 10 Homes Submerged, Railway Road Location).',
    whatHappens: 'The Claim Evidence Brief shows exactly what current evidence proves vs. what is missing and why the system abstains.',
  },
  {
    id: 'step-graph',
    page: 'graph',
    badge: 'STEP 7 · EVIDENCE GRAPH',
    title: 'Trace Contradictions & Provenance',
    selector: 'svg[aria-label="Interactive 2.5D Claim-Level Evidence Graph"]',
    whatToDo: 'Filter by SUPPORTS / CONTRADICTS / VERIFIED_BY or click any claim/report node on the NetworkX graph.',
    whatHappens: 'Unrelated nodes dim while the exact provenance chain lights up—exposing RPT-01 vs. RPT-03 contradictions immediately.',
  },
  {
    id: 'step-decision',
    page: 'decision',
    badge: 'STEP 8 · HUMAN DECISION & AUDIT',
    title: 'Verify, Decide & Seal the Audit Trail',
    selector: 'aside[aria-label="Human action console"]',
    whatToDo: 'Send a 1-click Verification Prompt for missing GPS, then choose an action (e.g., Scout Check), enter Operator Name + Rationale, and submit.',
    whatHappens: 'CrisisProof logs a tamper-proof AUD-XXXXXX audit entry cryptographically sealed with SHA-256 + HMAC to the exact graph state.',
  },
];

interface GuidedTourProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: NavPageId) => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTour({ open, onClose, onNavigate }: GuidedTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const step = TOUR_STEPS[stepIdx];

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) {
      setStepIdx(0);
      setAutoPlay(false);
    }
  }, [open]);

  // Navigate to the step's page and locate its target element
  useEffect(() => {
    if (!open || !step) return;
    onNavigate(step.page);

    let cancelled = false;
    let tries = 0;

    const locate = () => {
      if (cancelled) return;
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            setRect({
              top: Math.max(8, r.top - 6),
              left: Math.max(8, r.left - 6),
              width: Math.min(window.innerWidth - 16, r.width + 12),
              height: Math.min(window.innerHeight - 16, r.height + 12),
            });
          } else {
            setRect(null);
          }
        }, 280);
      } else if (tries < 12) {
        tries += 1;
        window.setTimeout(locate, 150);
      } else {
        setRect(null);
      }
    };

    const initialTimer = window.setTimeout(locate, 180);
    const onResize = () => locate();
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.removeEventListener('resize', onResize);
    };
  }, [open, step, onNavigate]);

  // Auto-play timer (advances every 4.5 seconds)
  useEffect(() => {
    if (!open || !autoPlay) return;
    const timer = window.setTimeout(() => {
      if (stepIdx < TOUR_STEPS.length - 1) {
        setStepIdx((i) => i + 1);
      } else {
        setAutoPlay(false);
      }
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [open, autoPlay, stepIdx]);

  // Keyboard navigation (Esc, Left, Right)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
      if (e.key === 'ArrowLeft' && stepIdx > 0) setStepIdx((i) => i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, onClose]);

  if (!open || !step) return null;

  const pointerX = rect ? Math.min(window.innerWidth - 44, rect.left + Math.min(rect.width * 0.65, 220)) : window.innerWidth / 2;
  const pointerY = rect ? Math.min(window.innerHeight - 44, rect.top + Math.min(rect.height * 0.35, 64)) : window.innerHeight / 2;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="CrisisProof Interactive Walkthrough Guide"
      className="fixed inset-0 z-[9990] pointer-events-none"
    >
      {/* Subtle Backdrop */}
      <div className="fixed inset-0 bg-[#0F1E3C]/25 transition-opacity duration-300" />

      {/* Highlight Spotlight Frame around Target Element */}
      {rect && (
        <div
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          className="fixed rounded-md border-2 border-[#C93B32] bg-[#C93B32]/5 shadow-[0_0_0_4px_rgba(201,59,50,0.18)] transition-all duration-500 ease-out"
        />
      )}

      {/* Animated Guided Cursor Arrow pointing straight to the active step */}
      <div
        style={{
          transform: `translate3d(${pointerX}px, ${pointerY}px, 0)`,
        }}
        className="fixed top-0 left-0 transition-transform duration-500 ease-out z-[9992]"
      >
        <span className="absolute -top-2 -left-2 w-7 h-7 rounded-full border-2 border-[#C93B32] animate-ping opacity-75" />
        <svg
          width="30"
          height="30"
          viewBox="0 0 28 28"
          fill="none"
          className="drop-shadow-md"
          aria-hidden="true"
        >
          <path
            d="M4 3L22 12.5L13.5 15L10.5 23.5L4 3Z"
            fill="#C93B32"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        <span className="ml-6 -mt-2 inline-block px-2 py-0.5 rounded-sm bg-[#0F1E3C] text-white font-mono text-[10px] font-bold shadow-sm whitespace-nowrap">
          LOOK HERE
        </span>
      </div>

      {/* Bottom-Right Crisp Editorial Walkthrough Instruction Card */}
      <aside className="pointer-events-auto fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[420px] bg-surface border-2 border-navy rounded-md shadow-2xl p-base flex flex-col gap-sm z-[9995]">
        <div className="flex items-center justify-between gap-sm pb-xs border-b border-ink/15">
          <span className="px-sm py-xs bg-navy text-on-navy rounded-sm font-mono text-mono-xs font-semibold">
            {step.badge}
          </span>
          <div className="flex items-center gap-xs">
            <span className="font-mono text-mono-xs text-muted tabular-nums">
              {stepIdx + 1} / {TOUR_STEPS.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close guided walkthrough"
              className="p-xs text-muted hover:text-ink rounded-sm"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        <h2 className="font-headline text-headline-md text-ink font-semibold">
          {step.title}
        </h2>

        <div className="flex flex-col gap-xs text-body-sm">
          <div className="bg-canvas border border-ink/10 rounded-sm p-sm">
            <div className="font-mono text-[10px] font-bold text-navy uppercase">
              What to do
            </div>
            <p className="text-ink mt-0.5 leading-relaxed">{step.whatToDo}</p>
          </div>
          <div className="bg-surface-ice/45 border border-ink/10 rounded-sm p-sm">
            <div className="font-mono text-[10px] font-bold text-primary uppercase">
              What happens next
            </div>
            <p className="text-ink mt-0.5 leading-relaxed">{step.whatHappens}</p>
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / TOUR_STEPS.length) * 100}%` }}
          />
        </div>

        {/* Controls: Auto Play + Back / Next / Finish */}
        <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm border font-mono text-mono-xs font-semibold transition-colors ${
              autoPlay
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-canvas text-ink border-ink/20 hover:border-navy'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {autoPlay ? 'pause' : 'play_arrow'}
            </span>
            <span>{autoPlay ? 'Pause Auto' : 'Auto Play'}</span>
          </button>

          <div className="flex items-center gap-xs">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => {
                setAutoPlay(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              className="px-md py-xs bg-surface text-ink border border-ink/20 hover:border-navy disabled:opacity-40 rounded-sm font-label text-label-md"
            >
              ← Back
            </button>
            {stepIdx < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }}
                className="px-md py-xs bg-navy text-on-navy hover:bg-navy-hover rounded-sm font-label text-label-md font-semibold"
              >
                Next Step →
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-md py-xs bg-primary text-on-primary hover:bg-primary-hover rounded-sm font-label text-label-md font-semibold"
              >
                Finish Guide ✓
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
