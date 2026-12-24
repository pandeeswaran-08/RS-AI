import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-xl',
}: DialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className="fixed inset-0 bg-[#0E1F2F]/40 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 w-full rounded-xl border border-[#E6ECF2] bg-white shadow-[0_18px_48px_rgba(14,31,47,0.2)] animate-scale-in overflow-hidden max-h-[calc(100vh-2rem)] flex flex-col',
          maxWidthClass,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E6ECF2] px-5 py-3.5 bg-[#F8FAFC]">
          <div className="min-w-0">
            <h2 id="dialog-title" className="text-[15px] font-semibold text-[#0E1F2F] leading-snug">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-[12px] text-[#64748B] leading-snug">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-md p-1.5 text-[#64748B] hover:bg-[#E6ECF2]/70 hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
