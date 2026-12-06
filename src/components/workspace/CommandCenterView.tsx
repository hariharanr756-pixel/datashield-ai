import React from 'react';
import { ArrowRight, Database, FlaskConical, RefreshCw, ShieldCheck } from 'lucide-react';
import type { DashboardOverview } from '../../types/datashield';
import { formatDateTime, formatPercent } from '../../lib/utils';
import { Button, Panel, SectionHeader } from '../ui/primitives';

interface CommandCenterViewProps {
  overview: DashboardOverview | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: string) => void;
  onSelectExperiment: (experimentId: number) => void;
}

export function CommandCenterView({
  overview,
  loading,
  onRefresh,
  onNavigate,
  onSelectExperiment,
}: CommandCenterViewProps) {
  const kpis = [
    {
      label: 'Total Dataset Samples',
      value: overview ? overview.totalSamples.toLocaleString() : '—',
      sub: overview
        ? `${overview.userUploadedDatasets} uploaded · ${overview.demonstrationDatasets} demo`
        : 'Loading...',
    },
    {
      label: 'Processed Samples',
      value: overview ? overview.processedSamples.toLocaleString() : '—',
      sub: 'Evaluated by detection pipeline',
    },
    {
      label: 'Suspicious Anomalies',
      value: overview ? overview.suspiciousSamples.toLocaleString() : '—',
      sub: 'Flagged for XAI triage',
      accent: 'text-amber-400',
    },
    {
      label: 'Confirmed Simulated Poison',
      value: overview ? overview.confirmedSimulatedPoisoned.toLocaleString() : '—',
      sub: 'Controlled lab injections',
      accent: 'text-red-400',
    },
    {
      label: 'Quarantined Samples',
      value: overview ? overview.quarantinedSamples.toLocaleString() : '—',
      sub: 'Isolated in versioned branches',
      accent: 'text-violet-400',
    },
    {
      label: 'Mitigated Clean Samples',
      value: overview ? overview.mitigatedSamples.toLocaleString() : '—',
      sub: 'Retained in cleaned versions',
      accent: 'text-teal-400',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Security Command Center"
        description="Live operational overview aggregated directly from PostgreSQL datasets, controlled poisoning simulations, detection runs, and mitigation audit records."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => onNavigate('datasets')}>
              <Database className="w-3.5 h-3.5" />
              Manage Datasets
            </Button>
          </>
        }
      />

      {/* Real KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => (
          <Panel key={kpi.label} className="p-5">
            <div className="text-xs text-slate-400">{kpi.label}</div>
            <div
              className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                kpi.accent ?? 'text-white'
              }`}
            >
              {kpi.value}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">{kpi.sub}</div>
          </Panel>
        ))}
      </div>

      {/* Dataset Health & Provenance Clarity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-5 p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Dataset Integrity Health Indicator</span>
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-mono text-4xl font-bold text-white tabular-nums">
                {overview?.datasetHealthScore !== null && overview?.datasetHealthScore !== undefined
                  ? `${overview.datasetHealthScore}%`
                  : 'N/A'}
              </span>
              <span className="text-xs text-slate-400">
                {overview?.datasetHealthScore === null || overview?.datasetHealthScore === undefined
                  ? 'Upload or load a dataset to compute health'
                  : overview.datasetHealthScore >= 90
                  ? 'Nominal corpus posture'
                  : overview.datasetHealthScore >= 75
                  ? 'Unresolved anomalies require review'
                  : 'Elevated anomaly concentration'}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Computed strictly from actual unresolved suspicious records relative to total analyzed samples across your workspace. Demonstration corpora and user-uploaded datasets are tracked separately.
            </p>
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => onNavigate('attack_lab')}>
              <FlaskConical className="w-3.5 h-3.5" />
              Run Controlled Simulation
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('explorer_3d')}>
              Open 3D Explorer
            </Button>
          </div>
        </Panel>

        {/* Recent Audit Activity */}
        <Panel className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h3 className="font-display text-sm font-semibold text-white">
              Recent Processing & Security Activity
            </h3>
            <span className="text-xs text-slate-500 font-mono">
              {overview?.recentAuditLogs.length ?? 0} events
            </span>
          </div>

          {!overview || overview.recentAuditLogs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No processing activity recorded yet. Start by loading the demonstration corpus or uploading a CSV/JSON dataset.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
              {overview.recentAuditLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <span className="text-slate-200">{log.action}</span>
                    <div className="mt-0.5 text-slate-500">
                      {log.category.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <span className="font-mono text-slate-500 whitespace-nowrap shrink-0">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Recent Experiments Table */}
      <Panel className="p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Recent Experiments
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any experiment to load it across the Detection Engine, 3D Explorer, Mitigation Lab, and Report Generator.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => onNavigate('experiments')}>
            View All Experiments
          </Button>
        </div>

        {!overview || overview.recentExperiments.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-slate-400">
              No experiments created yet.
            </p>
            <Button size="sm" onClick={() => onNavigate('datasets')}>
              Go to Dataset Laboratory
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-3 pr-4 font-medium">Experiment ID</th>
                  <th className="py-3 pr-4 font-medium">Name & Source</th>
                  <th className="py-3 pr-4 font-medium">Stage</th>
                  <th className="py-3 pr-4 font-medium text-right">Flagged</th>
                  <th className="py-3 pr-4 font-medium text-right">Detection Recall</th>
                  <th className="py-3 pr-4 font-medium text-right">Mitigated Acc.</th>
                  <th className="py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {overview.recentExperiments.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 pr-4 font-mono text-cyan-400 whitespace-nowrap">
                      {exp.experimentUid}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-100">{exp.name}</div>
                      <div className="text-slate-500">
                        {exp.datasetName} · {exp.isDemonstration ? 'Demonstration Data' : 'User Uploaded'} · Seed {exp.randomSeed}
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-300 capitalize">
                      {exp.status}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-amber-400">
                      {exp.detectionSummary?.uniqueFlaggedSamples ?? '—'}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-200">
                      {formatPercent(exp.detectionSummary?.recall)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-teal-400">
                      {formatPercent(exp.evaluationResults?.mitigated?.accuracy)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectExperiment(exp.id)}
                        className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer whitespace-nowrap"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
