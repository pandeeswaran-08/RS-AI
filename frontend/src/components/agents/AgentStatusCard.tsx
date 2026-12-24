import {
  ScanSearch,
  PieChart,
  Network,
  GitBranch,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { cn } from '@/lib/utils';
import type { AIAgent } from '@/types';

const iconMap = {
  1: ScanSearch,
  2: PieChart,
  3: Network,
  4: GitBranch,
  5: BookOpen,
  6: ShieldCheck,
};

interface AgentStatusCardProps {
  agent: AIAgent;
  selected?: boolean;
  onSelect?: (agent: AIAgent) => void;
}

export function AgentStatusCard({ agent, selected = false, onSelect }: AgentStatusCardProps) {
  const Icon = iconMap[agent.order as keyof typeof iconMap] ?? ShieldCheck;

  return (
    <Card
      interactive
      onClick={() => onSelect?.(agent)}
      className={cn(
        'px-3.5 py-3 flex flex-col gap-2 cursor-pointer h-full',
        selected && 'border-[#0D9488] ring-1 ring-[#0D9488]/25 bg-[#EDF6F7]/30',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 transition-all duration-150',
              selected
                ? 'bg-[#0E1F2F] ring-[#0E1F2F] text-[#2DD4BF]'
                : 'bg-[#F4F7FA] ring-[#E2E8F0]/80 text-[#0E1F2F]',
            )}
          >
            <Icon className="h-[15px] w-[15px]" strokeWidth={1.65} />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-[#0E1F2F] truncate">
              {agent.shortName}
            </p>
            <p className="text-[10.5px] text-[#64748B] tabular-nums">
              0{agent.order} · {agent.durationSec > 0 ? `${agent.durationSec.toFixed(1)}s` : 'Wait'}
            </p>
          </div>
        </div>
        <StatusBadge status={agent.status} />
      </div>

      <p className="text-[11.5px] text-[#475569] truncate">{agent.outputSummary}</p>
    </Card>
  );
}
