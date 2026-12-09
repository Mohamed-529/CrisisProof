import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  GitBranch,
  Mic,
  RotateCcw,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  EdgeRelation,
  GraphEdge,
  GraphNode,
  IncidentDetailResponse,
} from '../types';
import { StatusBadge } from '../components/StatusBadge';

interface EvidenceGraphPageProps {
  detail: IncidentDetailResponse;
  initialSelectedClaimId?: string | null;
}

interface PlacedNode {
  node: GraphNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

const EDGE_THEME: Record<
  EdgeRelation,
  { stroke: string; dash?: string; pillBg: string; pillText: string }
> = {
  SUPPORTS: { stroke: '#0F1E3C', pillBg: '#E0F2FE', pillText: '#0F1E3C' },
  CONTRADICTS: { stroke: '#E8544A', dash: '6 5', pillBg: '#FEF2F2', pillText: '#E8544A' },
  MENTIONS: { stroke: '#B45309', dash: '3 4', pillBg: '#FFFBEB', pillText: '#B45309' },
  DUPLICATE_OF: { stroke: '#64748B', dash: '4 4', pillBg: '#E2E8F0', pillText: '#0F1E3C' },
  VERIFIED_BY: { stroke: '#0284C7', pillBg: '#E0F2FE', pillText: '#0F1E3C' },
};

const RELATION_FILTERS: Array<EdgeRelation | 'ALL'> = [
  'ALL',
  'SUPPORTS',
  'CONTRADICTS',
  'MENTIONS',
  'VERIFIED_BY',
];

function wrapTwoLines(text: string, max: number): [string, string] {
  if (text.length <= max) return [text, ''];
  const cut = text.lastIndexOf(' ', max);
  const idx = cut > Math.floor(max * 0.45) ? cut : max;
  const l1 = text.slice(0, idx).trim();
  const rest = text.slice(idx).trim();
  const l2 = rest.length <= max ? rest : `${rest.slice(0, max - 1)}…`;
  return [l1, l2];
}

function getClaimAccent(status: string): string {
  switch (status) {
    case 'SUPPORTED':
      return '#0F1E3C';
    case 'CONFLICTING':
      return '#E8544A';
    case 'UNVERIFIED':
      return '#B45309';
    case 'LOCATION_UNCONFIRMED':
      return '#64748B';
    default:
      return '#64748B';
  }
}

export function EvidenceGraphPage({
  detail,
  initialSelectedClaimId = null,
}: EvidenceGraphPageProps) {
  const { graph } = detail;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialSelectedClaimId ?? detail.claims[0]?.id ?? null
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [relationFilter, setRelationFilter] = useState<EdgeRelation | 'ALL'>('ALL');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (initialSelectedClaimId) {
      setSelectedNodeId(initialSelectedClaimId);
    }
  }, [initialSelectedClaimId]);

  const visibleEdges = useMemo(() => {
    if (relationFilter === 'ALL') return graph.edges;
    return graph.edges.filter((e) => e.relation === relationFilter);
  }, [graph.edges, relationFilter]);

  const { placed, width, height } = useMemo(() => {
    const reports = graph.nodes.filter((n) => n.node_type === 'report');
    const claims = graph.nodes.filter((n) => n.node_type === 'claim');
    const checks = graph.nodes.filter((n) => n.node_type === 'verification');

    const maxRows = Math.max(reports.length, claims.length, checks.length, 1);
    const rowSpacing = 98;
    const topPad = 64;
    const svgHeight = Math.max(460, topPad + maxRows * rowSpacing + 30);
    const svgWidth = 980;

    const map = new Map<string, PlacedNode>();
    const placeCol = (items: GraphNode[], x: number, w: number, h: number) => {
      const totalH = items.length * rowSpacing;
      const startY = Math.max(topPad, (svgHeight - totalH) / 2 + 10);
      items.forEach((node, i) => {
        map.set(node.id, { node, x, y: startY + i * rowSpacing, w, h });
      });
    };

    placeCol(reports, 24, 215, 68);
    placeCol(claims, 350, 275, 74);
    placeCol(checks, 735, 220, 68);

    return { placed: map, width: svgWidth, height: svgHeight };
  }, [graph.nodes]);

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId) return set;
    set.add(selectedNodeId);
    visibleEdges.forEach((e) => {
      if (e.source === selectedNodeId || e.target === selectedNodeId) {
        set.add(e.source);
        set.add(e.target);
      }
    });
    return set;
  }, [selectedNodeId, visibleEdges]);

  const activeNode: GraphNode | null =
    graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const activeEdge: GraphEdge | null =
    graph.edges.find((e) => e.id === selectedEdgeId) ?? null;

  const activeClaimRecord =
    activeNode?.node_type === 'claim'
      ? detail.claims.find((c) => c.id === activeNode.id) ?? null
      : null;

  return (
    <div className="p-4 lg:p-6 space-y-4">
      {/* Top Graph Toolbar */}
      <div className="bg-surface border border-ink/15 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <GitBranch className="h-4 w-4 text-[#0F1E3C]" />
          <h2 className="font-editorial text-lg font-semibold text-[#0F1E3C]">
            Claim-Level Evidence Graph
          </h2>
          <span className="font-mono-code rounded-[4px] border border-[#0F1E3C]/15 bg-[#EEF4F8] px-2 py-0.5 text-[11px] font-semibold text-[#0F1E3C]">
            SHA-256: {graph.graph_hash}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[4px] border border-[#0F1E3C]/15 bg-[#EEF4F8] p-0.5">
            {RELATION_FILTERS.map((rel) => (
              <button
                key={rel}
                type="button"
                onClick={() => setRelationFilter(rel)}
                className={`rounded-[3px] px-2.5 py-1 font-mono-code text-[10px] font-semibold transition-colors duration-100 ${
                  relationFilter === rel
                    ? 'bg-[#0F1E3C] text-white'
                    : 'text-[#475569] hover:text-[#0F1E3C]'
                }`}
              >
                {rel}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 rounded-[4px] border border-[#0F1E3C]/15 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
              className="rounded p-1 text-[#0F1E3C] hover:bg-[#EEF4F8]"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-code px-1.5 text-[10px] font-semibold text-[#0F1E3C]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
              className="rounded p-1 text-[#0F1E3C] hover:bg-[#EEF4F8]"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="rounded p-1 text-[#0F1E3C] hover:bg-[#EEF4F8]"
              aria-label="Reset zoom"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive 2.5D Layered NetworkX Graph (9 cols) + Right Provenance Inspector (3 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div
          data-tour="evidence-graph-canvas"
          className="lg:col-span-9 bg-surface border-2 border-navy rounded-md overflow-hidden"
        >
          <div className="graph-dot-grid relative overflow-x-auto">
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                width: `${100 / zoom}%`,
              }}
            >
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full min-w-[760px] h-auto block select-none"
                role="img"
                aria-label="Interactive 2.5D Claim-Level Evidence Graph"
              >
                <defs>
                  {(['SUPPORTS', 'CONTRADICTS', 'MENTIONS', 'DUPLICATE_OF', 'VERIFIED_BY'] as EdgeRelation[]).map(
                    (rel) => (
                      <marker
                        key={rel}
                        id={`forensic-arrow-${rel}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={EDGE_THEME[rel].stroke} />
                      </marker>
                    )
                  )}
                  {/* Subtle 2.5D Z-elevation shadow for active/hovered graph nodes */}
                  <filter id="node-z-elevate" x="-8%" y="-8%" width="118%" height="128%">
                    <feDropShadow dx="0" dy="5" stdDeviation="3.5" floodColor="#0F1E3C" floodOpacity="0.16" />
                  </filter>
                </defs>

                <text x={24} y={32} fill="#475569" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  01 · SOURCE REPORTS
                </text>
                <text x={350} y={32} fill="#0F1E3C" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  02 · ATOMIC CLAIMS (INDEPENDENT STATES)
                </text>
                <text x={735} y={32} fill="#475569" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  03 · DETERMINISTIC CHECKS
                </text>

                {visibleEdges.map((edge) => {
                  const src = placed.get(edge.source);
                  const dst = placed.get(edge.target);
                  if (!src || !dst) return null;

                  const isRight = src.x > dst.x;
                  const x1 = isRight ? src.x : src.x + src.w;
                  const y1 = src.y + src.h / 2;
                  const x2 = isRight ? dst.x + dst.w : dst.x;
                  const y2 = dst.y + dst.h / 2;
                  const dx = Math.abs(x2 - x1) * 0.45;
                  const c1x = isRight ? x1 - dx : x1 + dx;
                  const c2x = isRight ? x2 + dx : x2 - dx;
                  const d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;

                  const theme = EDGE_THEME[edge.relation] ?? EDGE_THEME.MENTIONS;
                  const isHi =
                    selectedEdgeId === edge.id ||
                    (selectedNodeId !== null &&
                      (edge.source === selectedNodeId || edge.target === selectedNodeId));
                  const dimmed = (selectedNodeId !== null || selectedEdgeId !== null) && !isHi;
                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;

                  return (
                    <g
                      key={edge.id}
                      onClick={() => {
                        setSelectedNodeId(null);
                        setSelectedEdgeId(selectedEdgeId === edge.id ? null : edge.id);
                      }}
                      className="cursor-pointer"
                      opacity={dimmed ? 0.22 : 1}
                    >
                      <path
                        d={d}
                        fill="none"
                        stroke={theme.stroke}
                        strokeWidth={isHi ? 2.4 : 1.6}
                        strokeDasharray={isHi ? '6 6' : theme.dash}
                        className={isHi || edge.relation === 'CONTRADICTS' ? 'animate-edge-flow' : ''}
                        markerEnd={`url(#forensic-arrow-${edge.relation})`}
                      />
                      <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                      {(isHi || edge.relation === 'CONTRADICTS') && (
                        <g transform={`translate(${midX}, ${midY})`}>
                          <rect
                            x={-42}
                            y={-9}
                            width={84}
                            height={18}
                            rx={9}
                            fill={theme.pillBg}
                            stroke={theme.stroke}
                            strokeWidth={1}
                          />
                          <text
                            x={0}
                            y={3.5}
                            textAnchor="middle"
                            fill={theme.pillText}
                            fontSize="8.5"
                            fontWeight="700"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {edge.relation}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {Array.from(placed.values()).map(({ node, x, y, w, h }) => {
                  const isSel = selectedNodeId === node.id;
                  const isHov = hoveredNodeId === node.id;
                  const isConn = connectedIds.has(node.id);
                  const dimmed = selectedNodeId !== null && !isConn;

                  let accent = '#0F1E3C';
                  if (node.node_type === 'claim') accent = getClaimAccent(node.status);
                  else if (node.node_type === 'verification') {
                    accent =
                      node.status === 'PASS'
                        ? '#0F1E3C'
                        : node.status === 'MISSING'
                        ? '#E8544A'
                        : '#B45309';
                  }

                  const [l1, l2] =
                    node.node_type === 'claim'
                      ? wrapTwoLines(node.label, 34)
                      : [node.label.slice(0, 26), ''];

                  const elevated = isSel || isHov;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${x}, ${elevated ? y - 2 : y})`}
                      filter={elevated ? 'url(#node-z-elevate)' : undefined}
                      role="button"
                      tabIndex={0}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onClick={() => {
                        setSelectedEdgeId(null);
                        setSelectedNodeId(selectedNodeId === node.id ? null : node.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedEdgeId(null);
                          setSelectedNodeId(selectedNodeId === node.id ? null : node.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                      opacity={dimmed ? 0.25 : 1}
                    >
                      {/* 2.5D subtle extruded base ledge */}
                      <rect
                        x={2}
                        y={3}
                        width={w}
                        height={h}
                        rx={6}
                        fill="#BBD5E6"
                        opacity={elevated ? 0.85 : 0.45}
                      />
                      <rect
                        x={0}
                        y={0}
                        width={w}
                        height={h}
                        rx={6}
                        fill="#FFFFFF"
                        stroke={isSel ? '#0F1E3C' : accent}
                        strokeWidth={isSel ? 2.2 : 1.2}
                      />
                      <rect x={0} y={0} width={5} height={h} rx={2} fill={accent} />

                      <text
                        x={14}
                        y={20}
                        fill="#475569"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.id} · {(node.node_type === 'report' ? (node.modality || 'REPORT') : node.subtitle).toUpperCase().slice(0, 22)}
                      </text>
                      <text x={14} y={40} fill="#0F1E3C" fontSize="11.5" fontWeight="600">
                        {l1}
                      </text>
                      {l2 ? (
                        <text x={14} y={56} fill="#475569" fontSize="11">
                          {l2}
                        </text>
                      ) : (
                        <text x={14} y={55} fill="#64748B" fontSize="10">
                          {node.node_type === 'report'
                            ? node.subtitle.length > 26
                              ? `${node.subtitle.slice(0, 25)}…`
                              : node.subtitle
                            : 'Click to inspect'}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0F1E3C]/15 bg-[#E8F1F7] px-4 py-2.5 font-mono-code text-[10px] text-[#0F1E3C]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span className="h-0.5 w-4 bg-[#0F1E3C] inline-block" /> SUPPORTS
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#E8544A]">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#E8544A] inline-block" /> CONTRADICTS
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#B45309]">
                <span className="h-0.5 w-4 border-t-2 border-dotted border-[#B45309] inline-block" /> MENTIONS
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0284C7]">
                <span className="h-0.5 w-4 bg-[#0284C7] inline-block" /> VERIFIED_BY
              </span>
            </div>
            <span className="font-semibold">
              {graph.nodes.length} NODES · {graph.edges.length} EDGES
            </span>
          </div>
        </div>

        {/* Right Provenance Inspector */}
        <div className="lg:col-span-3 bg-surface border border-ink/15 rounded-md p-4 space-y-3 text-xs">
          <div className="border-b border-[#0F1E3C]/15 pb-2.5">
            <span className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-[#475569]">
              PROVENANCE INSPECTOR
            </span>
            <h3 className="font-editorial text-base font-semibold text-[#0F1E3C] mt-0.5">
              {activeNode
                ? `${activeNode.id} (${activeNode.node_type})`
                : activeEdge
                ? `${activeEdge.source} → ${activeEdge.target}`
                : 'Select a Node or Edge'}
            </h3>
          </div>

          {activeNode && (
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                {activeNode.node_type === 'report' && activeNode.modality === 'voice' && (
                  <Mic className="h-4 w-4 text-[#0F1E3C] shrink-0 mt-0.5" />
                )}
                {activeNode.node_type === 'report' && activeNode.modality === 'photo' && (
                  <Camera className="h-4 w-4 text-[#0F1E3C] shrink-0 mt-0.5" />
                )}
                {activeNode.node_type === 'report' && activeNode.modality === 'text' && (
                  <FileText className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                )}
                {activeNode.node_type === 'verification' && (
                  <ShieldCheck className="h-4 w-4 text-[#0284C7] shrink-0 mt-0.5" />
                )}
                {activeNode.node_type === 'claim' && (
                  <CheckCircle2 className="h-4 w-4 text-[#0F1E3C] shrink-0 mt-0.5" />
                )}
                <p className="font-editorial text-sm font-semibold text-[#0F1E3C] leading-snug">
                  {activeNode.label}
                </p>
              </div>

              {activeClaimRecord && (
                <div className="space-y-2.5">
                  <StatusBadge state={activeClaimRecord.evidence_state} />
                  <div className="rounded-[4px] border border-[#7DD3FC] bg-[#E0F2FE]/60 p-2.5">
                    <div className="font-mono-code text-[10px] font-bold uppercase text-[#0F1E3C]">
                      What Is Proven
                    </div>
                    <p className="mt-0.5 text-[#0F1E3C]">{activeClaimRecord.what_is_proven}</p>
                  </div>
                  <div className="rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] p-2.5">
                    <div className="font-mono-code text-[10px] font-bold uppercase text-[#B45309]">
                      What Cannot Be Inferred
                    </div>
                    <p className="mt-0.5 text-[#0F1E3C]">{activeClaimRecord.what_is_missing}</p>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                {Object.entries(activeNode.metadata)
                  .filter(
                    ([k]) =>
                      !(
                        activeClaimRecord &&
                        (k === 'what_is_proven' || k === 'what_is_missing')
                      )
                  )
                  .map(([k, v]) =>
                    v !== null && v !== '' ? (
                      <div key={k} className="rounded-[4px] border border-[#0F1E3C]/12 bg-[#EEF4F8]/60 p-2">
                        <div className="font-mono-code text-[10px] uppercase text-[#475569]">
                          {k.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[#0F1E3C] mt-0.5">{String(v)}</div>
                      </div>
                    ) : null
                  )}
              </div>
            </div>
          )}

          {activeEdge && (
            <div className="space-y-2">
              <span className="font-mono-code inline-block rounded-full border border-[#7DD3FC] bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold text-[#0F1E3C]">
                {activeEdge.relation}
              </span>
              <p className="text-[#0F1E3C] leading-relaxed">{activeEdge.rationale}</p>
            </div>
          )}
        </div>
      </div>

      {/* Screen-Reader Accessible Graph Equivalent (WCAG 2.2 AA) */}
      <section aria-label="Accessible Evidence Graph Summary" className="sr-only">
        <h2>Claim-Level Evidence Graph Summary</h2>
        <table>
          <caption>Atomic claims, independent evidence states, and source provenance</caption>
          <thead>
            <tr>
              <th scope="col">Claim ID</th>
              <th scope="col">Claim Statement</th>
              <th scope="col">Evidence State</th>
              <th scope="col">Supporting Reports</th>
              <th scope="col">Contradicting Reports</th>
              <th scope="col">Missing Evidence</th>
            </tr>
          </thead>
          <tbody>
            {detail.claims.map((claim) => (
              <tr key={claim.id}>
                <td>{claim.id}</td>
                <td>{claim.text}</td>
                <td>{claim.evidence_state}</td>
                <td>{claim.supporting_report_ids.join(', ') || 'None'}</td>
                <td>{claim.contradicting_report_ids.join(', ') || 'None'}</td>
                <td>{claim.what_is_missing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
