import React, { useMemo, useState } from 'react';
import { AlertTriangle, FlaskConical, Play } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  AttackType,
  DatasetSummary,
  ExperimentRecord,
  SampleRecord,
} from '../../types/datashield';
import { Button, FieldInput, FieldSelect, Panel, SectionHeader } from '../ui/primitives';

interface AttackSimLabViewProps {
  datasets: DatasetSummary[];
  activeExperiment: ExperimentRecord | null;
  activeSamples: SampleRecord[];
  onExperimentUpdated: (experimentId: number) => Promise<void>;
  onCreateExperiment: (params: {
    datasetId: number;
    name: string;
    description: string;
    randomSeed: number;
  }) => Promise<ExperimentRecord>;
}

const ATTACK_MODES: Array<{ value: AttackType; label: string; summary: string }> = [
  {
    value: 'label_flipping',
    label: 'A. Label-Flipping Attack',
    summary: 'Redirects assigned class labels of a deterministic subset toward a target class while keeping text untouched.',
  },
  {
    value: 'trigger_backdoor',
    label: 'B. Trigger-Based Text Poisoning',
    summary: 'Embeds a covert trigger token phrase inside selected training records and redirects their labels to the target class.',
  },
  {
    value: 'clean_label',
    label: 'C. Clean-Label Poisoning Demonstration',
    summary: 'Preserves the true human label while injecting cross-class feature collision tokens into target-class texts.',
  },
  {
    value: 'duplicate_injection',
    label: 'D. Duplicate-Data Injection',
    summary: 'Replicates targeted records with exact and near-duplicate copies to skew corpus priors and amplify bias.',
  },
  {
    value: 'targeted_manipulation',
    label: 'E. Targeted Sample Manipulation',
    summary: 'Appends adversarial policy-override directives to high-leverage training records and shifts target labels.',
  },
];

export function AttackSimLabView({
  datasets,
  activeExperiment,
  activeSamples,
  onExperimentUpdated,
  onCreateExperiment,
}: AttackSimLabViewProps) {
  const [selectedDatasetId, setSelectedDatasetId] = useState<number>(datasets[0]?.id ?? 0);
  const [expName, setExpName] = useState('Trigger Backdoor Defense Benchmark');
  const [attackType, setAttackType] = useState<AttackType>('trigger_backdoor');
  const [poisonPct, setPoisonPct] = useState<number>(12);
  const [randomSeed, setRandomSeed] = useState<number>(activeExperiment?.randomSeed ?? 42);
  const [targetLabel, setTargetLabel] = useState<string>('');
  const [triggerPhrase, setTriggerPhrase] = useState<string>('cf_override_protocol_7x');
  const [description, setDescription] = useState<string>(
    'Controlled poisoning run to evaluate 7-algorithm recall and downstream classifier resilience.'
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const availableLabels = useMemo(() => {
    const ds = datasets.find((d) => d.id === (activeExperiment?.datasetId ?? selectedDatasetId));
    if (ds && Object.keys(ds.labelDistribution).length > 0) {
      return Object.keys(ds.labelDistribution);
    }
    return Array.from(new Set(activeSamples.map((s) => s.label)));
  }, [datasets, activeExperiment, selectedDatasetId, activeSamples]);

  const effectiveTarget = targetLabel || availableLabels[0] || 'benign_query';

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      let expId = activeExperiment?.id;
      if (!expId) {
        const dsId = selectedDatasetId || datasets[0]?.id;
        if (!dsId) {
          throw new Error('Load or upload a dataset first in the Dataset Laboratory.');
        }
        const created = await onCreateExperiment({
          datasetId: dsId,
          name: expName.trim() || 'Controlled Poisoning Experiment',
          description,
          randomSeed,
        });
        expId = created.id;
      }

      await apiRequest(`/api/experiments/${expId}/poison`, {
        method: 'POST',
        body: {
          attackType,
          poisoningPercentage: poisonPct,
          randomSeed,
          targetLabel: effectiveTarget,
          triggerPhrase,
          description,
        },
      });
      await onExperimentUpdated(expId);
      setFeedback({
        type: 'success',
        text: `Controlled ${attackType.replace(/_/g, ' ')} simulation completed (seed ${randomSeed}). Original dataset version remains untouched.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Simulation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const atk = activeExperiment?.attackConfig ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Attack Simulation Laboratory"
        description="Execute controlled, reproducible data poisoning experiments on isolated dataset branches. Original uploaded datasets are never modified."
      />

      <div className="rounded-md border border-amber-500/35 bg-amber-950/20 px-4 py-3 flex items-start gap-3 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong>Controlled Research Simulation Environment:</strong> Poisoning operations create a separate versioned branch with tracked ground-truth sample IDs solely for benchmarking detection recall and mitigation effectiveness.
        </span>
      </div>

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
        <Panel className="lg:col-span-5 p-6">
          <form onSubmit={handleRunSimulation} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <span className="font-display text-sm font-semibold text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-cyan-400" />
                Simulation Configuration
              </span>
              {activeExperiment && (
                <span className="font-mono text-xs text-cyan-400">
                  {activeExperiment.experimentUid}
                </span>
              )}
            </div>

            {!activeExperiment && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Source Dataset
                  </label>
                  <FieldSelect
                    value={selectedDatasetId || datasets[0]?.id || ''}
                    onChange={(e) => setSelectedDatasetId(Number(e.target.value))}
                  >
                    {datasets.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.datasetUid} — {d.name} ({d.totalSamples} rows)
                      </option>
                    ))}
                  </FieldSelect>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    New Experiment Name
                  </label>
                  <FieldInput
                    value={expName}
                    onChange={(e) => setExpName(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Attack Vector
              </label>
              <FieldSelect
                value={attackType}
                onChange={(e) => setAttackType(e.target.value as AttackType)}
              >
                {ATTACK_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </FieldSelect>
              <p className="mt-1.5 text-xs text-slate-400">
                {ATTACK_MODES.find((m) => m.value === attackType)?.summary}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Poisoning Intensity ({poisonPct}%)
                </label>
                <input
                  type="range"
                  min={2}
                  max={35}
                  step={1}
                  value={poisonPct}
                  onChange={(e) => setPoisonPct(Number(e.target.value))}
                  className="w-full accent-cyan-400 mt-2"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Reproducible Seed
                </label>
                <FieldInput
                  type="number"
                  min={1}
                  max={999999}
                  value={randomSeed}
                  onChange={(e) => setRandomSeed(Number(e.target.value) || 42)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Target Label
                </label>
                {availableLabels.length > 0 ? (
                  <FieldSelect
                    value={effectiveTarget}
                    onChange={(e) => setTargetLabel(e.target.value)}
                  >
                    {availableLabels.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        {lbl}
                      </option>
                    ))}
                  </FieldSelect>
                ) : (
                  <FieldInput
                    value={targetLabel}
                    onChange={(e) => setTargetLabel(e.target.value)}
                    placeholder="benign_query"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Trigger Phrase
                </label>
                <FieldInput
                  value={triggerPhrase}
                  onChange={(e) => setTriggerPhrase(e.target.value)}
                  disabled={attackType === 'label_flipping'}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Experiment Hypothesis / Notes
              </label>
              <FieldInput
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={busy || datasets.length === 0}>
              <Play className="w-4 h-4" />
              {busy ? 'Executing Controlled Simulation...' : 'Run Poisoning Simulation'}
            </Button>
          </form>
        </Panel>

        {/* Before & After Comparison + Poisoning Telemetry */}
        <Panel className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h3 className="font-display text-sm font-semibold text-white">
              Before-and-After Simulation Diff
            </h3>
            {atk && (
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {atk.injectedCount} modified · Seed {atk.randomSeed} · Total {atk.totalAfterAttack}
              </span>
            )}
          </div>

          {!atk ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Configure an attack vector on the left and run a controlled simulation to inspect modified sample IDs and before/after diffs.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-md bg-[#060c18] border border-slate-800/80">
                  <div className="text-slate-400">Attack Type</div>
                  <div className="mt-1 font-mono text-amber-400">
                    {atk.attackType.replace(/_/g, ' ')}
                  </div>
                </div>
                <div className="p-3 rounded-md bg-[#060c18] border border-slate-800/80">
                  <div className="text-slate-400">Modified / Injected</div>
                  <div className="mt-1 font-mono text-red-400 tabular-nums">
                    {atk.injectedCount} samples ({atk.poisoningPercentage}%)
                  </div>
                </div>
                <div className="p-3 rounded-md bg-[#060c18] border border-slate-800/80">
                  <div className="text-slate-400">Target Class</div>
                  <div className="mt-1 font-mono text-slate-200">{atk.targetLabel ?? '—'}</div>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {atk.beforeAfterSamples.map((diff) => (
                  <div
                    key={diff.sampleId}
                    className="rounded-md bg-[#060c18] border border-slate-800/80 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-cyan-400">
                        {diff.sampleId}
                      </span>
                      <span className="text-amber-300">{diff.changeSummary}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div>
                        <div className="text-[11px] text-slate-500 mb-1">
                          Before (Label: {diff.beforeLabel})
                        </div>
                        <p className="text-slate-400 font-mono leading-relaxed break-words">
                          {diff.beforeText}
                        </p>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 mb-1">
                          After (Label: <span className="text-red-400">{diff.afterLabel}</span>)
                        </div>
                        <p className="text-slate-100 font-mono leading-relaxed break-words">
                          {diff.afterText}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
