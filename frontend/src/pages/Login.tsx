import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, FlaskConical, Lock, Mail, User, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError } from '@/services/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export default function Login() {
  const navigate = useNavigate();
  const { login, register, enterPreviewMode } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        if (password.length < 8) {
          setError('Password must be at least 8 characters.');
          setSubmitting(false);
          return;
        }
        await register(fullName.trim(), email.trim(), password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewEntry = () => {
    enterPreviewMode();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[44%] bg-gradient-to-b from-[#0E1F2F] via-[#0E1F2F] to-[#0A1825] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-white ring-1 ring-white/15">
            <FlaskConical className="h-[19px] w-[19px]" strokeWidth={1.85} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[16px] font-bold tracking-[-0.02em]">SpatialBioAI</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7E95AB]">
              Tissue Intelligence
            </p>
          </div>
        </div>

        <div className="my-10 lg:my-0 space-y-4 max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-[#2DD4BF] ring-1 ring-white/10">
            <Sparkles className="h-3.5 w-3.5" />
            Spatial Microenvironment Workspace
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-bold tracking-[-0.025em] leading-tight">
            Spatially-aware research & tissue neighborhood intelligence.
          </h1>
          <p className="text-[13.5px] leading-relaxed text-[#94A3B8]">
            Organize research cohorts, validate spatial datasets locally, and explore cellular
            microenvironment visualizations inside a unified workspace.
          </p>
        </div>

        <p className="text-[11.5px] text-[#64748B]">
          SpatialBioAI Research Platform · Secure Workspace Access
        </p>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <Card className="w-full max-w-md p-6 sm:p-7 space-y-5 animate-page-in">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 rounded-lg bg-[#F4F7FA] p-1 border border-[#E6ECF2]">
            {(['login', 'register'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError(null);
                }}
                className={cn(
                  'rounded-md py-1.5 text-[12.5px] font-semibold transition-all cursor-pointer',
                  mode === tab
                    ? 'bg-white text-[#0E1F2F] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0E1F2F]',
                )}
              >
                {tab === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <div>
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#0E1F2F]">
              {mode === 'login' ? 'Welcome back' : 'Create researcher account'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#64748B]">
              {mode === 'login'
                ? 'Sign in to access your saved cohorts and datasets.'
                : 'Register a workspace account to persist your research.'}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-[12px] text-[#B91C1C]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-[11.5px] font-medium text-[#334155] mb-1">
                  Full name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Elena Rostova"
                    className="pl-8.5"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11.5px] font-medium text-[#334155] mb-1">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="researcher@spatialbio.org"
                  className="pl-8.5"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#334155] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="pl-8.5 pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0E1F2F] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full h-10 mt-1">
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#E6ECF2]" />
            </div>
            <div className="relative flex justify-center text-[11px]">
              <span className="bg-white px-2.5 text-[#94A3B8]">or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={handlePreviewEntry}
          >
            Explore Sample Preview Workspace
          </Button>
        </Card>
      </div>
    </div>
  );
}
