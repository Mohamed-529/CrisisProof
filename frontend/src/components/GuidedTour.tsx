import { useEffect, useMemo, useState } from 'react';
import type { NavPageId } from '../pages/OverviewPage';

export interface TourStep {
  id: string;
  page: NavPageId;
  badge: string;
  title: string;
  selector: string;
  whatToDo: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'step-1',
    page: 'home',
    badge: 'STEP 1 OF 7 · FOR CITIZENS',
    title: 'Report an Emergency',
    selector: '[data-tour="report-incident-btn"]',
    whatToDo:
      'Click Report Incident to send a quick voice message, photo, or text about a flood or roadblock—no login required.',
  },
  {
    id: 'step-2',
    page: 'citizen-report',
    badge: 'STEP 2 OF 7 · FOR CITIZENS',
    title: 'Share What You See',
    selector: '[data-tour="citizen-inputs"]',
    whatToDo:
      'Speak in Tamil or English, type what is happening, or upload a photo from the spot.',
  },
  {
    id: 'step-3',
    page: 'citizen-report',
    badge: 'STEP 3 OF 7 · FOR CITIZENS',
    title: 'Share Your Exact Location',
    selector: '[data-tour="attach-gps-btn"]',
    whatToDo:
      'Tap Attach Live GPS so emergency teams know the exact street where help is needed.',
  },
  {
    id: 'step-4',
    page: 'citizen-report',
    badge: 'STEP 4 OF 7 · FOR CITIZENS',
    title: 'Send Your Report',
    selector: '[data-tour="submit-report-btn"]',
    whatToDo:
      'Click Submit to send your report directly to the control room.',
  },
  {
    id: 'step-5',
    page: 'graph',
    badge: 'STEP 5 OF 7 · FOR CONTROL ROOM',
    title: 'For Control Room Staff: Spot What’s True vs. Conflicting',
    selector: '[data-tour="evidence-graph-canvas"]',
    whatToDo:
      'See every detail separated clearly—Blue/Green means confirmed, Red means reports disagree, and Yellow means more proof is needed.',
  },
  {
    id: 'step-6',
    page: 'inspector',
    badge: 'STEP 6 OF 7 · FOR CONTROL ROOM',
    title: 'Check Photo Time & Location',
    selector: '[data-tour="inspector-checks"]',
    whatToDo:
      'Verify whether an uploaded photo actually contains real GPS and timestamp details before trusting it.',
  },
  {
    id: 'step-7',
    page: 'decision',
    badge: 'STEP 7 OF 7 · FOR CONTROL ROOM',
    title: 'Take Safe Action & Save Record',
    selector: '[data-tour="approve-decision-btn"]',
    whatToDo:
      'Choose a safe next step (like sending a local volunteer to check) and click Record Human Decision to save an official record.',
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

  useEffect(() => {
    if (open) {
      setStepIdx(0);
      setAutoPlay(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !step) return;
    onNavigate(step.page);

    let cancelled = false;
    let tries = 0;

    const measure = () => {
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
        }, 320);
      } else if (tries < 14) {
        tries += 1;
        window.setTimeout(measure, 150);
      } else {
        setRect(null);
      }
    };

    const startTimer = window.setTimeout(measure, 180);
    window.addEventListener('resize', measure);
    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      window.removeEventListener('resize', measure);
    };
  }, [open, step, onNavigate]);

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

  const cardStyle = useMemo<React.CSSProperties>(() => {
    if (typeof window === 'undefined') return { bottom: 20, right: 20 };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(390, vw - 24);
    const cardH = 235;
    const gap = 14;

    if (!rect) {
      return {
        top: Math.max(16, (vh - cardH) / 2),
        left: Math.max(12, (vw - cardW) / 2),
        width: cardW,
      };
    }

    // 1. Prefer placing BELOW the highlighted button/card
    if (rect.top + rect.height + gap + cardH <= vh - 12) {
      return {
        top: rect.top + rect.height + gap,
        left: Math.min(Math.max(12, rect.left), vw - cardW - 12),
        width: cardW,
      };
    }
    // 2. Otherwise place ABOVE the highlighted button/card
    if (rect.top - gap - cardH >= 12) {
      return {
        top: rect.top - gap - cardH,
        left: Math.min(Math.max(12, rect.left), vw - cardW - 12),
        width: cardW,
      };
    }
    // 3. Otherwise place BESIDE (left or right) without covering the target
    if (rect.left - gap - cardW >= 12) {
      return {
        top: Math.min(Math.max(12, rect.top), vh - cardH - 12),
        left: rect.left - gap - cardW,
        width: cardW,
      };
    }
    if (rect.left + rect.width + gap + cardW <= vw - 12) {
      return {
        top: Math.min(Math.max(12, rect.top), vh - cardH - 12),
        left: rect.left + rect.width + gap,
        width: cardW,
      };
    }
    // 4. Safe fallback pinned neatly inside viewport
    return {
      bottom: 16,
      right: 16,
      width: cardW,
    };
  }, [rect]);

  if (!open || !step) return null;

  const pointerX = rect ? Math.min(window.innerWidth - 40, rect.left + rect.width - 10) : window.innerWidth / 2;
  const pointerY = rect ? Math.min(window.innerHeight - 40, rect.top + Math.min(rect.height / 2, 28)) : window.innerHeight / 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to Use CrisisProof Guide"
      className="fixed inset-0 z-[9990]"
    >
      {/* Lighter Backdrop — clicking outside immediately closes the guide */}
      <button
        type="button"
        aria-label="Close guide backdrop"
        onClick={onClose}
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.35)' }}
        className="fixed inset-0 w-full h-full border-0 transition-opacity duration-200 cursor-pointer"
      />

      {/* Crisp Glowing Spotlight Ring around Interactive Target */}
      {rect && (
        <div
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 3px #0284C7, 0 0 20px rgba(2, 132, 199, 0.45)',
          }}
          className="pointer-events-none fixed rounded-md bg-white/10 transition-all duration-300 ease-out z-[9991]"
        />
      )}

      {/* Animated Guided Pointer Beacon */}
      {rect && (
        <div
          style={{ transform: `translate3d(${pointerX}px, ${pointerY}px, 0)` }}
          className="pointer-events-none fixed top-0 left-0 transition-transform duration-300 ease-out z-[9992]"
        >
          <span className="absolute -top-2 -left-2 w-7 h-7 rounded-full border-2 border-[#0284C7] animate-ping opacity-80" />
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" className="drop-shadow-md" aria-hidden="true">
            <path
              d="M4 3L22 12.5L13.5 15L10.5 23.5L4 3Z"
              fill="#0284C7"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Smart Non-Overlapping Plain-Language Guide Card */}
      <aside
        style={cardStyle}
        className="fixed bg-surface border-2 border-navy rounded-md shadow-2xl p-base flex flex-col gap-sm z-[9995] transition-all duration-300 ease-out"
      >
        <div className="flex items-center justify-between gap-sm pb-xs border-b border-ink/15">
          <span className="px-sm py-xs bg-navy text-on-navy rounded-sm font-mono text-mono-xs font-semibold">
            {step.badge}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-xs text-muted hover:text-ink rounded-sm"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <h2 className="font-headline text-headline-md text-ink font-semibold leading-snug">
          {step.title}
        </h2>

        <p className="font-body text-body-md text-ink/90 leading-relaxed">
          {step.whatToDo}
        </p>

        <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
          <div
            className="h-full bg-[#0284C7] transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / TOUR_STEPS.length) * 100}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm border font-mono text-mono-xs font-semibold transition-colors ${
              autoPlay
                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                : 'bg-canvas text-ink border-ink/20 hover:border-navy'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {autoPlay ? 'pause' : 'play_arrow'}
            </span>
            <span>{autoPlay ? 'Pause' : 'Auto Play'}</span>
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
                Got It ✓
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
