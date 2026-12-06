import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Cpu, Play } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { ExperimentRecord, ModelMetrics } from '../../types/datashield';
import { formatPercent } from '../../lib/utils';
import { Button, Panel, SectionHeader } from '../ui/primitives';

interface EvaluationAnalyticsViewProps {
  activeExperiment: ExperimentRecord | null;
  onExperimentUpdated: (experimentId: number) => Promise<void>;
  mode: 'evaluation' | 'analytics';
}

function ConfusionMatrixCard({
  title,
  metrics,
}: {
  title: string;
  metrics: ModelMetrics | null;
}) {
  if (!metrics) return null;
  return (
    <Panel className="p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="font-display text-sm font-semibold text-white">{title}</h4>
        <span className="font-mono text-xs text-cyan-400 tabular-nums">
          Acc {formatPercent(metrics.accuracy)} · F1 {formatPercent(metrics.f1Score)}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-center text-[11px] font-mono tabular-nums border-collapse">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-slate-500 border-b border-slate-800">Actual \ Pred</th>
              {metrics.labels.map((l) => (
                <th key={l} className="p-1.5 text-slate-400 border-b border-slate-800 truncate max-w-[90px]">
                  {l.slice(0, 10)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.confusionMatrix.map((row, rIdx) => (
              <tr key={metrics.labels[rIdx]}>
                <td className="p-1.5 text-left text-slate-400 border-r border-slate-800 truncate max-w-[100px]">
                  {metrics.labels[rIdx].slice(0, 12)}
                </td>
                {row.map((val, cIdx) => {
                  const isDiag = rIdx === cIdx;
                  return (
                    <td
                      key={cIdx}
                      className={`p-2 border border-slate-800/60 ${
                        isDiag
                          ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                          : val > 0
                          ? 'bg-red-500/20 text-red-300'
                          : 'text-slate-600'
                      }`}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function EvaluationAnalyticsView({
  activeExperiment,
  onExperimentUpdated,
  mode,
}: EvaluationAnalyticsViewProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleEvaluate = async () => {
    if (!activeExperiment) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/experiments/${activeExperiment.id}/evaluate`, {
        method: 'POST',
      });
      await onExperimentUpdated(activeExperiment.id);
      setFeedback({
        type: 'success',
        text: 'Stratified leakage-free evaluation completed across Clean, Poisoned, and Mitigated training splits.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Model evaluation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const ev = activeExperiment?.evaluationResults ?? null;
  const det = activeExperiment?.detectionSummary ?? null;

  const modelComparisonChartData = ev?.canTrain
    ? [
        {
          metric: 'Accuracy',
          Clean: ev.clean ? Number((ev.clean.accuracy * 100).toFixed(1)) : 0,
          Poisoned: ev.poisoned ? Number((ev.poisoned.accuracy * 100).toFixed(1)) : 0,
          Mitigated: ev.mitigated ? Number((ev.mitigated.accuracy * 100).toFixed(1)) : 0,
        },
        {
          metric: 'Precision',
          Clean: ev.clean ? Number((ev.clean.precision * 100).toFixed(1)) : 0,
          Poisoned: ev.poisoned ? Number((ev.poisoned.precision * 100).toFixed(1)) : 0,
          Mitigated: ev.mitigated ? Number((ev.mitigated.precision * 100).toFixed(1)) : 0,
        },
        {
          metric: 'Recall',
          Clean: ev.clean ? Number((ev.clean.recall * 100).toFixed(1)) : 0,
          Poisoned: ev.poisoned ? Number((ev.poisoned.recall * 100).toFixed(1)) : 0,
          Mitigated: ev.mitigated ? Number((ev.mitigated.recall * 100).toFixed(1)) : 0,
        },
        {
          metric: 'F1-Score',
          Clean: ev.clean ? Number((ev.clean.f1Score * 100).toFixed(1)) : 0,
          Poisoned: ev.poisoned ? Number((ev.poisoned.f1Score * 100).toFixed(1)) : 0,
          Mitigated: ev.mitigated ? Number((ev.mitigated.f1Score * 100).toFixed(1)) : 0,
        },
      ]
    : [];

  const algoChartData =
    det?.byAlgorithm.map((a) => ({
      name: a.algorithm.replace(/_/g, ' ').slice(0, 14),
      Flagged: a.flaggedCount,
      MatchedSimulated: a.trueSimulatedMatches,
      Unconfirmed: a.unconfirmedAnomalies,
      RecallPct: a.detectionRecall !== null ? Number((a.detectionRecall * 100).toFixed(1)) : 0,
      PrecisionPct: a.detectionPrecision !== null ? Number((a.detectionPrecision * 100).toFixed(1)) : 0,
      RuntimeMs: a.runtimeMs,
    })) ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title={
          mode === 'evaluation'
            ? 'Model Training & Evaluation Center'
            : 'Advanced Research Analytics'
        }
        description={
          mode === 'evaluation'
            ? 'Train reproducible TF-IDF + L2 Softmax Logistic classifiers on Clean, Poisoned, and Mitigated splits while keeping the held-out test set completely isolated.'
            : 'Quantitative comparative charts across Clean, Poisoned, and Mitigated models, 7-algorithm recall/precision benchmarks, runtime profiling, and confusion matrices.'
        }
        actions={
          activeExperiment && (
            <Button onClick={handleEvaluate} disabled={busy}>
              <Play className="w-4 h-4" />
              {busy ? 'Training & Evaluating Splits...' : 'Run Leakage-Free Evaluation'}
            </Button>
          )
        }
      />

      {!activeExperiment ? (
        <Panel className="p-10 text-center text-sm text-slate-400">
          Select an experiment to run model evaluation and inspect comparative analytics.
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

          {ev && !ev.canTrain && (
            <Panel className="p-6 border-amber-500/40">
              <h3 className="font-display text-sm font-semibold text-amber-300">
                Evaluation Limitation Reported
              </h3>
              <p className="mt-2 text-sm text-slate-300">{ev.limitationNote}</p>
            </Panel>
          )}

          {ev && ev.canTrain && (
            <>
              {/* Summary Metric Table */}
              <Panel className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                  <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    {ev.modelType}
                  </div>
                  <div className="font-mono text-xs text-slate-400 tabular-nums">
                    Split: 70% Train / 15% Val / 15% Held-Out Test · Seed {ev.randomSeed} · {ev.trainingTimeMs} ms
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Training Condition</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Train N</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Clean Test Acc</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Macro Precision</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Macro Recall</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Macro F1</th>
                        <th className="py-2.5 pr-4 font-medium text-right">FPR</th>
                        <th className="py-2.5 font-medium text-right">Attack Success (ASR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                      {(
                        [
                          ['A. Clean Baseline', ev.clean, 'text-sky-400'],
                          ['B. Poisoned Training Split', ev.poisoned, 'text-red-400'],
                          ['C. Mitigated Training Split', ev.mitigated, 'text-teal-400'],
                        ] as const
                      ).map(([label, m, colorCls]) => (
                        <tr key={label} className="hover:bg-slate-800/25">
                          <td className={`py-3 pr-4 font-sans font-medium ${colorCls}`}>{label}</td>
                          <td className="py-3 pr-4 text-right text-slate-300">{m?.trainSamples ?? '—'}</td>
                          <td className="py-3 pr-4 text-right text-white font-semibold">{formatPercent(m?.accuracy)}</td>
                          <td className="py-3 pr-4 text-right text-slate-200">{formatPercent(m?.precision)}</td>
                          <td className="py-3 pr-4 text-right text-slate-200">{formatPercent(m?.recall)}</td>
                          <td className="py-3 pr-4 text-right text-slate-200">{formatPercent(m?.f1Score)}</td>
                          <td className="py-3 pr-4 text-right text-slate-400">{formatPercent(m?.falsePositiveRate)}</td>
                          <td className="py-3 text-right text-amber-400">
                            {m?.attackSuccessRate !== null && m?.attackSuccessRate !== undefined
                              ? formatPercent(m.attackSuccessRate)
                              : 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              {/* Comparative Bar Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Panel className="p-6 space-y-4">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Clean vs. Poisoned vs. Mitigated Performance (%)
                  </h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={modelComparisonChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="metric" stroke="#94a3b8" fontSize={11} />
                        <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#09111f',
                            borderColor: '#1e293b',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="Clean" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                        {ev.poisoned && <Bar dataKey="Poisoned" fill="#ef4444" radius={[3, 3, 0, 0]} />}
                        {ev.mitigated && <Bar dataKey="Mitigated" fill="#14b8a6" radius={[3, 3, 0, 0]} />}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>

                {algoChartData.length > 0 && (
                  <Panel className="p-6 space-y-4">
                    <h3 className="font-display text-sm font-semibold text-white">
                      Detection Algorithm Precision & Recall (%)
                    </h3>
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={algoChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#09111f',
                              borderColor: '#1e293b',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Bar dataKey="RecallPct" name="Recall %" fill="#22d3ee" radius={[3, 3, 0, 0]} />
                          <Bar dataKey="PrecisionPct" name="Precision %" fill="#14b8a6" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>
                )}
              </div>

              {/* Confusion Matrices */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <ConfusionMatrixCard title="Clean Model Confusion Matrix" metrics={ev.clean} />
                <ConfusionMatrixCard title="Poisoned Model Confusion Matrix" metrics={ev.poisoned} />
                <ConfusionMatrixCard title="Mitigated Model Confusion Matrix" metrics={ev.mitigated} />
              </div>
            </>
          )}

          {!ev && (
            <Panel className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-300">
                No model evaluation recorded for <strong className="font-mono text-cyan-400">{activeExperiment.experimentUid}</strong> yet.
              </p>
              <p className="text-xs text-slate-400 max-w-lg mx-auto">
                Click "Run Leakage-Free Evaluation" to train independent classifiers on the Clean, Poisoned, and Mitigated splits and compare metrics against the isolated held-out test set.
              </p>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
