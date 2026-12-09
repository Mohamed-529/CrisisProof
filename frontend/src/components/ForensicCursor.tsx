import { useEffect, useRef, useState } from 'react';

interface PulseRipple {
  id: number;
  x: number;
  y: number;
}

/**
 * Forensic Tactical Reticle Cursor matching CrisisProof's Deep Navy (#0F1E3C)
 * and Tactical Crimson (#C93B32) palette.
 * Automatically disabled on touch devices and when prefers-reduced-motion is active.
 */
export function ForensicCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [pulses, setPulses] = useState<PulseRipple[]>([]);

  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ x: -100, y: -100 });
  const currentRef = useRef({ x: -100, y: -100 });
  const pulseIdRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setEnabled(finePointer.matches && !reducedMotion.matches);
    update();
    finePointer.addEventListener?.('change', update);
    reducedMotion.addEventListener?.('change', update);
    return () => {
      finePointer.removeEventListener?.('change', update);
      reducedMotion.removeEventListener?.('change', update);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let rafId = 0;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const tick = () => {
      currentRef.current.x = lerp(currentRef.current.x, targetRef.current.x, 0.22);
      currentRef.current.y = lerp(currentRef.current.y, targetRef.current.y, 0.22);

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentRef.current.x}px, ${currentRef.current.y}px, 0)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetRef.current.x}px, ${targetRef.current.y}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    const onMove = (e: MouseEvent) => {
      targetRef.current.x = e.clientX;
      targetRef.current.y = e.clientY;
      setVisible(true);
      const el = e.target as HTMLElement | null;
      const isClickable = Boolean(
        el?.closest('button, a, [role="button"], input, textarea, select, label')
      );
      setInteractive(isClickable);
    };

    const onDown = (e: MouseEvent) => {
      setPressed(true);
      const id = ++pulseIdRef.current;
      setPulses((prev) => [...prev.slice(-3), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setPulses((prev) => prev.filter((p) => p.id !== id));
      }, 520);
    };

    const onUp = () => setPressed(false);
    const onLeave = () => setVisible(false);

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mousedown', onDown, { passive: true });
    window.addEventListener('mouseup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden">
      {/* Trailing Forensic Precision Reticle */}
      <div
        ref={ringRef}
        style={{
          opacity: visible ? 1 : 0,
          marginLeft: interactive ? -19 : -14,
          marginTop: interactive ? -19 : -14,
          width: interactive ? 38 : 28,
          height: interactive ? 38 : 28,
        }}
        className={`fixed top-0 left-0 rounded-full transition-[width,height,margin,border-color,background-color,opacity] duration-150 ease-out flex items-center justify-center ${
          interactive
            ? 'border-[1.5px] border-[#C93B32] bg-[#C93B32]/8'
            : 'border border-[#0F1E3C]/55 bg-[#BBD5E6]/10'
        } ${pressed ? 'scale-90' : 'scale-100'}`}
      >
        {/* 4 Micro Tactical Reticle Ticks */}
        <span
          className={`absolute -top-1 left-1/2 -translate-x-1/2 w-[1.5px] h-1.5 ${
            interactive ? 'bg-[#C93B32]' : 'bg-[#0F1E3C]/70'
          }`}
        />
        <span
          className={`absolute -bottom-1 left-1/2 -translate-x-1/2 w-[1.5px] h-1.5 ${
            interactive ? 'bg-[#C93B32]' : 'bg-[#0F1E3C]/70'
          }`}
        />
        <span
          className={`absolute -left-1 top-1/2 -translate-y-1/2 h-[1.5px] w-1.5 ${
            interactive ? 'bg-[#C93B32]' : 'bg-[#0F1E3C]/70'
          }`}
        />
        <span
          className={`absolute -right-1 top-1/2 -translate-y-1/2 h-[1.5px] w-1.5 ${
            interactive ? 'bg-[#C93B32]' : 'bg-[#0F1E3C]/70'
          }`}
        />
      </div>

      {/* Crisp Center Telemetry Dot */}
      <div
        ref={dotRef}
        style={{
          opacity: visible ? 1 : 0,
          marginLeft: -2.5,
          marginTop: -2.5,
        }}
        className={`fixed top-0 left-0 w-[5px] h-[5px] rounded-full transition-colors duration-100 ${
          interactive ? 'bg-[#C93B32]' : 'bg-[#0F1E3C]'
        }`}
      />

      {/* Click Sonar Ping Ripples */}
      {pulses.map((p) => (
        <span
          key={p.id}
          style={{ left: p.x - 16, top: p.y - 16 }}
          className="fixed w-8 h-8 rounded-full border border-[#C93B32] animate-ping opacity-70"
        />
      ))}
    </div>
  );
}
