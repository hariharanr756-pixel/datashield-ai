import React, { useState } from 'react';
import { BookOpen, Save, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, FieldInput, Panel, SectionHeader } from '../ui/primitives';

export function SettingsDocsView() {
  const { user, updateProfile } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [organization, setOrganization] = useState(user?.organization ?? '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await updateProfile({ displayName, organization });
      setNotice('Workspace profile updated in PostgreSQL.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Technical Documentation"
        description="Manage your researcher profile, review API endpoints, and consult setup guidelines for external Python FastAPI / PyTorch deployments."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-display font-semibold text-white pb-3 border-b border-slate-800/80">
            <UserCheck className="w-4 h-4 text-cyan-400" />
            Researcher Workspace Profile
          </div>

          {notice && (
            <div className="rounded border border-teal-500/40 bg-teal-950/30 px-3 py-2 text-xs text-teal-200">
              {notice}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Account Email</label>
              <FieldInput value={user?.email ?? ''} disabled className="opacity-65" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Display Name</label>
              <FieldInput
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Organization / Institution</label>
              <FieldInput
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                required
              />
            </div>
            <div className="text-xs text-slate-500">
              Authentication Provider: <span className="font-mono text-slate-300">{user?.authProvider}</span> · Role:{' '}
              <span className="font-mono text-slate-300">{user?.role}</span>
            </div>
            <Button type="submit" disabled={saving}>
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
        </Panel>

        <Panel className="lg:col-span-7 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-display font-semibold text-white pb-3 border-b border-slate-800/80">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            REST API Reference & Deployment Architecture
          </div>

          <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
            <p>
              All machine learning processing, dataset parsing, controlled poisoning simulations, seven-algorithm detection pipelines, reversible mitigation, and stratified evaluation execute on the backend server and persist to PostgreSQL via Drizzle ORM.
            </p>
            <div className="overflow-x-auto border border-slate-800/80 rounded-md">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-[#060c18] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3">Endpoint</th>
                    <th className="py-2 px-3 font-sans">Function</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  <tr><td className="py-2 px-3 text-teal-400">GET</td><td className="py-2 px-3">/api/health</td><td className="py-2 px-3 font-sans text-slate-400">Service health verification</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/datasets/upload</td><td className="py-2 px-3 font-sans text-slate-400">Safe CSV/JSON ingestion & Version 1 creation</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/datasets/:id/normalize</td><td className="py-2 px-3 font-sans text-slate-400">Non-destructive text normalization version</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/experiments/:id/poison</td><td className="py-2 px-3 font-sans text-slate-400">Controlled seeded poisoning simulation (5 modes)</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/experiments/:id/detect</td><td className="py-2 px-3 font-sans text-slate-400">Unified 7-algorithm detection & XAI evidence</td></tr>
                  <tr><td className="py-2 px-3 text-amber-400">PATCH</td><td className="py-2 px-3">/api/findings/:id/review</td><td className="py-2 px-3 font-sans text-slate-400">Manual analyst triage & false-positive review</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/experiments/:id/mitigate</td><td className="py-2 px-3 font-sans text-slate-400">Reversible quarantine, filtering & deduplication</td></tr>
                  <tr><td className="py-2 px-3 text-cyan-400">POST</td><td className="py-2 px-3">/api/experiments/:id/evaluate</td><td className="py-2 px-3 font-sans text-slate-400">Leakage-free Clean/Poisoned/Mitigated evaluation</td></tr>
                </tbody>
              </table>
            </div>
            <p className="text-slate-400">
              For standalone GPU transformer fine-tuning with PyTorch and Hugging Face Transformers, deploy the included <code className="text-cyan-300">backend/main.py</code> FastAPI microservice documented in <code className="text-cyan-300">DEPLOYMENT.md</code>.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
