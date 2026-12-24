import { memo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Publication } from '@/types';

interface PublicationCardProps {
  publication: Publication;
  onInspectEvidence?: (pub: Publication) => void;
}

export const PublicationCard = memo(function PublicationCard({
  publication,
  onInspectEvidence,
}: PublicationCardProps) {
  const [expanded, setExpanded] = useState(false);
  const hasLongAbstract = publication.abstract.length > 260;

  return (
    <Card interactive className="p-4 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="navy" className="rounded-md text-[10.5px] tabular-nums">
              {publication.year}
            </Badge>
            <span className="text-[11.5px] font-medium text-[#33638F] truncate max-w-[260px]">
              {publication.journal}
            </span>
            {publication.evidenceTags.slice(0, 2).map((tag) => (
              <Badge
                key={tag}
                variant="mono"
                className="rounded-md bg-[#F6F8FB] border-[#E6ECF2] text-[10px]"
              >
                {tag}
              </Badge>
            ))}
          </div>

          <h3 className="font-display text-[14.5px] font-semibold tracking-[-0.015em] text-[#0E1F2F] leading-snug">
            {publication.title}
          </h3>
          <p className="text-[11.5px] text-[#64748B] truncate">{publication.authors.join(', ')}</p>
        </div>

        <div className="flex flex-col items-end shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#BFE0E4] bg-[#EDF6F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] tabular-nums">
            <Sparkles className="h-3 w-3" />
            {publication.relevanceScore}%
          </span>
          <span className="mt-1 text-[10px] text-[#94A3B8]">Match</span>
        </div>
      </div>

      <div className="space-y-1">
        <p
          className={`text-[12.5px] leading-relaxed text-[#475569] ${
            !expanded && hasLongAbstract ? 'line-clamp-2' : ''
          }`}
        >
          {publication.abstract}
        </p>
        {hasLongAbstract && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:underline cursor-pointer"
          >
            {expanded ? (
              <>
                Show less <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Read full abstract <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EEF2F6]">
        <span className="text-[11px] font-mono text-[#64748B] truncate">
          {publication.doiLabel}
        </span>

        <div className="flex items-center gap-3 text-[12px]">
          {publication.sourceUrl && publication.sourceUrl !== '#' && (
            <a
              href={publication.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#0E1F2F]"
            >
              Source
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {onInspectEvidence && (
            <button
              type="button"
              onClick={() => onInspectEvidence(publication)}
              className="inline-flex items-center gap-1 font-display font-semibold text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Inspect Evidence
            </button>
          )}
        </div>
      </div>
    </Card>
  );
});
