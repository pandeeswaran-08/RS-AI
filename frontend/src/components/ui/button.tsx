import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[12.5px] font-semibold font-display tracking-[-0.005em] transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99] cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#0B1F33] text-white hover:bg-[#142D47] shadow-xs',
        accent: 'bg-[#0D9488] text-white hover:bg-[#0F766E] shadow-xs',
        secondary:
          'bg-white text-[#0B1F33] border border-[#CBD5E1] hover:bg-[#F4F7FA] hover:border-[#94A3B8] shadow-[0_1px_1px_rgba(11,31,51,0.03)]',
        ghost: 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0B1F33]',
        destructive: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
        outlineAccent:
          'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] hover:bg-[#CCFBF1]/70',
      },
      size: {
        default: 'h-9 px-3.5 py-2',
        sm: 'h-8.5 rounded-md px-3 text-[12px]',
        lg: 'h-10 rounded-md px-4.5',
        icon: 'h-9 w-9',
        iconSm: 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  ),
);
Button.displayName = 'Button';
