import type { EvidenceState } from '../types';

interface StatusBadgeProps {
  state: EvidenceState;
  compact?: boolean;
}

const STATE_CONFIG: Record<
  EvidenceState,
  {
    label: string;
    pill: string;
    dot: string;
  }
> = {
  SUPPORTED: {
    label: 'SUPPORTED',
    pill: 'bg-[#E0F2FE] text-[#0F1E3C] border-[#7DD3FC]',
    dot: 'bg-[#0F1E3C]',
  },
  CONFLICTING: {
    label: 'CONTRADICTED',
    pill: 'bg-[#FEF2F2] text-[#E8544A] border-[#FECACA]',
    dot: 'bg-[#E8544A]',
  },
  UNVERIFIED: {
    label: 'UNVERIFIED',
    pill: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    dot: 'bg-[#B45309]',
  },
  LOCATION_UNCONFIRMED: {
    label: 'LOCATION_UNCONFIRMED',
    pill: 'bg-[#E2E8F0] text-[#0F1E3C] border-[#94A3B8]',
    dot: 'bg-[#0F1E3C]',
  },
  INSUFFICIENT_EVIDENCE: {
    label: 'INSUFFICIENT',
    pill: 'bg-[#E2E8F0] text-[#475569] border-[#CBD6E2]',
    dot: 'bg-[#64748B]',
  },
};

export function StatusBadge({ state, compact = false }: StatusBadgeProps) {
  const cfg = STATE_CONFIG[state] ?? STATE_CONFIG.INSUFFICIENT_EVIDENCE;
  return (
    <span
      className={`font-mono-code inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold tracking-wider ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${cfg.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      <span>{cfg.label}</span>
    </span>
  );
}

export function formatIST(iso: string): string {
  try {
    return (
      new Date(iso).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }) + ' IST'
    );
  } catch {
    return iso;
  }
}

export function formatISTDateTime(iso: string): string {
  try {
    return (
      new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) + ' IST'
    );
  } catch {
    return iso;
  }
}
