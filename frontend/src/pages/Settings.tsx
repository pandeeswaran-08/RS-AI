import { useState } from 'react';
import { Bell, HardDrive, Info, Palette, Shield, Save } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useWorkspace } from '@/context/WorkspaceContext';

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-[#0E1F2F]">{label}</p>
        <p className="text-[11.5px] text-[#64748B] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
          checked ? 'bg-[#0D9488]' : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export default function Settings() {
  const { profile, showToast, updateProfile } = useWorkspace();

  const [compactTables, setCompactTables] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [analysisAlerts, setAnalysisAlerts] = useState(true);
  const [evidenceAlerts, setEvidenceAlerts] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(false);
  const [displayName, setDisplayName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email);

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Account, display, notifications, and storage preferences."
        actions={
          <Button
            size="sm"
            onClick={() => {
              void updateProfile({ fullName: displayName.trim() || profile.fullName }).catch((err) =>
                showToast(err instanceof Error ? err.message : 'Unable to save settings.'),
              );
            }}
          >
            <Save className="h-3.5 w-3.5" />
            Save Changes
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Main Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Account */}
          <Card className="p-4 space-y-3.5">
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF2] pb-2.5">
              <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#F1F5F9] ring-1 ring-[#E2E8F0]/80 text-[#0E1F2F]">
                <Shield className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#0E1F2F]">Account details</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11.5px] font-medium text-[#334155] mb-1">
                  Full name
                </label>
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#334155] mb-1">
                  Email address
                </label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
          </Card>

          {/* Appearance */}
          <Card className="p-4">
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF2] pb-2.5 mb-1">
              <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#EDF6F7] ring-1 ring-[#C7E3E6] text-[#0D9488]">
                <Palette className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#0E1F2F]">Appearance</h2>
            </div>
            <div className="divide-y divide-[#EEF2F6]">
              <ToggleRow
                label="Compact data tables"
                description="Reduce cell padding across project and dataset tables."
                checked={compactTables}
                onChange={setCompactTables}
              />
              <ToggleRow
                label="Reduce motion"
                description="Minimize entrance and hover transitions."
                checked={reducedMotion}
                onChange={setReducedMotion}
              />
            </div>
          </Card>

          {/* Notifications */}
          <Card className="p-4">
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF2] pb-2.5 mb-1">
              <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#EBF2F8] ring-1 ring-[#D4E3F0] text-[#264D73]">
                <Bell className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#0E1F2F]">Notifications</h2>
            </div>
            <div className="divide-y divide-[#EEF2F6]">
              <ToggleRow
                label="Spatial analysis updates"
                description="Alerts when clustering or neighborhood summaries refresh."
                checked={analysisAlerts}
                onChange={setAnalysisAlerts}
              />
              <ToggleRow
                label="Literature & evidence alerts"
                description="Notify when sample evidence bundles attach to reports."
                checked={evidenceAlerts}
                onChange={setEvidenceAlerts}
              />
              <ToggleRow
                label="Weekly research digest"
                description="Periodic summary of cohorts and report drafts."
                checked={weeklyDigest}
                onChange={setWeeklyDigest}
              />
            </div>
          </Card>
        </div>

        {/* Right Sticky Summary Column */}
        <div className="lg:col-span-4 lg:sticky lg:top-[72px] space-y-4">
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF2] pb-2.5">
              <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#EDF6F7] ring-1 ring-[#C7E3E6] text-[#0D9488]">
                <HardDrive className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#0E1F2F]">Storage</h2>
            </div>
            <div className="space-y-2 text-[12px]">
              <div className="flex items-baseline justify-between">
                <span className="text-[#64748B]">Used allocation</span>
                <span className="text-[15px] font-bold text-[#0E1F2F] tabular-nums">
                  5.5 <span className="text-[11px] font-medium text-[#64748B]">/ 25 GB</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EEF2F6] overflow-hidden">
                <div className="h-full w-[22%] rounded-full bg-[#0D9488]" />
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Selected files remain on your device during preview mode.
              </p>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF2] pb-2.5">
              <span className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-[#F1F5F9] ring-1 ring-[#E2E8F0]/80 text-[#0E1F2F]">
                <Info className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#0E1F2F]">Application</h2>
            </div>
            <dl className="divide-y divide-[#EEF2F6] text-[12px]">
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B]">Platform</dt>
                <dd className="font-semibold text-[#0E1F2F]">SpatialBioAI</dd>
              </div>
              <div className="flex justify-between py-2 items-center">
                <dt className="text-[#64748B]">Workspace mode</dt>
                <dd>
                  <Badge variant="teal" className="rounded-full">
                    Preview
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B]">Release</dt>
                <dd className="text-[#475569] tabular-nums">v1.0-preview</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
