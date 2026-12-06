import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, ScanSearch, ShieldAlert, XCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  DetectionAlgorithm,
  DetectionFindingRecord,
  ExperimentRecord,
  ReviewStatus,
} from '../../types/datashield';
import { formatPercent, formatScore } from '../../lib/utils';
import { Button, Panel, SectionHeader } from '../ui/primitives';

interface DetectionXAIViewProps {
  activeExperiment: ExperimentRecord | null;
  findings: DetectionFindingRecord[];
  onExperimentUpdated: (experimentId: number) => Promise<void>;
  focusMode?: 'detection' | 'xai';
}

const ALL_ALGORITHMS: Array<{
  key: DetectionAlgorithm;
  label: string;
  defaultThreshold: number;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'exact_duplicate', label: 'Exact Duplicate', defaultThreshold: 0.99, min: 0.85, max: 1.0, step: 0.01 },
  { key: 'near_duplicate', label: 'Near-Duplicate (3-gram Jaccard)', defaultThreshold: 0.72, min: 0.4, max: 0.95, step: 0.02 },
  { key: 'tfidf_similarity', label: 'TF-IDF Centroid & Trigger', defaultThreshold: 0.62, min: 0.25, max: 0.95, step: 0.02 },
  { key: 'isolation_forest', label: 'Isolation Forest Ensemble', defaultThreshold: 0.58, min: 0.42, max: 0.85, step: 0.02 },
  { key: 'local_outlier_factor', label: 'Local Outlier Factor (k-NN)', defaultThreshold: 1.38, min: 1.1, max: 2.5, step: 0.04 },
  { key: 'statistical_anomaly', label: 'Statistical Lexical Z-Score', defaultThreshold: 2.1, min: 1.3, max: 3.8, step: 0.1 },
  { key: 'label_inconsistency', label: 'Label Inconsistency (k-NN)', defaultThreshold: 0.52, min: 0.25, max: 0.9, step: 0.02 },
];

export function DetectionXAIView({
  activeExperiment,
  findings,
  onExperimentUpdated,
  focusMode = 'detection',
}: DetectionXAIViewProps) {
  const [selectedAlgos, setSelectedAlgos] = useState<DetectionAlgorithm[]>(
    ALL_ALGORITHMS.map((a) => a.key)
  );
  const [thresholds, setThresholds] = useState<Record<DetectionAlgorithm, number>>(() => {
    const init = {} as Record<DetectionAlgorithm, number>;
    ALL_ALGORITHMS.forEach((a) => {
      init[a.key] = a.defaultThreshold;
    });
    return init;
  });
  const [algoFilter, setAlgoFilter] = useState<string>('all');
  const [reviewFilter, setReviewFilter] = useState<string>('all');
  const [selectedFinding, setSelectedFinding] = useState<DetectionFindingRecord | null>(
    findings[0] ?? null
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const toggleAlgo = (key: DetectionAlgorithm) => {
    setSelectedAlgos((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  };

  const handleRunDetection = async () => {
    if (!activeExperiment) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        findings: DetectionFindingRecord[];
        summary: { uniqueFlaggedSamples: number; totalFindings: number; processingTimeMs: number };
      }>(`/api/experiments/${activeExperiment.id}/detect`, {
        method: 'POST',
        body: {
          algorithms: selectedAlgos,
          thresholds,
        },
      });
      await onExperimentUpdated(activeExperiment.id);
      if (res.findings.length > 0) setSelectedFinding(res.findings[0]);
      setFeedback({
        type: 'success',
        text: `Detection pipeline completed in ${res.summary.processingTimeMs} ms — flagged ${res.summary.uniqueFlaggedSamples} unique suspicious samples across ${res.summary.totalFindings} findings.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Detection run failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewStatus = async (findingId: number, reviewStatus: ReviewStatus) => {
    if (!activeExperiment) return;
    try {
      const res = await apiRequest<{ finding: DetectionFindingRecord }>(
        `/api/findings/${findingId}/review`,
        {
          method: 'PATCH',
          body: { reviewStatus },
        }
      );
      setSelectedFinding(res.finding);
      await onExperimentUpdated(activeExperiment.id);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update review status.',
      });
    }
  };

  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      if (algoFilter !== 'all' && f.algorithm !== algoFilter) return false;
      if (reviewFilter !== 'all' && f.reviewStatus !== reviewFilter) return false;
      return true;
    });
  }, [findings, algoFilter, reviewFilter]);

  const currentFinding =
    selectedFinding && findings.some((f) => f.id === selectedFinding.id)
      ? findings.find((f) => f.id === selectedFinding.id) ?? filteredFindings[0] ?? null
      : filteredFindings[0] ?? null;

  const summary = activeExperiment?.detectionSummary ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title={
          focusMode === 'xai'
            ? 'Explainable AI Triage & Evidence Inspector'
            : 'Detection Intelligence Engine'
        }
        description={
          focusMode === 'xai'
            ? 'Inspect per-sample anomaly explanations, feature evidence, similar peer records, and uncalibrated score limitations before applying mitigation.'
            : 'Run seven complementary anomaly detection algorithms with configurable thresholds and compare detection recall against controlled ground-truth simulations.'
        }
        actions={
          activeExperiment && (
            <Button onClick={handleRunDetection} disabled={busy}>
              <ScanSearch className="w-4 h-4" />
              {busy ? 'Running 7-Algorithm Pipeline...' : 'Execute Detection Pipeline'}
            </Button>
          )
        }
      />

      {!activeExperiment ? (
        <Panel className="p-10 text-center text-sm text-slate-400">
          Select or create an experiment in the Dataset Laboratory or Attack Simulation Laboratory first.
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

          {/* Algorithm Configuration Panel */}
          {focusMode === 'detection' && (
            <Panel className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  Configurable Detection Thresholds & Active Algorithms
                </h3>
                <span className="text-xs text-slate-400">
                  Anomaly scores are uncalibrated indicators, not probabilities of malice
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {ALL_ALGORITHMS.map((algo) => {
                  const active = selectedAlgos.includes(algo.key);
                  return (
                    <div
                      key={algo.key}
                      className={`rounded-md p-3.5 border transition-colors ${
                        active
                          ? 'bg-[#060c18] border-slate-700'
                          : 'bg-[#050a14] border-slate-800/50 opacity-55'
                      }`}
                    >
                      <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleAlgo(algo.key)}
                            className="accent-cyan-400"
                          />
                          {algo.label}
                        </span>
                        <span className="font-mono text-cyan-400 tabular-nums">
                          {thresholds[algo.key].toFixed(2)}
                        </span>
                      </label>
                      <input
                        type="range"
                        min={algo.min}
                        max={algo.max}
                        step={algo.step}
                        disabled={!active}
                        value={thresholds[algo.key]}
                        onChange={(e) =>
                          setThresholds((prev) => ({
                            ...prev,
                            [algo.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full mt-2.5 accent-cyan-400"
                      />
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}

          {/* Unified Summary & Algorithm Comparison */}
          {summary && (
            <Panel className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                <h3 className="font-display text-sm font-semibold text-white">
                  Algorithm Comparison Matrix
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-300">
                  <span>Flagged Samples: <strong className="text-amber-400">{summary.uniqueFlaggedSamples}</strong></span>
                  <span>·</span>
                  <span>Simulated Ground Truth: <strong className="text-red-400">{summary.confirmedSimulatedInDataset}</strong></span>
                  <span>·</span>
                  <span>Detection Recall: <strong className="text-teal-400">{formatPercent(summary.recall)}</strong></span>
                  <span>·</span>
                  <span>Precision: <strong className="text-cyan-400">{formatPercent(summary.precision)}</strong></span>
                  <span>·</span>
                  <span>FPR: <strong>{formatPercent(summary.falsePositiveRate)}</strong></span>
                  <span>·</span>
                  <span>Runtime: {summary.processingTimeMs} ms</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-4 font-medium">Algorithm</th>
                      <th className="py-2 pr-4 font-medium text-right">Threshold</th>
                      <th className="py-2 pr-4 font-medium text-right">Flagged</th>
                      <th className="py-2 pr-4 font-medium text-right">Matched Simulated</th>
                      <th className="py-2 pr-4 font-medium text-right">Unconfirmed Anomalies</th>
                      <th className="py-2 pr-4 font-medium text-right">Recall</th>
                      <th className="py-2 pr-4 font-medium text-right">Precision</th>
                      <th className="py-2 font-medium text-right">Time (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                    {summary.byAlgorithm.map((row) => (
                      <tr key={row.algorithm} className="hover:bg-slate-800/25">
                        <td className="py-2.5 pr-4 font-sans text-slate-200">{row.label}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-400">{row.threshold.toFixed(2)}</td>
                        <td className="py-2.5 pr-4 text-right text-amber-400">{row.flaggedCount}</td>
                        <td className="py-2.5 pr-4 text-right text-teal-400">{row.trueSimulatedMatches}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-300">{row.unconfirmedAnomalies}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-200">{formatPercent(row.detectionRecall)}</td>
                        <td className="py-2.5 pr-4 text-right text-slate-200">{formatPercent(row.detectionPrecision)}</td>
                        <td className="py-2.5 text-right text-slate-400">{row.runtimeMs.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {/* Flagged Findings Table + Dedicated Explainable AI Evidence Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Panel className="lg:col-span-7 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-sm font-semibold text-white">
                  Flagged Findings ({filteredFindings.length})
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={algoFilter}
                    onChange={(e) => setAlgoFilter(e.target.value)}
                    className="h-8 rounded-md bg-[#060c18] border border-slate-800 px-2.5 text-xs text-slate-200"
                  >
                    <option value="all">All Algorithms</option>
                    {ALL_ALGORITHMS.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={reviewFilter}
                    onChange={(e) => setReviewFilter(e.target.value)}
                    className="h-8 rounded-md bg-[#060c18] border border-slate-800 px-2.5 text-xs text-slate-200"
                  >
                    <option value="all">All Review States</option>
                    <option value="pending">Pending Review</option>
                    <option value="confirmed_anomaly">Confirmed Anomaly</option>
                    <option value="false_positive">False Positive</option>
                    <option value="quarantined">Quarantined</option>
                  </select>
                </div>
              </div>

              {filteredFindings.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No detection findings yet. Click "Execute Detection Pipeline" to inspect the active dataset version.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#0a1222] border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Sample ID</th>
                        <th className="py-2 pr-3 font-medium">Algorithm</th>
                        <th className="py-2 pr-3 font-medium text-right">Score / Thr</th>
                        <th className="py-2 pr-3 font-medium">Origin</th>
                        <th className="py-2 font-medium">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredFindings.map((f) => {
                        const isSelected = currentFinding?.id === f.id;
                        return (
                          <tr
                            key={f.id}
                            onClick={() => setSelectedFinding(f)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#12223d]' : 'hover:bg-slate-800/30'
                            }`}
                          >
                            <td className="py-2.5 pr-3 font-mono text-cyan-400 whitespace-nowrap">
                              {f.sampleId}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">
                              {f.algorithm.replace(/_/g, ' ')}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-400 whitespace-nowrap">
                              {formatScore(f.anomalyScore)} / {f.threshold.toFixed(2)}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span
                                className={
                                  f.isSimulatedPoison ? 'text-red-400' : 'text-slate-400'
                                }
                              >
                                {f.isSimulatedPoison ? 'Simulated Poison' : 'Detected Anomaly'}
                              </span>
                            </td>
                            <td className="py-2.5 font-mono text-slate-300 whitespace-nowrap">
                              {f.reviewStatus}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* Explainable AI Inspector */}
            <Panel className="lg:col-span-5 p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-cyan-400" />
                  Explainable AI Evidence
                </h3>
                {currentFinding && (
                  <span className="font-mono text-xs text-cyan-400">
                    {currentFinding.sampleId}
                  </span>
                )}
              </div>

              {!currentFinding ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Select a flagged finding to inspect its detection rationale, evidence metrics, similar samples, and confidence caveats.
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="text-slate-400 mb-1">Sample Content (Label: {currentFinding.sampleLabel})</div>
                    <p className="font-mono text-slate-100 bg-[#060c18] border border-slate-800/80 rounded-md p-3 leading-relaxed break-words">
                      {currentFinding.sampleText}
                    </p>
                  </div>

                  <div>
                    <div className="text-slate-400 mb-1">Why Flagged ({currentFinding.algorithm.replace(/_/g, ' ')})</div>
                    <p className="text-slate-200 leading-relaxed">{currentFinding.explanation}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/80">
                      <div className="text-slate-500">Uncalibrated Anomaly Score</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-amber-400 tabular-nums">
                        {formatScore(currentFinding.anomalyScore)} (Thr: {currentFinding.threshold.toFixed(2)})
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-[#060c18] border border-slate-800/80">
                      <div className="text-slate-500">Recommended Action</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-cyan-300">
                        {currentFinding.recommendedAction.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>

                  {currentFinding.evidence?.metrics && (
                    <div>
                      <div className="text-slate-400 mb-1.5">Quantitative Evidence</div>
                      <div className="grid grid-cols-2 gap-2">
                        {Object.entries(currentFinding.evidence.metrics).map(([k, v]) => (
                          <div
                            key={k}
                            className="flex items-center justify-between bg-[#060c18] border border-slate-800/60 rounded px-2.5 py-1.5"
                          >
                            <span className="text-slate-400 truncate pr-2">{k}</span>
                            <span className="font-mono text-slate-100">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {currentFinding.similarSampleIds?.length > 0 && (
                    <div>
                      <div className="text-slate-400 mb-1">Similar Suspicious Peer Samples</div>
                      <div className="font-mono text-cyan-300">
                        {currentFinding.similarSampleIds.join(' · ')}
                      </div>
                    </div>
                  )}

                  <div className="rounded-md bg-[#060c18] border border-slate-800/80 p-3 space-y-1">
                    <div className="font-medium text-slate-300">Confidence Limitations</div>
                    <p className="text-slate-400 leading-relaxed">
                      {currentFinding.evidence?.confidenceLimitation ||
                        'Uncalibrated anomaly score. Manual review is required before treating this record as malicious.'}
                    </p>
                  </div>

                  {/* Manual Triage Controls */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="text-slate-400">Manual Analyst Review Decision</div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleReviewStatus(currentFinding.id, 'quarantined')}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Mark Quarantine
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleReviewStatus(currentFinding.id, 'confirmed_anomaly')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                        Confirm Anomaly
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReviewStatus(currentFinding.id, 'false_positive')}
                      >
                        <XCircle className="w-3.5 h-3.5 text-teal-400" />
                        False Positive
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
