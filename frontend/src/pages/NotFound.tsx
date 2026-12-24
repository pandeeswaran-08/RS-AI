import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 animate-page-in">
      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E6ECF2] bg-white text-[#0D9488] shadow-xs">
        <Compass className="h-7 w-7" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-[#3B6998]">
        Error 404
      </p>
      <h1 className="mt-1.5 font-display text-[23px] sm:text-[25px] font-bold tracking-[-0.025em] text-[#0E1F2F]">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[#64748B]">
        The workspace route you requested does not exist or may have been moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>
          <ArrowLeft className="h-4 w-4" />
          Return to Dashboard
        </Button>
      </Link>
    </div>
  );
}
