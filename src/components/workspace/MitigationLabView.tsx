import React, { useMemo, useState } from 'react';
import { CheckSquare, Download, ShieldCheck, Sliders, Square } from 'lucide-react';
import { apiDownload, apiRequest } from '../../lib/api';
import type { ExperimentRecord, SampleRecord } from '../../types/datashield';
import { formatScore } from '../../lib/utils';
import { Button, FieldSelect, Panel, SectionHeader } from '../ui/primitives';

interface MitigationLabViewProps {
  activeExperiment: ExperimentRecord | null;
  activeSamples: SampleRecord[];
  onExperimentUpdated: (experimentId: number) => Promise<void>;
}

type MitigationStrategy =
  | 'quarantine_flagged'
  | 'threshold_filter'
  | 'deduplicate_only'
  | 'manual_selection';

export function MitigationLabView({
  activeExperiment,
  activeSamples,
  onExperimentUpdated,
}: MitigationLabViewProps) {
  const [strategy, setStrategy] = useState<MitigationStrategy>('quarantine_flagged');
  const [scoreThreshold, setScoreThreshold] = useState<number>(0.45);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showOnlyFlagged, setShowOnlyFlagged] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const visibleSamples = useMemo(() => {
    const list = showOnlyFlagged
      ? activeSamples.filter(
          (s) => s.status === 'suspicious' || s.status === 'quarantined' || (s.anomalyScore ?? 0) >= 0.4
        )
      : activeSamples;
    return [...list].sort((a, b) => (b.anomalyScore ?? 0) - (a.anomalyScore ?? 0));
  }, [activeSamples, showOnlyFlagged]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleSamples.map((s) => s.id)));
  };

  const handleApplyMitigation = async () => {
    if (!activeExperiment) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        summary: { quarantinedCount: number; remainingCount: number };
      }>(`/api/experiments/${activeExperiment.id}/mitigate`, {
        method: 'POST',
        body: {
          strategy,
          scoreThreshold,
          selectedSampleIds: Array.from(selectedIds),
        },
      });
      await onExperimentUpdated(activeExperiment.id);
      setFeedback({
        type: 'success',
        text: `Mitigation completed: quarantined ${res.summary.quarantinedCount} samples and retained ${res.summary.remainingCount} clean samples in a new reversible dataset version.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Mitigation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportClean = async (format: 'csv' | 'json') => {
    if (!activeExperiment) return;
    const verId = activeExperiment.mitigatedVersionId ?? activeExperiment.originalVersionId;
    if (!verId) return;
    try {
      await apiDownload(
        `/api/datasets/${activeExperiment.datasetId}/export?format=${format}&versionId=${verId}&cleanOnly=true`,
        `DATASHIELD_${activeExperiment.experimentUid}_cleaned.${format}`
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Export failed.',
      });
    }
  };

  const mit = activeExperiment?.mitigationSummary ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Mitigation Laboratory"
        description="Quarantine suspicious records individually or in bulk, apply automated threshold filtering or deduplication, and export a verified cleaned dataset version without overwriting original data."
        actions={
          activeExperiment?.mitigatedVersionId && (
            <>
              <Button size="sm" variant="outline" onClick={() => handleExportClean('csv')}>
                <Download className="w-3.5 h-3.5" />
                Export Clean CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleExportClean('json')}>
                <Download className="w-3.5 h-3.5" />
                Export Clean JSON
              </Button>
            </>
          )
        }
      />

      {!activeExperiment ? (
        <Panel className="p-10 text-center text-sm text-slate-400">
          Select an experiment with detection findings to configure and apply reversible mitigation.
        </Panel>
      ) : (
        <>
          {feedback && (
            <div
              className={`rounded-md border px-4 py-3 text-xs ${
                feedback.type === 'success'
                  ? 'border-teal-500/40 bg-teal-950/30 text-teal-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Mitigation Policy Controls */}
            <Panel className="lg:col-span-5 p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white pb-3 border-b border-slate-800/80">
                <Sliders className="w-4 h-4 text-cyan-400" />
                Mitigation Strategy
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Action Policy
                </label>
                <FieldSelect
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as MitigationStrategy)}
                >
                  <option value="quarantine_flagged">Quarantine Flagged Anomalies (Above Threshold)</option>
                  <option value="threshold_filter">Automated Anomaly Score Filter</option>
                  <option value="deduplicate_only">Exact Duplicate Removal Only</option>
                  <option value="manual_selection">Manual Bulk Quarantine ({selectedIds.size} selected)</option>
                </FieldSelect>
              </div>

              {(strategy === 'quarantine_flagged' || strategy === 'threshold_filter') && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-300">Quarantine Score Cutoff</span>
                    <span className="font-mono text-cyan-400 tabular-nums">
                      {scoreThreshold.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={0.95}
                    step={0.05}
                    value={scoreThreshold}
                    onChange={(e) => setScoreThreshold(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Lower thresholds remove more simulated poison at the risk of higher benign data exclusion.
                  </p>
                </div>
              )}

              <Button
                className="w-full"
                onClick={handleApplyMitigation}
                disabled={busy || (strategy === 'manual_selection' && selectedIds.size === 0)}
              >
                <ShieldCheck className="w-4 h-4" />
                {busy ? 'Generating Cleaned Version...' : 'Apply Reversible Mitigation'}
              </Button>

              {mit && (
                <div className="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-200">
                    Original vs. Cleaned Comparison
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/70">
                      <div className="text-slate-500 font-sans">Before Mitigation</div>
                      <div className="text-sm text-white mt-0.5">{mit.originalCount} rows</div>
                    </div>
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/70">
                      <div className="text-slate-500 font-sans">Clean Retained</div>
                      <div className="text-sm text-teal-400 mt-0.5">{mit.remainingCount} rows</div>
                    </div>
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/70">
                      <div className="text-slate-500 font-sans">Quarantined</div>
                      <div className="text-sm text-violet-400 mt-0.5">{mit.quarantinedCount} rows</div>
                    </div>
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/70">
                      <div className="text-slate-500 font-sans">Simulated Removed</div>
                      <div className="text-sm text-cyan-400 mt-0.5">{mit.simulatedPoisonRemoved} rows</div>
                    </div>
                  </div>
                </div>
              )}
            </Panel>

            {/* Interactive Sample Quarantine Table */}
            <Panel className="lg:col-span-7 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Sample Quarantine Queue ({visibleSamples.length} visible)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Select records for manual bulk quarantine or inspect currently isolated samples.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOnlyFlagged((v) => !v)}
                    className="px-2.5 py-1 text-xs rounded border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  >
                    {showOnlyFlagged ? 'Show All Samples' : 'Suspicious / Quarantined Only'}
                  </button>
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="px-2.5 py-1 text-xs rounded border border-slate-800 text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    Select Visible
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#0a1222] border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2 pr-2 w-8" />
                      <th className="py-2 pr-3 font-medium">Sample ID</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium text-right">Score</th>
                      <th className="py-2 font-medium">Text Excerpt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {visibleSamples.slice(0, 100).map((s) => {
                      const checked = selectedIds.has(s.id);
                      return (
                        <tr
                          key={s.id}
                          onClick={() => toggleSelect(s.id)}
                          className="hover:bg-slate-800/30 cursor-pointer"
                        >
                          <td className="py-2.5 pr-2 text-cyan-400">
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-600" />
                            )}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-cyan-400 whitespace-nowrap">
                            {s.id}
                          </td>
                          <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                            <span
                              className={
                                s.status === 'quarantined'
                                  ? 'text-violet-400'
                                  : s.status === 'suspicious'
                                  ? 'text-amber-400'
                                  : 'text-teal-400'
                              }
                            >
                              {s.status}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-300">
                            {formatScore(s.anomalyScore)}
                          </td>
                          <td className="py-2.5 text-slate-300 max-w-md truncate">{s.text}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
