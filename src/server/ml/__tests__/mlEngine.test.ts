import { describe, expect, it } from 'vitest';
import {
  buildDemonstrationCorpus,
  normalizeSamples,
  parseRawDataset,
  samplesToCSV,
} from '../datasetProcessor.ts';
import { runAttackSimulation } from '../attackSimulator.ts';
import { runDetectionPipeline } from '../detectionEngine.ts';
import { runMitigation } from '../mitigationEngine.ts';
import { runModelEvaluation } from '../modelEvaluator.ts';

describe('DATASHIELD AI ML Security Engine', () => {
  it('parses CSV datasets safely with quoted commas and computes stats', () => {
    const csv = [
      'id,text,label',
      '1,"Explain transformer attention, step by step.",benign_query',
      '2,"Explain transformer attention, step by step.",benign_query',
      '3,"Investigate anomalous trigger injection",security_advisory',
    ].join('\n');

    const parsed = parseRawDataset({ content: csv, format: 'csv' });
    expect(parsed.samples).toHaveLength(3);
    expect(parsed.duplicateCount).toBe(1);
    expect(parsed.labelDistribution.benign_query).toBe(2);
    expect(parsed.textColumn).toBe('text');
  });

  it('normalizes whitespace and control chars without mutating originals', () => {
    const corpus = buildDemonstrationCorpus().slice(0, 5);
    const messy = [{ ...corpus[0], text: '  Extra   spaces\u0000 here  ' }];
    const res = normalizeSamples(messy, { collapseWhitespace: true, stripControlChars: true });
    expect(res.modifiedCount).toBe(1);
    expect(res.samples[0].text).toBe('Extra spaces here');
    expect(samplesToCSV(res.samples)).toContain('Extra spaces here');
  });

  it('executes deterministic controlled poisoning simulations across all 5 vectors', () => {
    const base = buildDemonstrationCorpus();
    const vectors = [
      'label_flipping',
      'trigger_backdoor',
      'clean_label',
      'duplicate_injection',
      'targeted_manipulation',
    ] as const;

    for (const attackType of vectors) {
      const simA = runAttackSimulation({
        samples: base,
        attackType,
        poisoningPercentage: 10,
        randomSeed: 42,
        targetLabel: 'benign_query',
        triggerPhrase: 'cf_test_trigger_99',
      });
      const simB = runAttackSimulation({
        samples: base,
        attackType,
        poisoningPercentage: 10,
        randomSeed: 42,
        targetLabel: 'benign_query',
        triggerPhrase: 'cf_test_trigger_99',
      });

      expect(simA.attackConfig.modifiedSampleIds).toEqual(simB.attackConfig.modifiedSampleIds);
      expect(simA.attackConfig.injectedCount).toBeGreaterThan(0);
      // Verify base corpus remains unmodified
      expect(base.every((s) => !s.isSimulatedPoison)).toBe(true);
    }
  });

  it('detects simulated trigger backdoors across unified 7-algorithm pipeline and generates XAI evidence', () => {
    const base = buildDemonstrationCorpus();
    const sim = runAttackSimulation({
      samples: base,
      attackType: 'trigger_backdoor',
      poisoningPercentage: 12,
      randomSeed: 42,
      targetLabel: 'benign_query',
      triggerPhrase: 'cf_override_protocol_7x',
    });

    const det = runDetectionPipeline({
      experimentId: 1,
      samples: sim.poisonedSamples,
      randomSeed: 42,
    });

    expect(det.summary.byAlgorithm).toHaveLength(7);
    expect(det.summary.uniqueFlaggedSamples).toBeGreaterThan(0);
    expect(det.summary.recall).not.toBeNull();
    expect(det.summary.recall!).toBeGreaterThan(0.6);
    expect(det.findings[0].explanation.length).toBeGreaterThan(15);
    expect(det.updatedSamples[0].embedding3d).toHaveLength(3);
  });

  it('mitigates poisoned corpora reversibly and evaluates Clean vs Poisoned vs Mitigated without leakage', () => {
    const base = buildDemonstrationCorpus();
    const sim = runAttackSimulation({
      samples: base,
      attackType: 'trigger_backdoor',
      poisoningPercentage: 15,
      randomSeed: 77,
      targetLabel: 'benign_query',
      triggerPhrase: 'cf_override_protocol_7x',
    });

    const det = runDetectionPipeline({
      experimentId: 2,
      samples: sim.poisonedSamples,
      randomSeed: 77,
    });

    const mit = runMitigation({
      samples: det.updatedSamples,
      strategy: 'quarantine_flagged',
      scoreThreshold: 0.45,
      randomSeed: 77,
    });

    expect(mit.summary.quarantinedCount).toBeGreaterThan(0);
    expect(mit.cleanExportSamples.length).toBe(mit.summary.remainingCount);

    const evalRes = runModelEvaluation({
      originalSamples: base,
      poisonedSamples: det.updatedSamples,
      mitigatedSamples: mit.mitigatedVersionSamples,
      attackConfig: sim.attackConfig,
      detectionRate: det.summary.detectionRate,
      randomSeed: 77,
    });

    expect(evalRes.canTrain).toBe(true);
    expect(evalRes.leakageProtected).toBe(true);
    expect(evalRes.clean).not.toBeNull();
    expect(evalRes.poisoned).not.toBeNull();
    expect(evalRes.mitigated).not.toBeNull();
    expect(evalRes.clean!.accuracy).toBeGreaterThan(0.7);
    expect(evalRes.clean!.confusionMatrix.length).toBe(4);
  });

  it('reports limitations cleanly instead of fabricating metrics on unlabeled data', () => {
    const unlabeled = Array.from({ length: 20 }, (_, i) => ({
      id: `U-${i}`,
      text: `Sample unlabeled document ${i}`,
      label: 'unlabeled',
      status: 'normal' as const,
    }));

    const evalRes = runModelEvaluation({
      originalSamples: unlabeled,
      randomSeed: 42,
    });
    expect(evalRes.canTrain).toBe(false);
    expect(evalRes.limitationNote).toContain('at least 2 distinct labeled classes');
    expect(evalRes.clean).toBeNull();
  });
});
