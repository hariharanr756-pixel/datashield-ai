export type SampleStatus = 'normal' | 'suspicious' | 'quarantined' | 'mitigated';

export type AttackType =
  | 'label_flipping'
  | 'trigger_backdoor'
  | 'clean_label'
  | 'duplicate_injection'
  | 'targeted_manipulation';

export type DetectionAlgorithm =
  | 'exact_duplicate'
  | 'near_duplicate'
  | 'tfidf_similarity'
  | 'isolation_forest'
  | 'local_outlier_factor'
  | 'statistical_anomaly'
  | 'label_inconsistency';

export type ReviewStatus =
  | 'pending'
  | 'confirmed_anomaly'
  | 'false_positive'
  | 'quarantined'
  | 'restored';

export interface SampleRecord {
  id: string;
  text: string;
  label: string;
  originalText?: string;
  originalLabel?: string;
  isSimulatedPoison?: boolean;
  attackType?: AttackType;
  triggerPhrase?: string;
  status: SampleStatus;
  anomalyScore?: number;
  flaggedAlgorithms?: DetectionAlgorithm[];
  embedding3d?: [number, number, number];
  reviewStatus?: ReviewStatus;
}

export interface DatasetSummary {
  id: number;
  datasetUid: string;
  name: string;
  description: string;
  sourceType: string;
  isDemonstration: boolean;
  textColumn: string;
  labelColumn: string;
  totalSamples: number;
  missingCount: number;
  duplicateCount: number;
  labelDistribution: Record<string, number>;
  stats: {
    avgCharLength?: number;
    avgWordCount?: number;
    minWordCount?: number;
    maxWordCount?: number;
    uniqueLabels?: number;
    columns?: string[];
  };
  createdAt: string;
  latestVersionId?: number;
  versionCount?: number;
}

export interface DatasetVersionRecord {
  id: number;
  versionUid: string;
  datasetId: number;
  parentVersionId: number | null;
  versionNumber: number;
  stage: 'original' | 'normalized' | 'poisoned' | 'mitigated';
  label: string;
  sampleCount: number;
  samplesJson: SampleRecord[];
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AttackConfig {
  attackType: AttackType;
  poisoningPercentage: number;
  randomSeed: number;
  targetLabel?: string;
  triggerPhrase?: string;
  description: string;
  modifiedSampleIds: string[];
  injectedCount: number;
  totalAfterAttack: number;
  beforeAfterSamples: Array<{
    sampleId: string;
    beforeText: string;
    afterText: string;
    beforeLabel: string;
    afterLabel: string;
    changeSummary: string;
  }>;
  executedAt: string;
}

export interface DetectionFindingRecord {
  id: number;
  experimentId: number;
  sampleId: string;
  sampleText: string;
  sampleLabel: string;
  algorithm: DetectionAlgorithm;
  anomalyScore: number;
  threshold: number;
  isFlagged: boolean;
  isSimulatedPoison: boolean;
  reviewStatus: ReviewStatus;
  explanation: string;
  evidence: {
    metrics: Record<string, number | string>;
    confidenceLimitation: string;
    matchedTokens?: string[];
    predictedLabel?: string;
    assignedLabel?: string;
  };
  similarSampleIds: string[];
  recommendedAction: string;
  createdAt?: string;
}

export interface AlgorithmComparisonMetric {
  algorithm: DetectionAlgorithm;
  label: string;
  flaggedCount: number;
  trueSimulatedMatches: number;
  unconfirmedAnomalies: number;
  detectionRecall: number | null;
  detectionPrecision: number | null;
  meanScore: number;
  threshold: number;
  runtimeMs: number;
}

export interface DetectionSummary {
  totalSamplesAnalyzed: number;
  uniqueFlaggedSamples: number;
  totalFindings: number;
  confirmedSimulatedInDataset: number;
  simulatedDetectedCount: number;
  detectionRate: number | null;
  falsePositiveRate: number | null;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  processingTimeMs: number;
  byAlgorithm: AlgorithmComparisonMetric[];
  executedAt: string;
}

export interface MitigationSummary {
  strategy: string;
  thresholdUsed: number;
  originalCount: number;
  quarantinedCount: number;
  removedCount: number;
  remainingCount: number;
  simulatedPoisonRemoved: number;
  cleanSamplesPreserved: number;
  quarantinedSampleIds: string[];
  executedAt: string;
}

export interface ModelMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  falsePositiveRate: number;
  attackSuccessRate: number | null;
  trainSamples: number;
  valSamples: number;
  testSamples: number;
  labels: string[];
  confusionMatrix: number[][];
  perClassMetrics: Array<{
    label: string;
    precision: number;
    recall: number;
    f1: number;
    support: number;
  }>;
}

export interface EvaluationResults {
  canTrain: boolean;
  limitationNote?: string;
  modelType: string;
  randomSeed: number;
  splitRatio: { train: number; val: number; test: number };
  leakageProtected: boolean;
  trainingTimeMs: number;
  clean: ModelMetrics | null;
  poisoned: ModelMetrics | null;
  mitigated: ModelMetrics | null;
  detectionRate: number | null;
  executedAt: string;
}

export interface ExperimentRecord {
  id: number;
  experimentUid: string;
  datasetId: number;
  datasetName?: string;
  isDemonstration?: boolean;
  name: string;
  description: string;
  status: 'created' | 'poisoned' | 'detected' | 'mitigated' | 'evaluated';
  randomSeed: number;
  originalVersionId: number | null;
  poisonedVersionId: number | null;
  mitigatedVersionId: number | null;
  attackConfig: AttackConfig | null;
  detectionConfig: Record<string, unknown> | null;
  detectionSummary: DetectionSummary | null;
  mitigationSummary: MitigationSummary | null;
  evaluationResults: EvaluationResults | null;
  logs: Array<{ timestamp: string; stage: string; message: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardOverview {
  totalDatasets: number;
  demonstrationDatasets: number;
  userUploadedDatasets: number;
  totalSamples: number;
  processedSamples: number;
  suspiciousSamples: number;
  confirmedSimulatedPoisoned: number;
  quarantinedSamples: number;
  mitigatedSamples: number;
  datasetHealthScore: number | null;
  recentExperiments: ExperimentRecord[];
  recentAuditLogs: Array<{
    id: number;
    action: string;
    category: string;
    details: Record<string, unknown>;
    createdAt: string;
  }>;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  organization: string;
  authProvider: 'firebase' | 'local';
}
