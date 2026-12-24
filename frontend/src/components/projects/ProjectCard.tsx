import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Database, FlaskConical } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate } from '@/lib/utils';
import type { ResearchProject } from '@/types';

interface ProjectCardProps {
  project: ResearchProject;
}

export function ProjectCard({ project }: ProjectCardProps) {
  return (
    <Card interactive className="flex flex-col h-full p-5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <Link
            to={`/projects/${project.id}`}
            className="font-display text-[15.5px] font-semibold tracking-[-0.015em] text-[#0E1F2F] hover:text-[#0D9488] transition-colors line-clamp-1"
          >
            {project.name}
          </Link>
          <p className="mt-0.5 text-[12px] text-[#64748B] truncate">
            {project.tissueType} · <span className="italic">{project.organism}</span>
          </p>
        </div>
        <StatusBadge status={project.status} />
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-[#475569] line-clamp-2 flex-1">
        {project.description}
      </p>

      <div className="mt-3.5 flex flex-wrap gap-1.5">
        {project.tags.slice(0, 3).map((tag) => (
          <Badge key={tag} variant="mono" className="rounded-md bg-[#F6F8FB] border-[#E6ECF2]">
            {tag}
          </Badge>
        ))}
      </div>

      <div className="mt-4 pt-3.5 border-t border-[#EEF2F6] flex items-center justify-between gap-2 text-[11.5px] text-[#64748B]">
        <div className="flex items-center gap-3.5 tabular-nums">
          <span className="inline-flex items-center gap-1" title="Datasets">
            <Database className="h-3.5 w-3.5 text-[#33638F]" />
            {project.datasetCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Analyses">
            <FlaskConical className="h-3.5 w-3.5 text-[#0D9488]" />
            {project.analysisCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Created">
            <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
            {formatDate(project.createdAt)}
          </span>
        </div>

        <Link
          to={`/projects/${project.id}`}
          className="inline-flex items-center gap-1 font-display text-[12px] font-semibold text-[#0E1F2F] hover:text-[#0D9488] transition-colors whitespace-nowrap"
        >
          View
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Card>
  );
}
