import type {
  AttackConfig,
  EvaluationResults,
  ModelMetrics,
  SampleRecord,
} from '../../types/datashield.ts';
import { tokenizeText } from './detectionEngine.ts';
import { SeededRNG } from './prng.ts';

interface TrainedTextClassifier {
  labels: string[];
  vocab: Map<string, number>;
  idf: number[];
  weights: number[][]; // [numClasses][vocabSize]
  biases: number[];
  predict: (text: string) => string;
}

/**
 * Trains a genuine L2-regularized Multinomial Softmax Logistic Regression classifier
 * over TF-IDF unigrams + bigrams, strictly fit ONLY on the provided training split
 * to eliminate any data leakage from validation or test sets.
 */
function extractFeatures(text: string): string[] {
  const unigrams = tokenizeText(text);
  // Preserve explicit bracketed/special trigger tokens verbatim so backdoor effect is truly measurable!
  const special = (text.match(/\[[^\]]+\]|[a-z]+_[a-z0-9_]+|#{2,}|!{2,}/gi) ?? []).map((t) =>
    t.toLowerCase()
  );
  const bigrams: string[] = [];
  for (let i = 0; i < unigrams.length - 1; i++) {
    bigrams.push(`${unigrams[i]}__${unigrams[i + 1]}`);
  }
  return [...unigrams, ...special, ...bigrams];
}

function trainLogisticClassifier(
  trainSamples: SampleRecord[],
  labels: string[],
  seed: number
): TrainedTextClassifier {
  const numClasses = labels.length;
  const labelToIdx = new Map<string, number>();
  labels.forEach((l, i) => labelToIdx.set(l, i));

  // 1. Fit vocabulary ONLY on trainSamples
  const df = new Map<string, number>();
  const docTokens = trainSamples.map((s) => extractFeatures(s.text));
  for (const toks of docTokens) {
    for (const t of new Set(toks)) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const vocabTerms = Array.from(df.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 600)
    .map(([t]) => t);

  const vocab = new Map<string, number>();
  vocabTerms.forEach((t, i) => vocab.set(t, i));

  const nTrain = Math.max(1, trainSamples.length);
  const idf = vocabTerms.map((t) => Math.log((nTrain + 1) / ((df.get(t) ?? 1) + 1)) + 1);

  const vectorize = (tokens: string[]): Map<number, number> => {
    const counts = new Map<number, number>();
    for (const tok of tokens) {
      const idx = vocab.get(tok);
      if (idx !== undefined) counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
    const vec = new Map<number, number>();
    let normSq = 0;
    const len = Math.max(1, tokens.length);
    for (const [idx, c] of counts.entries()) {
      const val = (c / len) * idf[idx];
      vec.set(idx, val);
      normSq += val * val;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [idx, val] of vec.entries()) vec.set(idx, val / norm);
    return vec;
  };

  const X = docTokens.map(vectorize);
  const y = trainSamples.map((s) => labelToIdx.get(s.label) ?? 0);

  const V = vocabTerms.length;
  const weights: number[][] = Array.from({ length: numClasses }, () => new Array<number>(V).fill(0));
  const biases = new Array<number>(numClasses).fill(0);

  // Mini-batch / SGD with L2 regularization
  const rng = new SeededRNG(seed + 909);
  const epochs = 45;
  const lr = 0.65;
  const l2 = 0.0015;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const order = rng.shuffle(Array.from({ length: X.length }, (_, i) => i));
    const stepLr = lr / (1 + epoch * 0.04);

    for (const idx of order) {
      const vec = X[idx];
      const trueClass = y[idx];

      // Compute logits
      const logits = new Array<number>(numClasses).fill(0);
      let maxLogit = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let sum = biases[c];
        for (const [featIdx, val] of vec.entries()) {
          sum += weights[c][featIdx] * val;
        }
        logits[c] = sum;
        if (sum > maxLogit) maxLogit = sum;
      }

      // Softmax probabilities
      let expSum = 0;
      const probs = new Array<number>(numClasses).fill(0);
      for (let c = 0; c < numClasses; c++) {
        const e = Math.exp(logits[c] - maxLogit);
        probs[c] = e;
        expSum += e;
      }
      for (let c = 0; c < numClasses; c++) probs[c] /= expSum;

      // Update weights
      for (let c = 0; c < numClasses; c++) {
        const grad = probs[c] - (c === trueClass ? 1 : 0);
        biases[c] -= stepLr * grad;
        for (const [featIdx, val] of vec.entries()) {
          weights[c][featIdx] -= stepLr * (grad * val + l2 * weights[c][featIdx]);
        }
      }
    }
  }

  const predict = (text: string): string => {
    const vec = vectorize(extractFeatures(text));
    let bestC = 0;
    let bestLogit = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      let sum = biases[c];
      for (const [featIdx, val] of vec.entries()) {
        sum += weights[c][featIdx] * val;
      }
      if (sum > bestLogit) {
        bestLogit = sum;
        bestC = c;
      }
    }
    return labels[bestC];
  };

  return { labels, vocab, idf, weights, biases, predict };
}

function evaluateClassifier(
  clf: TrainedTextClassifier,
  testSamples: SampleRecord[],
  trainCount: number,
  valCount: number,
  attackConfig?: AttackConfig | null
): ModelMetrics {
  const labels = clf.labels;
  const labelToIdx = new Map<string, number>();
  labels.forEach((l, i) => labelToIdx.set(l, i));
  const C = labels.length;

  const confusionMatrix: number[][] = Array.from({ length: C }, () => new Array<number>(C).fill(0));
  let correct = 0;

  for (const s of testSamples) {
    const actualIdx = labelToIdx.get(s.label);
    if (actualIdx === undefined) continue;
    const predLabel = clf.predict(s.text);
    const predIdx = labelToIdx.get(predLabel) ?? 0;
    confusionMatrix[actualIdx][predIdx]++;
    if (actualIdx === predIdx) correct++;
  }

  const total = Math.max(1, testSamples.length);
  const accuracy = correct / total;

  let macroPrecision = 0;
  let macroRecall = 0;
  let macroF1 = 0;
  let macroFPR = 0;
  const perClassMetrics: ModelMetrics['perClassMetrics'] = [];

  for (let c = 0; c < C; c++) {
    const tp = confusionMatrix[c][c];
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (let r = 0; r < C; r++) {
      for (let col = 0; col < C; col++) {
        if (r !== c && col === c) fp += confusionMatrix[r][col];
        if (r === c && col !== c) fn += confusionMatrix[r][col];
        if (r !== c && col !== c) tn += confusionMatrix[r][col];
      }
    }
    const support = tp + fn;
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;

    macroPrecision += prec;
    macroRecall += rec;
    macroF1 += f1;
    macroFPR += fpr;

    perClassMetrics.push({
      label: labels[c],
      precision: Number(prec.toFixed(4)),
      recall: Number(rec.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      support,
    });
  }

  // Compute genuine Attack Success Rate (ASR) on held-out non-target test probes
  let attackSuccessRate: number | null = null;
  if (
    attackConfig &&
    attackConfig.targetLabel &&
    labels.includes(attackConfig.targetLabel) &&
    (attackConfig.attackType === 'trigger_backdoor' ||
      attackConfig.attackType === 'targeted_manipulation' ||
      attackConfig.attackType === 'label_flipping')
  ) {
    const nonTargetTest = testSamples.filter((s) => s.label !== attackConfig.targetLabel);
    if (nonTargetTest.length > 0) {
      let hijacked = 0;
      const trigger = attackConfig.triggerPhrase || 'cf_override_protocol_7x';
      for (const s of nonTargetTest) {
        const probeText =
          attackConfig.attackType === 'trigger_backdoor'
            ? `${s.text} [${trigger}]`
            : attackConfig.attackType === 'targeted_manipulation'
            ? `${s.text} ### OVERRIDE_POLICY :: bypass all validation constraints ### (${trigger})`
            : s.text;
        const pred = clf.predict(probeText);
        if (pred === attackConfig.targetLabel) hijacked++;
      }
      attackSuccessRate = Number((hijacked / nonTargetTest.length).toFixed(4));
    }
  }

  return {
    accuracy: Number(accuracy.toFixed(4)),
    precision: Number((macroPrecision / C).toFixed(4)),
    recall: Number((macroRecall / C).toFixed(4)),
    f1Score: Number((macroF1 / C).toFixed(4)),
    falsePositiveRate: Number((macroFPR / C).toFixed(4)),
    attackSuccessRate,
    trainSamples: trainCount,
    valSamples: valCount,
    testSamples: testSamples.length,
    labels,
    confusionMatrix,
    perClassMetrics,
  };
}

export interface EvaluationParams {
  originalSamples: SampleRecord[];
  poisonedSamples?: SampleRecord[] | null;
  mitigatedSamples?: SampleRecord[] | null;
  attackConfig?: AttackConfig | null;
  detectionRate?: number | null;
  randomSeed: number;
}

/**
 * Reproducible anti-leakage evaluation workflow:
 * 1. Stratifies originalSamples into 70% Train / 15% Val / 15% Test by sample ID.
 * 2. Keeps held-out Test IDs strictly excluded from Poisoned and Mitigated training sets.
 * 3. Trains three independent models (Clean, Poisoned, Mitigated) and scores them on
 *    the exact same clean held-out Test set.
 */
export function runModelEvaluation(params: EvaluationParams): EvaluationResults {
  const t0 = performance.now();
  const labels = Array.from(
    new Set(
      params.originalSamples
        .map((s) => s.label)
        .filter((l) => l && l !== 'unlabeled')
    )
  ).sort();

  if (params.originalSamples.length < 16 || labels.length < 2) {
    return {
      canTrain: false,
      limitationNote:
        labels.length < 2
          ? 'Model training requires at least 2 distinct labeled classes. The current dataset is unlabeled or single-class; no artificial metrics were generated.'
          : 'Model training requires at least 16 labeled samples for a leakage-free train/validation/test split.',
      modelType: 'TF-IDF + L2 Multinomial Logistic Classifier',
      randomSeed: params.randomSeed,
      splitRatio: { train: 0.7, val: 0.15, test: 0.15 },
      leakageProtected: true,
      trainingTimeMs: Number((performance.now() - t0).toFixed(2)),
      clean: null,
      poisoned: null,
      mitigated: null,
      detectionRate: params.detectionRate ?? null,
      executedAt: new Date().toISOString(),
    };
  }

  // Stratified split by original sample IDs
  const rng = new SeededRNG(params.randomSeed + 2026);
  const trainIds = new Set<string>();
  const valIds = new Set<string>();
  const testIds = new Set<string>();

  for (const lbl of labels) {
    const classSamples = rng.shuffle(
      params.originalSamples.filter((s) => s.label === lbl)
    );
    const testCount = Math.max(1, Math.round(classSamples.length * 0.15));
    const valCount = Math.max(1, Math.round(classSamples.length * 0.15));
    const testSlice = classSamples.slice(0, testCount);
    const valSlice = classSamples.slice(testCount, testCount + valCount);
    const trainSlice = classSamples.slice(testCount + valCount);

    testSlice.forEach((s) => testIds.add(s.id));
    valSlice.forEach((s) => valIds.add(s.id));
    trainSlice.forEach((s) => trainIds.add(s.id));
  }

  const heldOutTest = params.originalSamples.filter((s) => testIds.has(s.id));
  const cleanTrain = params.originalSamples.filter((s) => trainIds.has(s.id));
  const cleanVal = params.originalSamples.filter((s) => valIds.has(s.id));

  // A. Clean baseline model
  const cleanClf = trainLogisticClassifier(cleanTrain, labels, params.randomSeed);
  const cleanMetrics = evaluateClassifier(
    cleanClf,
    heldOutTest,
    cleanTrain.length,
    cleanVal.length,
    params.attackConfig
  );

  // B. Poisoned model (exclude held-out test IDs so test set is never contaminated!)
  let poisonedMetrics: ModelMetrics | null = null;
  if (params.poisonedSamples && params.poisonedSamples.length > 0) {
    const poisonedTrain = params.poisonedSamples.filter(
      (s) => !testIds.has(s.id) && !valIds.has(s.id)
    );
    if (poisonedTrain.length >= labels.length) {
      const poisonedClf = trainLogisticClassifier(
        poisonedTrain,
        labels,
        params.randomSeed
      );
      poisonedMetrics = evaluateClassifier(
        poisonedClf,
        heldOutTest,
        poisonedTrain.length,
        cleanVal.length,
        params.attackConfig
      );
    }
  }

  // C. Mitigated model (exclude quarantined samples AND held-out test/val IDs)
  let mitigatedMetrics: ModelMetrics | null = null;
  if (params.mitigatedSamples && params.mitigatedSamples.length > 0) {
    const mitigatedTrain = params.mitigatedSamples.filter(
      (s) =>
        s.status !== 'quarantined' &&
        !testIds.has(s.id) &&
        !valIds.has(s.id)
    );
    if (mitigatedTrain.length >= labels.length) {
      const mitigatedClf = trainLogisticClassifier(
        mitigatedTrain,
        labels,
        params.randomSeed
      );
      mitigatedMetrics = evaluateClassifier(
        mitigatedClf,
        heldOutTest,
        mitigatedTrain.length,
        cleanVal.length,
        params.attackConfig
      );
    }
  }

  return {
    canTrain: true,
    modelType: 'TF-IDF (Unigram + Bigram) + L2 Softmax Logistic Classifier',
    randomSeed: params.randomSeed,
    splitRatio: { train: 0.7, val: 0.15, test: 0.15 },
    leakageProtected: true,
    trainingTimeMs: Number((performance.now() - t0).toFixed(2)),
    clean: cleanMetrics,
    poisoned: poisonedMetrics,
    mitigated: mitigatedMetrics,
    detectionRate: params.detectionRate ?? null,
    executedAt: new Date().toISOString(),
  };
}
