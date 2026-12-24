import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium tracking-wide transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-[#F2F4F6] text-[#334155] border border-[#E6ECF2]',
        navy: 'bg-[#0E1F2F]/8 text-[#0E1F2F] border border-[#0E1F2F]/15',
        teal: 'bg-[#0D9488]/10 text-[#0F766E] border border-[#0D9488]/20',
        blue: 'bg-[#3B6998]/10 text-[#264D73] border border-[#3B6998]/20',
        success: 'bg-[#10B981]/10 text-[#047857] border border-[#10B981]/20',
        warning: 'bg-[#F59E0B]/12 text-[#B45309] border border-[#F59E0B]/25',
        error: 'bg-[#EF4444]/10 text-[#B91C1C] border border-[#EF4444]/20',
        mono: 'bg-[#F6F8FB] text-[#334155] border border-[#E6ECF2] text-[11px] font-medium tabular-nums',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
