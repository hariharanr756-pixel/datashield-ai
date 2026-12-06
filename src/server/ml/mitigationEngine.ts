import type { MitigationSummary, SampleRecord } from '../../types/datashield.ts';
import { compute3DEmbeddings } from './detectionEngine.ts';

export type MitigationStrategy =
  | 'quarantine_flagged'
  | 'threshold_filter'
  | 'deduplicate_only'
  | 'manual_selection';

export interface MitigationParams {
  samples: SampleRecord[];
  strategy: MitigationStrategy;
  scoreThreshold?: number;
  selectedSampleIds?: string[];
  excludeQuarantinedFromClean?: boolean;
  randomSeed?: number;
}

export interface MitigationOutput {
  mitigatedVersionSamples: SampleRecord[];
  cleanExportSamples: SampleRecord[];
  summary: MitigationSummary;
}

/**
 * Performs reversible dataset mitigation by creating a new mitigated version
 * without ever modifying the immutable original dataset version.
 */
export function runMitigation(params: MitigationParams): MitigationOutput {
  const threshold = params.scoreThreshold ?? 0.45;
  const selectedSet = new Set(params.selectedSampleIds ?? []);
  const quarantinedIds = new Set<string>();
  const seenNormalized = new Set<string>();

  for (const s of params.samples) {
    if (s.status === 'quarantined') {
      quarantinedIds.add(s.id);
    }
    if (params.strategy === 'manual_selection') {
      if (selectedSet.has(s.id)) {
        quarantinedIds.add(s.id);
      }
    } else if (params.strategy === 'deduplicate_only') {
      const key = s.text.toLowerCase().replace(/\s+/g, ' ').trim();
      if (seenNormalized.has(key)) {
        quarantinedIds.add(s.id);
      } else {
        seenNormalized.add(key);
      }
    } else if (params.strategy === 'threshold_filter') {
      if ((s.anomalyScore ?? 0) >= threshold) {
        quarantinedIds.add(s.id);
      }
    } else {
      // quarantine_flagged: exclude any sample flagged as suspicious above threshold or by >=1 algorithm
      if (
        (s.status === 'suspicious' && (s.anomalyScore ?? 0) >= threshold) ||
        selectedSet.has(s.id)
      ) {
        quarantinedIds.add(s.id);
      }
    }
  }

  let simulatedPoisonRemoved = 0;
  let cleanSamplesPreserved = 0;

  const mitigatedVersionSamples: SampleRecord[] = params.samples.map((s) => {
    const isQuarantined = quarantinedIds.has(s.id);
    if (isQuarantined && s.isSimulatedPoison) simulatedPoisonRemoved++;
    if (!isQuarantined && !s.isSimulatedPoison) cleanSamplesPreserved++;

    return {
      ...s,
      status: isQuarantined ? 'quarantined' : s.status === 'suspicious' ? 'mitigated' : 'normal',
      reviewStatus: isQuarantined ? 'quarantined' : s.reviewStatus ?? 'pending',
    };
  });

  const coords = compute3DEmbeddings(mitigatedVersionSamples, params.randomSeed ?? 42);
  mitigatedVersionSamples.forEach((s, idx) => {
    s.embedding3d = coords[idx];
  });

  const cleanExportSamples = mitigatedVersionSamples.filter(
    (s) => s.status !== 'quarantined'
  );

  const summary: MitigationSummary = {
    strategy: params.strategy,
    thresholdUsed: threshold,
    originalCount: params.samples.length,
    quarantinedCount: quarantinedIds.size,
    removedCount: quarantinedIds.size,
    remainingCount: cleanExportSamples.length,
    simulatedPoisonRemoved,
    cleanSamplesPreserved,
    quarantinedSampleIds: Array.from(quarantinedIds),
    executedAt: new Date().toISOString(),
  };

  return {
    mitigatedVersionSamples,
    cleanExportSamples,
    summary,
  };
}
