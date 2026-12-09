import { useMemo, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import type { IncidentDetailResponse, ReportModality, ReportRecord } from '../types';
import { formatIST } from '../components/StatusBadge';
import type { NavPageId } from './OverviewPage';

interface TriageInboxPageProps {
  detail: IncidentDetailResponse;
  onNavigate: (page: NavPageId) => void;
  onInspectReport: (reportId: string) => void;
}

const colHelper = createColumnHelper<ReportRecord>();

export function TriageInboxPage({
  detail,
  onNavigate,
  onInspectReport,
}: TriageInboxPageProps) {
  const [modalityTab, setModalityTab] = useState<'all' | ReportModality>('all');
  const [globalFilter, setGlobalFilter] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    detail.reports[0]?.id ?? null
  );

  const duplicateReportIds = useMemo(() => {
    return new Set(
      detail.graph.edges
        .filter((e) => e.relation === 'DUPLICATE_OF')
        .map((e) => e.source)
    );
  }, [detail.graph.edges]);

  const filtered = useMemo(() => {
    if (modalityTab === 'all') return detail.reports;
    return detail.reports.filter((r) => r.modality === modalityTab);
  }, [detail.reports, modalityTab]);

  const selectedReport =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const claimsForSelected = useMemo(() => {
    if (!selectedReport) return [];
    return detail.claims.filter(
      (c) =>
        c.supporting_report_ids.includes(selectedReport.id) ||
        c.contradicting_report_ids.includes(selectedReport.id) ||
        c.mentioning_report_ids.includes(selectedReport.id)
    );
  }, [detail.claims, selectedReport]);

  const columns = useMemo(
    () => [
      colHelper.accessor('id', {
        header: 'ID',
        cell: (info) => (
          <span className="font-mono text-mono-xs text-ink whitespace-nowrap tabular-nums">
            {info.getValue()}
          </span>
        ),
      }),
      colHelper.accessor('modality', {
        header: 'Media',
        cell: (info) => {
          const m = info.getValue();
          const icon = m === 'voice' ? 'mic' : m === 'photo' ? 'photo_camera' : 'edit_note';
          return (
            <span className="material-symbols-outlined text-[16px] text-navy" title={m}>
              {icon}
            </span>
          );
        },
      }),
      colHelper.accessor('raw_text', {
        header: 'Summary',
        cell: (info) => {
          const r = info.row.original;
          const isDup = duplicateReportIds.has(r.id);
          return (
            <div className="flex flex-col gap-xs max-w-[240px]">
              <span className="font-body text-body-sm text-ink truncate">
                {r.transcript || r.raw_text || r.visual_observations}
              </span>
              {isDup && (
                <span className="inline-flex w-fit items-center gap-xs px-xs py-0.5 bg-primary text-on-primary rounded-sm font-mono text-mono-xs">
                  Possible Duplicate (DUPLICATE_OF)
                </span>
              )}
            </div>
          );
        },
      }),
      colHelper.accessor('reporter_name', {
        header: 'Source',
        cell: (info) => (
          <span className="font-mono text-mono-xs text-muted whitespace-nowrap">
            {info.getValue()}
          </span>
        ),
      }),
      colHelper.accessor('location_hint', {
        header: 'Location',
        cell: (info) => (
          <span className="font-body text-body-sm text-ink whitespace-nowrap">
            {info.getValue() || 'Unconfirmed'}
          </span>
        ),
      }),
      colHelper.accessor('submitted_at', {
        header: 'Time IST',
        cell: (info) => (
          <span className="font-mono text-mono-xs text-muted whitespace-nowrap tabular-nums">
            {formatIST(info.getValue()).replace(' IST', '')}
          </span>
        ),
      }),
      colHelper.display({
        id: 'status',
        header: 'Status',
        cell: (info) => {
          const isDup = duplicateReportIds.has(info.row.original.id);
          return isDup ? (
            <span className="px-sm py-xs bg-primary text-on-primary rounded-full font-mono text-mono-xs">
              DUPLICATE
            </span>
          ) : (
            <span className="px-sm py-xs bg-supported-bg text-supported-text border border-supported-border rounded-full font-mono text-mono-xs">
              EXTRACTED
            </span>
          );
        },
      }),
    ],
    [duplicateReportIds]
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const counts = {
    all: detail.reports.length,
    voice: detail.reports.filter((r) => r.modality === 'voice').length,
    photo: detail.reports.filter((r) => r.modality === 'photo').length,
    text: detail.reports.filter((r) => r.modality === 'text').length,
  };

  return (
    <main className="flex-1 p-base lg:p-lg flex flex-col gap-base">
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <h1 className="font-headline text-headline-lg text-ink">
            Incoming Reports &amp; Triage Inbox
          </h1>
          <p className="font-body text-body-sm text-muted">
            Static high-density intake queue. Select any report to inspect verbatim evidence and
            extracted claims.
          </p>
        </div>
        <div className="flex items-center gap-sm">
          <input
            type="search"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Search reports..."
            className="px-md py-xs bg-surface text-ink border border-ink/15 rounded-sm font-body text-body-sm focus:border-navy focus:outline-none"
          />
          <span className="font-mono text-mono-xs text-muted tabular-nums hidden sm:inline">
            SORTED BY: INTAKE TIME (IST)
          </span>
        </div>
      </div>

      {/* Exact Stitch Top 4 Clickable Modality Filter Counters */}
      <section aria-label="Modality filter counters" className="grid grid-cols-2 sm:grid-cols-4 gap-md">
        {(
          [
            { id: 'all', label: 'All Reports', icon: null, count: counts.all },
            { id: 'voice', label: 'Voice', icon: 'mic', count: counts.voice },
            { id: 'photo', label: 'Photo', icon: 'photo_camera', count: counts.photo },
            { id: 'text', label: 'Text', icon: 'edit_note', count: counts.text },
          ] as const
        ).map((tab) => {
          const active = modalityTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModalityTab(tab.id)}
              className={`p-md border rounded-md flex items-center justify-between gap-sm text-left transition-colors duration-100 ${
                active
                  ? 'bg-navy text-on-navy border-navy'
                  : 'bg-surface text-ink border-ink/15 hover:border-navy'
              }`}
            >
              <span className="inline-flex items-center gap-xs font-label text-label-md">
                {tab.icon && (
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      active ? 'text-on-navy' : 'text-navy'
                    }`}
                    aria-hidden="true"
                  >
                    {tab.icon}
                  </span>
                )}
                <span>{tab.label}</span>
              </span>
              <span className="font-mono text-mono-md tabular-nums">
                {String(tab.count).padStart(2, '0')}
              </span>
            </button>
          );
        })}
      </section>

      {/* Split Workspace: High-Density Table (8 cols) + Ice Blue Preview Pane (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-base items-start">
        <section
          aria-label="Incoming reports table"
          className="lg:col-span-8 bg-surface border border-ink/15 rounded-md overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="bg-surface-ice border-b border-ink/15">
                    {hg.headers.map((h) => (
                      <th
                        key={h.id}
                        className="px-sm py-sm font-mono text-mono-xs text-ink uppercase whitespace-nowrap"
                      >
                        {h.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-xs hover:underline"
                          >
                            {flexRender(h.column.columnDef.header, h.getContext())}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-ink/15">
                {table.getRowModel().rows.map((row) => {
                  const isSel = selectedReport?.id === row.original.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedId(row.original.id)}
                      className={`cursor-pointer transition-colors duration-150 ${
                        isSel ? 'bg-surface-ice/45' : 'hover:bg-surface-subtle'
                      }`}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-sm py-sm">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Exact Stitch Right-Side Ice Blue Original Report Preview Pane */}
        <aside
          aria-label="Original report preview"
          className="lg:col-span-4 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md"
        >
          <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
            <div>
              <span className="font-mono text-mono-xs text-ink">
                ORIGINAL PREVIEW · {selectedReport?.id ?? '—'}
              </span>
              <h2 className="font-headline text-headline-md text-ink">Verbatim Evidence</h2>
            </div>
            {selectedReport && (
              <span className="font-mono text-mono-xs text-ink tabular-nums">
                {formatIST(selectedReport.submitted_at)}
              </span>
            )}
          </header>

          {selectedReport && (
            <>
              {selectedReport.media_url && selectedReport.modality === 'photo' && (
                <div className="relative rounded-sm overflow-hidden border border-ink/15 bg-surface">
                  <img
                    src={selectedReport.media_url}
                    alt={`Evidence thumbnail for ${selectedReport.id}`}
                    className="w-full h-36 object-cover"
                  />
                  <span className="pointer-events-none absolute top-xs left-xs w-2.5 h-2.5 border-t-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute top-xs right-xs w-2.5 h-2.5 border-t-2 border-r-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-xs left-xs w-2.5 h-2.5 border-b-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-xs right-xs w-2.5 h-2.5 border-b-2 border-r-2 border-surface" aria-hidden="true" />
                </div>
              )}

              <div className="bg-surface border border-ink/15 rounded-sm p-sm flex flex-col gap-xs">
                <span className="font-mono text-mono-xs text-muted uppercase">
                  VERBATIM CITIZEN TEXT
                </span>
                <p className="font-body text-body-sm text-ink">
                  “{selectedReport.transcript || selectedReport.raw_text || selectedReport.visual_observations}”
                </p>
              </div>

              <div className="bg-surface border border-ink/15 rounded-sm p-sm flex flex-col gap-xs">
                <span className="font-mono text-mono-xs text-muted uppercase">
                  LINKED EXTRACTED CLAIMS ({claimsForSelected.length})
                </span>
                <ul className="flex flex-col gap-xs font-mono text-mono-xs text-ink">
                  {claimsForSelected.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-sm">
                      <span className="truncate">{c.id} · {c.text}</span>
                      <span className="text-muted shrink-0">{c.evidence_state}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex gap-sm">
                <button
                  type="button"
                  onClick={() => {
                    onInspectReport(selectedReport.id);
                    onNavigate('inspector');
                  }}
                  className="flex-1 px-md py-sm bg-surface text-ink border border-ink/15 rounded-sm hover:border-navy font-label text-label-md"
                >
                  Open Inspector
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('workspace')}
                  className="flex-1 px-md py-sm bg-navy text-on-navy rounded-sm hover:bg-navy-hover font-label text-label-md"
                >
                  Workspace →
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
