import { useMemo, useState } from 'react';
import type { FarmerProfile, GraphEdge, GraphNode, GraphNodeType, VoiceConversation } from '../types';

interface ContextGraphViewProps {
  farmer: FarmerProfile;
  nodes: GraphNode[];
  edges: GraphEdge[];
  conversations: VoiceConversation[];
}

const NODE_TYPE_COLORS: Record<GraphNodeType, { fill: string; stroke: string; text: string; laneLabel: string }> = {
  location: { fill: '#F0F9FF', stroke: '#0369A1', text: '#0C4A6E', laneLabel: 'Field / Plot' },
  weather: { fill: '#FFFBEB', stroke: '#B45309', text: '#78350F', laneLabel: 'Weather & Triggers' },
  crop: { fill: '#ECFDF3', stroke: '#15803D', text: '#14532D', laneLabel: 'Crop & Stage' },
  symptom: { fill: '#FEF2F2', stroke: '#DC2626', text: '#7F1D1D', laneLabel: 'Observed Symptoms' },
  treatment: { fill: '#F5F3FF', stroke: '#6D28D9', text: '#4C1D95', laneLabel: 'Inputs & Replies' },
  date: { fill: '#F8FAFC', stroke: '#475569', text: '#1E293B', laneLabel: 'Dates' },
  incident: { fill: '#166534', stroke: '#14532D', text: '#FFFFFF', laneLabel: 'Connected Incident' },
};

const LANE_ORDER: GraphNodeType[] = ['location', 'weather', 'crop', 'symptom', 'treatment', 'date', 'incident'];

export function ContextGraphView({ farmer, nodes, edges, conversations }: ContextGraphViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(nodes[0]?.id || null);
  const [typeFilter, setTypeFilter] = useState<'all' | GraphNodeType>('all');

  const positionedNodes = useMemo(() => {
    const filtered = typeFilter === 'all' ? nodes : nodes.filter((n) => n.node_type === typeFilter);
    const activeLanes = LANE_ORDER.filter((lane) => filtered.some((n) => n.node_type === lane));
    const width = 880;
    const height = 430;
    const laneCount = Math.max(1, activeLanes.length);

    return filtered.map((node) => {
      const laneIdx = Math.max(0, activeLanes.indexOf(node.node_type));
      const sameLane = filtered.filter((n) => n.node_type === node.node_type);
      const itemIdx = sameLane.findIndex((n) => n.id === node.id);

      const x =
        laneCount === 1
          ? width / 2
          : 95 + (laneIdx / Math.max(1, laneCount - 1)) * (width - 190);
      const y =
        sameLane.length === 1
          ? height / 2
          : 88 + (itemIdx / Math.max(1, sameLane.length - 1)) * (height - 176);

      return { ...node, x, y };
    });
  }, [nodes, typeFilter]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, (typeof positionedNodes)[number]>();
    for (const n of positionedNodes) map.set(n.id, n);
    return map;
  }, [positionedNodes]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;
  const connectedEdges = selectedNode
    ? edges.filter((e) => e.source_id === selectedNode.id || e.target_id === selectedNode.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E7E0] rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#EEF2EC]">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#141A15]">
              Voice Context Graph — {farmer.name}
            </h1>
            <p className="text-sm text-[#525E54] mt-1">
              Connects crop, weather, plot, treatment, and symptom facts automatically across separate voice messages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4F7F3] rounded-lg border border-[#E2E7E0]">
            {(['all', 'crop', 'weather', 'symptom', 'treatment', 'incident'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab
                    ? 'bg-white text-[#141A15] shadow-xs'
                    : 'text-[#525E54] hover:text-[#141A15]'
                }`}
              >
                {tab === 'all' ? 'All Nodes' : NODE_TYPE_COLORS[tab].laneLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-start">
          {/* Interactive SVG Graph Canvas */}
          <div className="lg:col-span-8 bg-[#F8F9F7] border border-[#E2E7E0] rounded-xl overflow-hidden">
            {positionedNodes.length === 0 ? (
              <div className="h-[360px] flex items-center justify-center text-sm text-[#525E54]">
                No Context Graph nodes match this filter yet.
              </div>
            ) : (
              <svg viewBox="0 0 880 430" className="w-full h-auto block select-none" role="img" aria-label="Voice Context Graph Visualization">
                <defs>
                  <marker
                    id="arrow-muted"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A396" />
                  </marker>
                  <marker
                    id="arrow-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#166534" />
                  </marker>
                </defs>

                {/* Subtle column guide lines */}
                {LANE_ORDER.map((lane) => {
                  const laneNodes = positionedNodes.filter((n) => n.node_type === lane);
                  if (laneNodes.length === 0) return null;
                  const x = laneNodes[0].x;
                  return (
                    <g key={lane}>
                      <line x1={x} y1={32} x2={x} y2={404} stroke="#E4EAE2" strokeDasharray="3 4" />
                      <text
                        x={x}
                        y={22}
                        textAnchor="middle"
                        className="fill-[#525E54] text-[10px] font-medium"
                      >
                        {NODE_TYPE_COLORS[lane].laneLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Graph Edges */}
                {edges.map((edge) => {
                  const src = nodeMap.get(edge.source_id);
                  const tgt = nodeMap.get(edge.target_id);
                  if (!src || !tgt) return null;

                  const isHighlighted =
                    selectedNode && (edge.source_id === selectedNode.id || edge.target_id === selectedNode.id);

                  const midX = (src.x + tgt.x) / 2;
                  const midY = (src.y + tgt.y) / 2 - 14;

                  return (
                    <g key={edge.id}>
                      <path
                        d={`M ${src.x} ${src.y} Q ${midX} ${midY} ${tgt.x} ${tgt.y}`}
                        fill="none"
                        stroke={isHighlighted ? '#166534' : '#B7C2B5'}
                        strokeWidth={isHighlighted ? 2.2 : 1.3}
                        markerEnd={isHighlighted ? 'url(#arrow-active)' : 'url(#arrow-muted)'}
                        opacity={selectedNode && !isHighlighted ? 0.35 : 0.95}
                      />
                      <text
                        x={midX}
                        y={midY + 4}
                        textAnchor="middle"
                        className={`text-[9px] font-mono ${
                          isHighlighted ? 'fill-[#166534] font-semibold' : 'fill-[#68756A]'
                        }`}
                        opacity={selectedNode && !isHighlighted ? 0.45 : 1}
                      >
                        {edge.relation}
                      </text>
                    </g>
                  );
                })}

                {/* Graph Nodes */}
                {positionedNodes.map((node) => {
                  const style = NODE_TYPE_COLORS[node.node_type] || NODE_TYPE_COLORS.symptom;
                  const isSelected = selectedNode?.id === node.id;
                  const boxWidth = 148;
                  const boxHeight = 52;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x - boxWidth / 2}, ${node.y - boxHeight / 2})`}
                      onClick={() => setSelectedNodeId(node.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        width={boxWidth}
                        height={boxHeight}
                        rx={10}
                        fill={style.fill}
                        stroke={isSelected ? '#141A15' : style.stroke}
                        strokeWidth={isSelected ? 2.5 : 1.4}
                      />
                      <text
                        x={12}
                        y={22}
                        fill={style.text}
                        className="text-[12px] font-semibold"
                      >
                        {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
                      </text>
                      <text
                        x={12}
                        y={38}
                        fill={node.node_type === 'incident' ? '#DCFCE7' : '#525E54'}
                        className="text-[10px]"
                      >
                        {node.subtitle.length > 21 ? `${node.subtitle.slice(0, 20)}…` : node.subtitle}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Selected Node Provenance Inspector */}
          <div className="lg:col-span-4 border border-[#E2E7E0] rounded-xl p-5 bg-white space-y-4">
            {selectedNode ? (
              <>
                <div className="pb-3 border-b border-[#EEF2EC]">
                  <div className="text-xs font-mono uppercase text-[#166534]">
                    {NODE_TYPE_COLORS[selectedNode.node_type]?.laneLabel || selectedNode.node_type}
                  </div>
                  <h2 className="font-display text-lg font-semibold text-[#141A15] mt-1">
                    {selectedNode.label}
                  </h2>
                  <p className="text-sm text-[#525E54] mt-0.5">{selectedNode.subtitle}</p>
                  <div className="flex items-center gap-3 text-xs font-mono text-[#525E54] tabular-nums mt-2">
                    <span>Mentions: {selectedNode.mention_count}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Updated {new Date(selectedNode.last_seen).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#374239]">
                    Connected Relationships ({connectedEdges.length})
                  </div>
                  {connectedEdges.length === 0 ? (
                    <p className="text-xs text-[#525E54]">No edges linked to this node yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {connectedEdges.map((edge) => {
                        const source = nodes.find((n) => n.id === edge.source_id);
                        const target = nodes.find((n) => n.id === edge.target_id);
                        const evidence = conversations.find((c) => c.id === edge.evidence_conversation_id);
                        return (
                          <div
                            key={edge.id}
                            className="p-3 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg text-xs space-y-1"
                          >
                            <div className="font-medium text-[#141A15]">
                              {source?.label} <span className="font-mono text-[#166534] mx-1">{edge.relation}</span> {target?.label}
                            </div>
                            {evidence && (
                              <div className="text-[#525E54] line-clamp-2">
                                From voice log ({new Date(evidence.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}): &ldquo;{evidence.transcript_english}&rdquo;
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-sm text-[#525E54]">
                Click any node in the graph to inspect cross-conversation links.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
