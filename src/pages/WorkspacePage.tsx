import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Cpu,
  Database,
  Eye,
  FileText,
  FlaskConical,
  FolderKanban,
  Globe,
  LogOut,
  Menu,
  ScanSearch,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { DatasetExplorer3D } from '../components/three/DatasetExplorer3D';
import { AttackSimLabView } from '../components/workspace/AttackSimLabView';
import { CommandCenterView } from '../components/workspace/CommandCenterView';
import { DatasetLabView } from '../components/workspace/DatasetLabView';
import { DetectionXAIView } from '../components/workspace/DetectionXAIView';
import { EvaluationAnalyticsView } from '../components/workspace/EvaluationAnalyticsView';
import { ExperimentsReportView } from '../components/workspace/ExperimentsReportView';
import { MitigationLabView } from '../components/workspace/MitigationLabView';
import { SettingsDocsView } from '../components/workspace/SettingsDocsView';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type {
  DashboardOverview,
  DatasetSummary,
  DetectionFindingRecord,
  ExperimentRecord,
  SampleRecord,
} from '../types/datashield';

interface WorkspacePageProps {
  onGoToLanding: () => void;
}

type WorkspaceTab =
  | 'overview'
  | 'datasets'
  | 'attack_lab'
  | 'detection'
  | 'xai'
  | 'mitigation'
  | 'explorer_3d'
  | 'evaluation'
  | 'experiments'
  | 'analytics'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Command Center', icon: Activity },
  { id: 'datasets', label: 'Dataset Laboratory', icon: Database },
  { id: 'attack_lab', label: 'Attack Simulation Lab', icon: FlaskConical },
  { id: 'detection', label: 'Detection Engine', icon: ScanSearch },
  { id: 'xai', label: 'Explainable AI', icon: Eye },
  { id: 'mitigation', label: 'Mitigation Lab', icon: ShieldCheck },
  { id: 'explorer_3d', label: '3D Feature Space', icon: Box },
  { id: 'evaluation', label: 'Model Evaluation', icon: Cpu },
  { id: 'experiments', label: 'Experiments', icon: FolderKanban },
  { id: 'analytics', label: 'Research Analytics', icon: BarChart3 },
  { id: 'reports', label: 'PDF Reports', icon: FileText },
  { id: 'settings', label: 'Settings & Docs', icon: Settings },
];

export function WorkspacePage({ onGoToLanding }: WorkspacePageProps) {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [activeExperiment, setActiveExperiment] = useState<ExperimentRecord | null>(null);
  const [activeSamples, setActiveSamples] = useState<SampleRecord[]>([]);
  const [activeFindings, setActiveFindings] = useState<DetectionFindingRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadExperimentDetails = useCallback(async (experimentId: number) => {
    try {
      const data = await apiRequest<{
        experiment: ExperimentRecord;
        activeSamples: SampleRecord[];
        findings: DetectionFindingRecord[];
      }>(`/api/experiments/${experimentId}`);
      setActiveExperiment(data.experiment);
      setActiveSamples(data.activeSamples ?? []);
      setActiveFindings(data.findings ?? []);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load experiment details.');
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [ov, dsRes, expRes] = await Promise.all([
        apiRequest<DashboardOverview>('/api/dashboard/overview'),
        apiRequest<{ datasets: DatasetSummary[] }>('/api/datasets'),
        apiRequest<{ experiments: ExperimentRecord[] }>('/api/experiments'),
      ]);
      setOverview(ov);
      setDatasets(dsRes.datasets ?? []);
      setExperiments(expRes.experiments ?? []);

      if (expRes.experiments.length > 0) {
        const targetId =
          activeExperiment && expRes.experiments.some((e) => e.id === activeExperiment.id)
            ? activeExperiment.id
            : expRes.experiments[0].id;
        await loadExperimentDetails(targetId);
      } else {
        setActiveExperiment(null);
        setActiveSamples([]);
        setActiveFindings([]);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to synchronize workspace data.');
    } finally {
      setLoading(false);
    }
  }, [activeExperiment, loadExperimentDetails]);

  useEffect(() => {
    refreshWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExperimentUpdated = async (experimentId: number) => {
    const [ov, dsRes, expRes] = await Promise.all([
      apiRequest<DashboardOverview>('/api/dashboard/overview'),
      apiRequest<{ datasets: DatasetSummary[] }>('/api/datasets'),
      apiRequest<{ experiments: ExperimentRecord[] }>('/api/experiments'),
    ]);
    setOverview(ov);
    setDatasets(dsRes.datasets ?? []);
    setExperiments(expRes.experiments ?? []);
    await loadExperimentDetails(experimentId);
  };

  const handleCreateExperiment = async (params: {
    datasetId: number;
    name: string;
    description: string;
    randomSeed: number;
  }): Promise<ExperimentRecord> => {
    const res = await apiRequest<{ experiment: ExperimentRecord }>('/api/experiments', {
      method: 'POST',
      body: params,
    });
    await handleExperimentUpdated(res.experiment.id);
    return res.experiment;
  };

  const handleQuarantineFrom3D = async (sampleId: string) => {
    if (!activeExperiment) return;
    await apiRequest(`/api/experiments/${activeExperiment.id}/mitigate`, {
      method: 'POST',
      body: {
        strategy: 'manual_selection',
        selectedSampleIds: [sampleId],
      },
    });
    await handleExperimentUpdated(activeExperiment.id);
  };

  const handleCreateExpForDataset = async (datasetId: number) => {
    const ds = datasets.find((d) => d.id === datasetId);
    const created = await handleCreateExperiment({
      datasetId,
      name: `${ds?.name.slice(0, 32) ?? 'Corpus'} Security Study`,
      description: 'Reproducible poisoning, detection, and mitigation workflow.',
      randomSeed: 42,
    });
    setActiveExperiment(created);
    setActiveTab('attack_lab');
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Workspace';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#070e1c] border-r border-slate-800/80">
      <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
        <BrandLogo size="sm" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isCurrent
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-cyan-400' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="text-xs">
          <div className="font-medium text-slate-200 truncate">{user?.displayName}</div>
          <div className="text-slate-500 truncate">{user?.email}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoToLanding}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-800 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-slate-800/50 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            Website
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-800 py-1.5 text-xs text-slate-300 hover:text-red-300 hover:border-red-500/40 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050a14] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Workspace Header */}
        <header className="sticky top-0 z-20 h-14 border-b border-slate-800/80 bg-[#050a14]/95 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-400 truncate">
              <span>DATASHIELD AI</span>
              <span className="mx-2 text-slate-600">/</span>
              <span className="text-slate-100 font-medium">{activeNavLabel}</span>
            </div>
          </div>

          {/* Active Experiment Selector */}
          <div className="flex items-center gap-3 shrink-0">
            {experiments.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs text-slate-500">Active Experiment:</span>
                <select
                  value={activeExperiment?.id ?? ''}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id) loadExperimentDetails(id);
                  }}
                  className="h-8 max-w-[230px] rounded-md bg-[#0a1222] border border-slate-800 px-2.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                >
                  {experiments.map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      {exp.experimentUid} — {exp.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto">
          {errorBanner && (
            <div className="mb-5 rounded-md border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200 flex items-center justify-between">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <CommandCenterView
              overview={overview}
              loading={loading}
              onRefresh={refreshWorkspace}
              onNavigate={(tab) => setActiveTab(tab as WorkspaceTab)}
              onSelectExperiment={(id) => {
                loadExperimentDetails(id);
                setActiveTab('detection');
              }}
            />
          )}

          {activeTab === 'datasets' && (
            <DatasetLabView
              datasets={datasets}
              onDatasetsChanged={refreshWorkspace}
              onCreateExperimentForDataset={handleCreateExpForDataset}
            />
          )}

          {activeTab === 'attack_lab' && (
            <AttackSimLabView
              datasets={datasets}
              activeExperiment={activeExperiment}
              activeSamples={activeSamples}
              onExperimentUpdated={handleExperimentUpdated}
              onCreateExperiment={handleCreateExperiment}
            />
          )}

          {activeTab === 'detection' && (
            <DetectionXAIView
              activeExperiment={activeExperiment}
              findings={activeFindings}
              onExperimentUpdated={handleExperimentUpdated}
              focusMode="detection"
            />
          )}

          {activeTab === 'xai' && (
            <DetectionXAIView
              activeExperiment={activeExperiment}
              findings={activeFindings}
              onExperimentUpdated={handleExperimentUpdated}
              focusMode="xai"
            />
          )}

          {activeTab === 'mitigation' && (
            <MitigationLabView
              activeExperiment={activeExperiment}
              activeSamples={activeSamples}
              onExperimentUpdated={handleExperimentUpdated}
            />
          )}

          {activeTab === 'explorer_3d' && (
            <DatasetExplorer3D
              samples={activeSamples}
              experimentName={activeExperiment?.name}
              onQuarantineSample={handleQuarantineFrom3D}
            />
          )}

          {activeTab === 'evaluation' && (
            <EvaluationAnalyticsView
              activeExperiment={activeExperiment}
              onExperimentUpdated={handleExperimentUpdated}
              mode="evaluation"
            />
          )}

          {activeTab === 'analytics' && (
            <EvaluationAnalyticsView
              activeExperiment={activeExperiment}
              onExperimentUpdated={handleExperimentUpdated}
              mode="analytics"
            />
          )}

          {activeTab === 'experiments' && (
            <ExperimentsReportView
              datasets={datasets}
              experiments={experiments}
              activeExperiment={activeExperiment}
              findings={activeFindings}
              user={user}
              mode="experiments"
              onSelectExperiment={(id) => loadExperimentDetails(id)}
              onCreateExperiment={handleCreateExperiment}
            />
          )}

          {activeTab === 'reports' && (
            <ExperimentsReportView
              datasets={datasets}
              experiments={experiments}
              activeExperiment={activeExperiment}
              findings={activeFindings}
              user={user}
              mode="reports"
              onSelectExperiment={(id) => loadExperimentDetails(id)}
              onCreateExperiment={handleCreateExperiment}
            />
          )}

          {activeTab === 'settings' && <SettingsDocsView />}
        </main>
      </div>
    </div>
  );
}
