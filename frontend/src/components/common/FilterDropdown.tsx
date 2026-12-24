import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FilterOption {
  label: string;
  value: string;
}

interface FilterDropdownProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  className?: string;
}

export function FilterDropdown({
  label,
  value,
  onChange,
  options,
  className,
}: FilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative inline-flex items-center', className)}>
      {label && (
        <span className="mr-2 text-[12px] font-medium text-[#64748B] hidden sm:inline whitespace-nowrap">
          {label}
        </span>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label ?? 'Filter options'}
        className={cn(
          'inline-flex h-9 items-center justify-between gap-2.5 rounded-lg border bg-white px-3 text-[12px] font-medium text-[#0E1F2F] transition-all cursor-pointer min-w-[118px] shadow-[0_1px_2px_rgba(14,31,47,0.03)]',
          open
            ? 'border-[#0D9488] ring-2 ring-[#0D9488]/15'
            : 'border-[#E6ECF2] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]',
        )}
      >
        <span className="truncate">{selected?.label}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-150',
            open && 'rotate-180 text-[#0D9488]',
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-[calc(100%+6px)] z-40 min-w-[170px] max-w-[260px] max-h-64 overflow-y-auto rounded-xl border border-[#E6ECF2] bg-white p-1.5 shadow-[0_12px_32px_rgba(14,31,47,0.12)] animate-scale-in"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors cursor-pointer',
                  active
                    ? 'bg-[#EDF6F7] font-semibold text-[#0F766E]'
                    : 'font-medium text-[#334155] hover:bg-[#F4F7FA] hover:text-[#0E1F2F]',
                )}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" strokeWidth={2.25} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
