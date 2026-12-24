import { useState } from 'react';
import {
  Mail,
  MapPin,
  Building2,
  Calendar,
  Edit3,
  Check,
  FlaskConical,
  Database,
  FileText,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useWorkspace } from '@/context/WorkspaceContext';
import { formatDate } from '@/lib/utils';

export default function Profile() {
  const { profile, updateProfile, projects, datasets, reports } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [role, setRole] = useState(profile.role);
  const [bio, setBio] = useState(profile.bio);

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim() || profile.fullName,
        role: role.trim() || profile.role,
        bio: bio.trim() || profile.bio,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        eyebrow="Account"
        title="User profile"
        description="Researcher details and focus areas."
        actions={
          editing ? (
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button variant="accent" size="sm" disabled={saving} onClick={handleSave}>
                <Check className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save profile'}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Edit3 className="h-3.5 w-3.5" />
              Edit details
            </Button>
          )
        }
      />

      {/* Profile Hero Card */}
      <Card className="overflow-hidden">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#0E1F2F] via-[#0D9488] to-[#38BDF8]" />
        <div className="p-5 flex flex-col sm:flex-row sm:items-start gap-5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#0E1F2F] text-[18px] font-bold text-white shadow-sm">
            {profile.initials}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            {editing ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                />
                <Input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Role or title"
                />
              </div>
            ) : (
              <div>
                <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#0E1F2F]">
                  {profile.fullName}
                </h2>
                <p className="text-[13px] font-medium text-[#0D9488]">{profile.role}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-0.5 text-[12px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#33638F]" />
                {profile.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#0D9488]" />
                {profile.institution}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#94A3B8]" />
                {profile.location}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                Joined {formatDate(profile.joinedDate)}
              </span>
            </div>

            <div className="pt-3 border-t border-[#EEF2F6]">
              {editing ? (
                <Textarea value={bio} onChange={(e) => setBio(e.target.value)} />
              ) : (
                <p className="text-[12.5px] leading-relaxed text-[#475569] max-w-3xl">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Equal-Height Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Research Interests & Affiliation */}
        <Card className="lg:col-span-7 p-4 flex flex-col gap-4">
          <div>
            <h3 className="text-[14.5px] font-semibold text-[#0E1F2F] mb-2.5">
              Research interests
            </h3>
            <div className="flex flex-wrap gap-2">
              {profile.researchInterests.map((interest) => (
                <Badge
                  key={interest}
                  variant="blue"
                  className="rounded-full px-3 py-1 text-[11.5px]"
                >
                  {interest}
                </Badge>
              ))}
            </div>
          </div>

          <dl className="mt-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#EEF2F6] text-[12px]">
            <div className="rounded-lg bg-[#F6F8FB] border border-[#E6ECF2] px-3 py-2.5">
              <dt className="text-[10.5px] text-[#64748B]">Department</dt>
              <dd className="mt-0.5 font-semibold text-[#0E1F2F]">{profile.department}</dd>
            </div>
            <div className="rounded-lg bg-[#F6F8FB] border border-[#E6ECF2] px-3 py-2.5">
              <dt className="text-[10.5px] text-[#64748B]">Researcher ID</dt>
              <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">{profile.orcid}</dd>
            </div>
          </dl>
        </Card>

        {/* Workspace Summary KPIs */}
        <Card className="lg:col-span-5 p-4 flex flex-col justify-between gap-3">
          <h3 className="text-[14.5px] font-semibold text-[#0E1F2F]">
            Workspace activity
          </h3>
          <div className="grid grid-cols-3 gap-2.5 flex-1">
            {[
              { label: 'Projects', value: projects.length, Icon: FlaskConical, cls: 'bg-[#EDF6F7] text-[#0D9488]' },
              { label: 'Datasets', value: datasets.length, Icon: Database, cls: 'bg-[#EBF2F8] text-[#264D73]' },
              { label: 'Reports', value: reports.length, Icon: FileText, cls: 'bg-[#F1F5F9] text-[#0E1F2F]' },
            ].map(({ label, value, Icon, cls }) => (
              <div
                key={label}
                className="flex flex-col items-center justify-center rounded-xl border border-[#E6ECF2] bg-[#F6F8FB] px-3 py-4 text-center"
              >
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${cls}`}>
                  <Icon className="h-4 w-4" strokeWidth={1.7} />
                </span>
                <p className="mt-2 text-[22px] font-bold text-[#0E1F2F] tabular-nums leading-none">
                  {value}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#64748B]">{label}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
