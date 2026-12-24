import { useState } from 'react';
import {
  Database,
  ScanSearch,
  PieChart,
  Network,
  GitBranch,
  BookOpen,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Loader2,
  Clock,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AIAgent, AgentStatus } from '@/types';

interface AgentFlowCanvasProps {
  agents: AIAgent[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
  isRunning: boolean;
}

interface FlowNodeMeta {
  id: string;
  x: number;
  y: number;
  title: string;
  subtitle: string;
  status: AgentStatus | 'Source' | 'Output';
  duration?: string;
  icon: typeof ScanSearch;
  agentId?: string;
  accentBg: string;
  accentText: string;
}

const NODE_W = 196;
const NODE_H = 74;

const iconByOrder: Record<number, typeof ScanSearch> = {
  1: ScanSearch,
  2: PieChart,
  3: Network,
  4: GitBranch,
  5: BookOpen,
  6: ShieldCheck,
};

const accentByOrder: Record<number, { bg: string; text: string }> = {
  1: { bg: 'bg-[#EBF2F8]', text: 'text-[#264D73]' },
  2: { bg: 'bg-[#EDF6F7]', text: 'text-[#0D9488]' },
  3: { bg: 'bg-[#ECFDF5]', text: 'text-[#059669]' },
  4: { bg: 'bg-[#FFFBEB]', text: 'text-[#B45309]' },
  5: { bg: 'bg-[#EEF2F6]', text: 'text-[#0E1F2F]' },
  6: { bg: 'bg-[#F0FDFA]', text: 'text-[#0F766E]' },
};

function bezierPath(x1: number, y1: number, x2: number, y2: number, isWrapRow = false): string {
  if (isWrapRow) {
    // Graceful S-curve dropping from end of Row 1 down to start of Row 2
    const midY = (y1 + y2) / 2;
    return `M ${x1} ${y1} C ${x1 + 52} ${y1}, ${x1 + 52} ${midY}, ${(x1 + x2) / 2} ${midY} C ${x2 - 52} ${midY}, ${x2 - 52} ${y2}, ${x2} ${y2}`;
  }
  const dx = Math.max(36, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function AgentFlowCanvas({
  agents,
  selectedAgentId,
  onSelectAgent,
  isRunning,
}: AgentFlowCanvasProps) {
  const [zoom, setZoom] = useState(1);

  const a1 = agents.find((a) => a.order === 1);
  const a2 = agents.find((a) => a.order === 2);
  const a3 = agents.find((a) => a.order === 3);
  const a4 = agents.find((a) => a.order === 4);
  const a5 = agents.find((a) => a.order === 5);
  const a6 = agents.find((a) => a.order === 6);

  // Two clean horizontal rows (4 nodes each) inside a 980 x 256 logical canvas
  const nodes: FlowNodeMeta[] = [
    {
      id: 'node-source',
      x: 24,
      y: 34,
      title: 'Spatial Dataset',
      subtitle: 'Input slide & counts',
      status: 'Source',
      icon: Database,
      accentBg: 'bg-[#0E1F2F]',
      accentText: 'text-[#2DD4BF]',
    },
    ...(a1
      ? [
          {
            id: a1.id,
            agentId: a1.id,
            x: 268,
            y: 34,
            title: a1.shortName,
            subtitle: a1.currentTask,
            status: a1.status,
            duration: a1.durationSec > 0 ? `${a1.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[1],
            accentBg: accentByOrder[1].bg,
            accentText: accentByOrder[1].text,
          },
        ]
      : []),
    ...(a2
      ? [
          {
            id: a2.id,
            agentId: a2.id,
            x: 512,
            y: 34,
            title: a2.shortName,
            subtitle: a2.currentTask,
            status: a2.status,
            duration: a2.durationSec > 0 ? `${a2.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[2],
            accentBg: accentByOrder[2].bg,
            accentText: accentByOrder[2].text,
          },
        ]
      : []),
    ...(a3
      ? [
          {
            id: a3.id,
            agentId: a3.id,
            x: 756,
            y: 34,
            title: a3.shortName,
            subtitle: a3.currentTask,
            status: a3.status,
            duration: a3.durationSec > 0 ? `${a3.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[3],
            accentBg: accentByOrder[3].bg,
            accentText: accentByOrder[3].text,
          },
        ]
      : []),
    ...(a4
      ? [
          {
            id: a4.id,
            agentId: a4.id,
            x: 24,
            y: 156,
            title: a4.shortName,
            subtitle: a4.currentTask,
            status: a4.status,
            duration: a4.durationSec > 0 ? `${a4.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[4],
            accentBg: accentByOrder[4].bg,
            accentText: accentByOrder[4].text,
          },
        ]
      : []),
    ...(a5
      ? [
          {
            id: a5.id,
            agentId: a5.id,
            x: 268,
            y: 156,
            title: a5.shortName,
            subtitle: a5.currentTask,
            status: a5.status,
            duration: a5.durationSec > 0 ? `${a5.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[5],
            accentBg: accentByOrder[5].bg,
            accentText: accentByOrder[5].text,
          },
        ]
      : []),
    ...(a6
      ? [
          {
            id: a6.id,
            agentId: a6.id,
            x: 512,
            y: 156,
            title: a6.shortName,
            subtitle: a6.currentTask,
            status: a6.status,
            duration: a6.durationSec > 0 ? `${a6.durationSec.toFixed(2)}s` : 'Pending',
            icon: iconByOrder[6],
            accentBg: accentByOrder[6].bg,
            accentText: accentByOrder[6].text,
          },
        ]
      : []),
    {
      id: 'node-output',
      x: 756,
      y: 156,
      title: 'Research Report',
      subtitle: 'Structured synthesis',
      status: 'Output',
      icon: FileText,
      accentBg: 'bg-[#0D9488]',
      accentText: 'text-white',
    },
  ];

  const edges = nodes.slice(0, -1).map((from, i) => {
    const to = nodes[i + 1];
    const isWrapRow = i === 3;
    const activeFlow =
      isRunning || from.status === 'Running' || to.status === 'Running';
    const completed =
      from.status === 'Source' ||
      from.status === 'Completed';
    return {
      id: `${from.id}->${to.id}`,
      d: bezierPath(
        from.x + NODE_W,
        from.y + NODE_H / 2,
        to.x,
        to.y + NODE_H / 2,
        isWrapRow,
      ),
      activeFlow,
      completed,
    };
  });

  const renderStatusIcon = (status: FlowNodeMeta['status']) => {
    if (status === 'Completed' || status === 'Source') {
      return <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0" strokeWidth={2.2} />;
    }
    if (status === 'Running') {
      return <Loader2 className="h-3.5 w-3.5 text-[#0D9488] animate-spin shrink-0" strokeWidth={2.2} />;
    }
    if (status === 'Output') {
      return <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488] shrink-0" strokeWidth={2} />;
    }
    return <Clock className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" strokeWidth={2} />;
  };

  return (
    <div className="bio-card overflow-hidden">
      {/* Canvas Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E6ECF2] bg-white px-4 py-2.5">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
            Agent flow canvas
          </h2>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0D9488] animate-subtle-pulse" /> Running
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#CBD5E1]" /> Queued
            </span>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-0.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-md p-1.5 text-[#475569] hover:bg-white hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="px-2 text-[11px] font-medium text-[#0E1F2F] tabular-nums min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-md p-1.5 text-[#475569] hover:bg-white hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom"
            title="Reset zoom"
            className="rounded-md p-1.5 text-[#475569] hover:bg-white hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Dot-Grid n8n-Style Interactive Canvas */}
      <div
        className="relative overflow-x-auto overflow-y-hidden p-4 sm:p-5"
        style={{
          backgroundColor: '#F6F8FB',
          backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        <div
          className="relative mx-auto transition-transform duration-200 origin-top-left"
          style={{
            width: 980,
            height: 264,
            transform: `scale(${zoom})`,
          }}
        >
          {/* SVG Bezier Edge Layer */}
          <svg
            width={980}
            height={264}
            viewBox="0 0 980 264"
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            {edges.map((edge) => (
              <g key={edge.id}>
                <path
                  d={edge.d}
                  fill="none"
                  stroke={edge.completed ? '#99D5CF' : '#DCE4ED'}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
                {edge.activeFlow && (
                  <path
                    d={edge.d}
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    className="animate-flow-dash"
                  />
                )}
              </g>
            ))}
          </svg>

          {/* Node Cards */}
          {nodes.map((node, index) => {
            const Icon = node.icon;
            const isSelected = Boolean(node.agentId && node.agentId === selectedAgentId);
            const isClickable = Boolean(node.agentId);
            const hasInput = index > 0;
            const hasOutput = index < nodes.length - 1;

            return (
              <div
                key={node.id}
                style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
                onClick={() => node.agentId && onSelectAgent(node.agentId)}
                role={isClickable ? 'button' : undefined}
                tabIndex={isClickable ? 0 : undefined}
                onKeyDown={(e) => {
                  if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    node.agentId && onSelectAgent(node.agentId);
                  }
                }}
                className={cn(
                  'absolute flex items-center gap-2.5 rounded-xl border bg-white px-3 shadow-[0_2px_8px_rgba(14,31,47,0.06)] transition-all duration-150',
                  isClickable && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(14,31,47,0.1)]',
                  isSelected
                    ? 'border-[#0D9488] ring-2 ring-[#0D9488]/25'
                    : node.status === 'Running'
                      ? 'border-[#0D9488]/70'
                      : 'border-[#DCE4ED]',
                )}
              >
                {/* Left Input Port */}
                {hasInput && (
                  <span
                    className={cn(
                      'absolute -left-[6px] top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border-2 border-white shadow-xs',
                      node.status === 'Completed' || node.status === 'Output'
                        ? 'bg-[#0D9488]'
                        : node.status === 'Running'
                          ? 'bg-[#0D9488] animate-subtle-pulse'
                          : 'bg-[#94A3B8]',
                    )}
                    aria-hidden="true"
                  />
                )}

                {/* Node Icon Tile */}
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    node.accentBg,
                    node.accentText,
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </span>

                {/* Node Copy */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[12.5px] font-semibold text-[#0E1F2F] truncate">
                      {node.title}
                    </p>
                    {renderStatusIcon(node.status)}
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-[#64748B] truncate">
                    {node.subtitle}
                  </p>
                  {node.duration && (
                    <span className="mt-0.5 inline-block text-[10px] font-medium text-[#0F766E] tabular-nums">
                      {node.duration}
                    </span>
                  )}
                </div>

                {/* Right Output Port */}
                {hasOutput && (
                  <span
                    className={cn(
                      'absolute -right-[6px] top-1/2 -translate-y-1/2 h-3 w-3 rounded-full border-2 border-white shadow-xs',
                      node.status === 'Completed' || node.status === 'Source'
                        ? 'bg-[#0D9488]'
                        : node.status === 'Running'
                          ? 'bg-[#0D9488] animate-subtle-pulse'
                          : 'bg-[#94A3B8]',
                    )}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
