import React, { useState } from 'react';
import { Download, FileText, FolderPlus } from 'lucide-react';
import { apiDownload } from '../../lib/api';
import { generateAcademicPdfReport } from '../../lib/pdfReportGenerator';
import type {
  DatasetSummary,
  DetectionFindingRecord,
  ExperimentRecord,
  UserProfile,
} from '../../types/datashield';
import { formatDateTime, formatPercent } from '../../lib/utils';
import { Button, FieldInput, FieldSelect, Panel, SectionHeader } from '../ui/primitives';

interface ExperimentsReportViewProps {
  datasets: DatasetSummary[];
  experiments: ExperimentRecord[];
  activeExperiment: ExperimentRecord | null;
  findings: DetectionFindingRecord[];
  user: UserProfile | null;
  mode: 'experiments' | 'reports';
  onSelectExperiment: (experimentId: number) => void;
  onCreateExperiment: (params: {
    datasetId: number;
    name: string;
    description: string;
    randomSeed: number;
  }) => Promise<ExperimentRecord>;
}

export function ExperimentsReportView({
  datasets,
  experiments,
  activeExperiment,
  findings,
  user,
  mode,
  onSelectExperiment,
  onCreateExperiment,
}: ExperimentsReportViewProps) {
  const [datasetId, setDatasetId] = useState<number>(datasets[0]?.id ?? 0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [randomSeed, setRandomSeed] = useState(42);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDs = datasetId || datasets[0]?.id;
    if (!targetDs) return;
    setBusy(true);
    setMessage(null);
    try {
      const exp = await onCreateExperiment({
        datasetId: targetDs,
        name: name.trim() || 'Poisoning Defense Study',
        description: description.trim(),
        randomSeed,
      });
      setName('');
      setDescription('');
      setMessage(`Created experiment ${exp.experimentUid} (Seed ${exp.randomSeed}).`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to create experiment.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!activeExperiment) return;
    generateAcademicPdfReport({
      experiment: activeExperiment,
      findings,
      user,
    });
  };

  const handleExportJson = async () => {
    if (!activeExperiment) return;
    await apiDownload(
      `/api/experiments/${activeExperiment.id}/export-json`,
      `${activeExperiment.experimentUid}_bundle.json`
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={mode === 'reports' ? 'Academic Research Report Generator' : 'Experiment Management'}
        description={
          mode === 'reports'
            ? 'Compile formal downloadable PDF reports containing DATASHIELD AI methodology, attack configuration, 7-algorithm detection results, mitigation operations, and evaluation tables directly from saved PostgreSQL experiment data.'
            : 'Create reproducible experiments with unique IDs and deterministic random seeds, compare historical runs, inspect processing logs, and export experiment bundles.'
        }
        actions={
          activeExperiment && (
            <>
              <Button size="sm" variant="secondary" onClick={handleExportJson}>
                <Download className="w-3.5 h-3.5" />
                Export JSON Bundle
              </Button>
              <Button size="sm" onClick={handleDownloadPdf}>
                <FileText className="w-3.5 h-3.5" />
                Download PDF Report
              </Button>
            </>
          )
        }
      />

      {message && (
        <div className="rounded-md border border-teal-500/40 bg-teal-950/30 px-4 py-3 text-xs text-teal-200">
          {message}
        </div>
      )}

      {mode === 'experiments' && (
        <Panel className="p-6">
          <h3 className="font-display text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-cyan-400" />
            Create Reproducible Experiment
          </h3>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Dataset</label>
              <FieldSelect
                value={datasetId || datasets[0]?.id || ''}
                onChange={(e) => setDatasetId(Number(e.target.value))}
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.datasetUid} — {d.name}
                  </option>
                ))}
              </FieldSelect>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Experiment Name</label>
              <FieldInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Label Flip 15% Seed 108"
                required
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-slate-400 mb-1">Description</label>
              <FieldInput
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Hypothesis or research note"
              />
            </div>
            <div className="md:col-span-1">
              <label className="block text-xs text-slate-400 mb-1">Seed</label>
              <FieldInput
                type="number"
                value={randomSeed}
                onChange={(e) => setRandomSeed(Number(e.target.value) || 42)}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" className="w-full" disabled={busy || datasets.length === 0}>
                Create
              </Button>
            </div>
          </form>
        </Panel>
      )}

      {/* Experiment History & Comparison Matrix */}
      <Panel className="p-6 space-y-4">
        <h3 className="font-display text-sm font-semibold text-white">
          Saved Experiment History ({experiments.length})
        </h3>
        {experiments.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No experiments saved yet. Create one above or run an attack simulation.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">ID</th>
                  <th className="py-2.5 pr-3 font-medium">Title & Dataset</th>
                  <th className="py-2.5 pr-3 font-medium">Seed</th>
                  <th className="py-2.5 pr-3 font-medium">Attack</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Det. Recall</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Clean Acc</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Poisoned Acc</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Mitigated Acc</th>
                  <th className="py-2.5 font-medium text-right">Select</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {experiments.map((exp) => {
                  const isActive = activeExperiment?.id === exp.id;
                  return (
                    <tr
                      key={exp.id}
                      className={isActive ? 'bg-[#101e36]' : 'hover:bg-slate-800/25'}
                    >
                      <td className="py-3 pr-3 text-cyan-400 whitespace-nowrap">
                        {exp.experimentUid}
                      </td>
                      <td className="py-3 pr-3 font-sans">
                        <div className="text-slate-100 font-medium">{exp.name}</div>
                        <div className="text-slate-500 text-[11px]">
                          {exp.datasetName} · {exp.status}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-slate-300">{exp.randomSeed}</td>
                      <td className="py-3 pr-3 text-amber-400 whitespace-nowrap">
                        {exp.attackConfig?.attackType.replace(/_/g, ' ') ?? '—'}
                      </td>
                      <td className="py-3 pr-3 text-right text-slate-200">
                        {formatPercent(exp.detectionSummary?.recall)}
                      </td>
                      <td className="py-3 pr-3 text-right text-sky-400">
                        {formatPercent(exp.evaluationResults?.clean?.accuracy)}
                      </td>
                      <td className="py-3 pr-3 text-right text-red-400">
                        {formatPercent(exp.evaluationResults?.poisoned?.accuracy)}
                      </td>
                      <td className="py-3 pr-3 text-right text-teal-400">
                        {formatPercent(exp.evaluationResults?.mitigated?.accuracy)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectExperiment(exp.id)}
                          className={`font-sans text-xs font-medium cursor-pointer ${
                            isActive ? 'text-teal-400' : 'text-cyan-400 hover:text-cyan-300'
                          }`}
                        >
                          {isActive ? 'Active' : 'Load'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Active Experiment Report Preview & Processing Logs */}
      {activeExperiment && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Panel className="lg:col-span-6 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <h3 className="font-display text-sm font-semibold text-white">
                PDF Report Contents Preview
              </h3>
              <span className="font-mono text-xs text-cyan-400">
                {activeExperiment.experimentUid}
              </span>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li>1. DATASHIELD AI branded academic cover header, experiment ID, and researcher metadata</li>
              <li>2. Dataset provenance ({activeExperiment.isDemonstration ? 'Demonstration Corpus' : 'User Upload'}) and deterministic seed ({activeExperiment.randomSeed})</li>
              <li>3. Controlled poisoning parameters & modified sample counts ({activeExperiment.attackConfig?.injectedCount ?? 0} records)</li>
              <li>4. 7-Algorithm detection comparison table ({activeExperiment.detectionSummary?.totalFindings ?? 0} total findings)</li>
              <li>5. Reversible mitigation snapshot summary ({activeExperiment.mitigationSummary?.quarantinedCount ?? 0} quarantined)</li>
              <li>6. Leakage-free Clean / Poisoned / Mitigated evaluation table, limitations, and research conclusion</li>
            </ul>
            <Button onClick={handleDownloadPdf} className="w-full">
              <FileText className="w-4 h-4" />
              Generate & Download Academic PDF
            </Button>
          </Panel>

          <Panel className="lg:col-span-6 p-6 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white pb-3 border-b border-slate-800/80">
              Reproducibility & Processing Logs
            </h3>
            <div className="space-y-2.5 max-h-60 overflow-y-auto text-xs">
              {(activeExperiment.logs ?? []).map((entry, idx) => (
                <div key={idx} className="rounded bg-[#060c18] border border-slate-800/70 p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span className="text-cyan-400">{entry.stage}</span>
                    <span>{formatDateTime(entry.timestamp)}</span>
                  </div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{entry.message}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
