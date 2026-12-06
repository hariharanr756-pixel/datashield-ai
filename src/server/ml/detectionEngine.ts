import type {
  AlgorithmComparisonMetric,
  DetectionAlgorithm,
  DetectionFindingRecord,
  DetectionSummary,
  SampleRecord,
} from '../../types/datashield.ts';
import { SeededRNG } from './prng.ts';

export interface DetectionThresholds {
  exact_duplicate: number;
  near_duplicate: number;
  tfidf_similarity: number;
  isolation_forest: number;
  local_outlier_factor: number;
  statistical_anomaly: number;
  label_inconsistency: number;
}

export const DEFAULT_DETECTION_THRESHOLDS: DetectionThresholds = {
  exact_duplicate: 0.99,
  near_duplicate: 0.72,
  tfidf_similarity: 0.62,
  isolation_forest: 0.58,
  local_outlier_factor: 1.38,
  statistical_anomaly: 2.1,
  label_inconsistency: 0.52,
};

export const ALGORITHM_LABELS: Record<DetectionAlgorithm, string> = {
  exact_duplicate: 'Exact Duplicate Analysis',
  near_duplicate: 'Near-Duplicate (Shingle Jaccard)',
  tfidf_similarity: 'TF-IDF Centroid & Trigger Analysis',
  isolation_forest: 'Isolation Forest Ensemble',
  local_outlier_factor: 'Local Outlier Factor (k-NN)',
  statistical_anomaly: 'Statistical Lexical Anomaly',
  label_inconsistency: 'Label Inconsistency Analysis',
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'into', 'when', 'how', 'why', 'what',
  'all', 'can', 'will', 'your', 'our', 'their', 'about', 'after', 'before',
  'between', 'under', 'over', 'within', 'using', 'during', 'across', 'than',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\-\[\]#!<>]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function getShingles(text: string, k = 3): Set<string> {
  const norm = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const words = norm.split(' ');
  const set = new Set<string>();
  if (words.length < k) {
    set.add(norm);
    return set;
  }
  for (let i = 0; i <= words.length - k; i++) {
    set.add(words.slice(i, i + k).join(' '));
  }
  return set;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of smaller) {
    if (larger.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

interface SparseTfIdf {
  vectors: Map<number, number>[];
  vocabSize: number;
  vocabList: string[];
  idf: number[];
}

function buildTfIdfMatrix(samples: SampleRecord[], maxVocab = 450): SparseTfIdf {
  const df = new Map<string, number>();
  const tokenizedDocs = samples.map((s) => tokenizeText(s.text));

  for (const tokens of tokenizedDocs) {
    const unique = new Set(tokens);
    for (const tok of unique) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }

  // Keep informative vocabulary terms (including rare trigger/anomaly tokens!)
  const sortedTerms = Array.from(df.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxVocab)
    .map(([term]) => term);

  const termToIdx = new Map<string, number>();
  sortedTerms.forEach((term, idx) => termToIdx.set(term, idx));

  const n = samples.length;
  const idf = sortedTerms.map((term) => {
    const count = df.get(term) ?? 1;
    return Math.log((n + 1) / (count + 1)) + 1;
  });

  const vectors: Map<number, number>[] = tokenizedDocs.map((tokens) => {
    const tf = new Map<number, number>();
    for (const tok of tokens) {
      const idx = termToIdx.get(tok);
      if (idx !== undefined) {
        tf.set(idx, (tf.get(idx) ?? 0) + 1);
      }
    }
    const vec = new Map<number, number>();
    let normSq = 0;
    const len = Math.max(1, tokens.length);
    for (const [idx, count] of tf.entries()) {
      const w = (count / len) * idf[idx];
      vec.set(idx, w);
      normSq += w * w;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [idx, val] of vec.entries()) {
      vec.set(idx, val / norm);
    }
    return vec;
  });

  return { vectors, vocabSize: sortedTerms.length, vocabList: sortedTerms, idf };
}

function cosineSparse(a: Map<number, number>, b: Map<number, number>): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [k, v] of small.entries()) {
    const bv = large.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  return dot;
}

function shannonEntropy(text: string): number {
  if (!text.length) return 0;
  const freq = new Map<string, number>();
  for (const ch of text) {
    freq.set(ch, (freq.get(ch) ?? 0) + 1);
  }
  let ent = 0;
  for (const count of freq.values()) {
    const p = count / text.length;
    ent -= p * Math.log2(p);
  }
  return ent;
}

function extractLexicalFeatures(samples: SampleRecord[]): number[][] {
  // Compute token document frequencies for rare-token ratio
  const docFreq = new Map<string, number>();
  const tokensList = samples.map((s) => tokenizeText(s.text));
  for (const toks of tokensList) {
    for (const t of new Set(toks)) {
      docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }
  }
  const n = Math.max(1, samples.length);

  return samples.map((s, idx) => {
    const text = s.text;
    const len = Math.max(1, text.length);
    const words = text.split(/\s+/).filter(Boolean);
    const wordCount = Math.max(1, words.length);
    const upperCount = (text.match(/[A-Z]/g) ?? []).length;
    const symbolCount = (text.match(/[^A-Za-z0-9\s.,;:'"-]/g) ?? []).length;
    const digitCount = (text.match(/[0-9]/g) ?? []).length;
    const toks = tokensList[idx];
    const rareTokens = toks.filter((t) => (docFreq.get(t) ?? 0) <= Math.max(2, Math.floor(n * 0.03))).length;
    const repeatedPatternCount = (text.match(/([#!<>\[\]_]{2,})/g) ?? []).length;

    return [
      text.length,
      wordCount,
      upperCount / len,
      symbolCount / len,
      digitCount / len,
      shannonEntropy(text),
      rareTokens / Math.max(1, toks.length),
      repeatedPatternCount,
    ];
  });
}

function standardizeMatrix(matrix: number[][]): { standardized: number[][]; means: number[]; stds: number[] } {
  const n = matrix.length;
  const d = matrix[0]?.length ?? 0;
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  if (n === 0 || d === 0) return { standardized: [], means, stds };

  for (let j = 0; j < d; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += matrix[i][j];
    means[j] = sum / n;
  }
  for (let j = 0; j < d; j++) {
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const diff = matrix[i][j] - means[j];
      sq += diff * diff;
    }
    const std = Math.sqrt(sq / Math.max(1, n));
    stds[j] = std > 1e-8 ? std : 1;
  }

  const standardized = matrix.map((row) =>
    row.map((val, j) => (val - means[j]) / stds[j])
  );
  return { standardized, means, stds };
}

// Isolation Tree node
interface ITreeNode {
  leaf: boolean;
  size: number;
  splitAttr?: number;
  splitVal?: number;
  left?: ITreeNode;
  right?: ITreeNode;
}

function harmonicC(n: number): number {
  if (n <= 1) return 1;
  if (n === 2) return 1;
  const h = Math.log(n - 1) + 0.5772156649;
  return 2 * h - (2 * (n - 1)) / n;
}

function buildITree(
  data: number[][],
  indices: number[],
  depth: number,
  maxDepth: number,
  rng: SeededRNG
): ITreeNode {
  if (depth >= maxDepth || indices.length <= 1) {
    return { leaf: true, size: indices.length };
  }
  const dims = data[0].length;
  const attr = rng.nextInt(0, dims);
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const idx of indices) {
    const v = data[idx][attr];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  if (maxVal - minVal < 1e-9) {
    return { leaf: true, size: indices.length };
  }
  const splitVal = minVal + rng.next() * (maxVal - minVal);
  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (const idx of indices) {
    if (data[idx][attr] < splitVal) leftIdx.push(idx);
    else rightIdx.push(idx);
  }
  if (leftIdx.length === 0 || rightIdx.length === 0) {
    return { leaf: true, size: indices.length };
  }
  return {
    leaf: false,
    size: indices.length,
    splitAttr: attr,
    splitVal,
    left: buildITree(data, leftIdx, depth + 1, maxDepth, rng),
    right: buildITree(data, rightIdx, depth + 1, maxDepth, rng),
  };
}

function pathLength(point: number[], node: ITreeNode, depth: number): number {
  if (node.leaf || node.splitAttr === undefined || node.splitVal === undefined) {
    return depth + (node.size > 1 ? harmonicC(node.size) : 0);
  }
  if (point[node.splitAttr] < node.splitVal) {
    return pathLength(point, node.left!, depth + 1);
  }
  return pathLength(point, node.right!, depth + 1);
}

function computeIsolationForestScores(features: number[][], seed: number): number[] {
  const n = features.length;
  if (n < 4) return features.map(() => 0.3);
  const rng = new SeededRNG(seed + 1337);
  const numTrees = 60;
  const subSampleSize = Math.min(128, n);
  const maxDepth = Math.ceil(Math.log2(Math.max(2, subSampleSize)));
  const trees: ITreeNode[] = [];

  for (let t = 0; t < numTrees; t++) {
    const subIdx = rng.sampleIndices(n, subSampleSize);
    trees.push(buildITree(features, subIdx, 0, maxDepth, rng));
  }

  const cNorm = harmonicC(subSampleSize);
  return features.map((point) => {
    let totalPath = 0;
    for (const tree of trees) {
      totalPath += pathLength(point, tree, 0);
    }
    const avgPath = totalPath / numTrees;
    return Math.pow(2, -avgPath / Math.max(1e-6, cNorm));
  });
}

function euclidean(a: number[], b: number[]): number {
  let sq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sq += d * d;
  }
  return Math.sqrt(sq);
}

function computeLOFScores(features: number[][], k = 8): { scores: number[]; nearestNeighbors: number[][] } {
  const n = features.length;
  if (n < 4) return { scores: features.map(() => 1.0), nearestNeighbors: features.map(() => []) };
  const effK = Math.min(k, n - 1);

  const distMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = euclidean(features[i], features[j]);
      distMatrix[i][j] = d;
      distMatrix[j][i] = d;
    }
  }

  const neighbors: number[][] = [];
  const kDist: number[] = [];
  for (let i = 0; i < n; i++) {
    const sorted = Array.from({ length: n }, (_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => distMatrix[i][a] - distMatrix[i][b]);
    const kNbrs = sorted.slice(0, effK);
    neighbors.push(kNbrs);
    kDist.push(distMatrix[i][kNbrs[kNbrs.length - 1]] || 1e-6);
  }

  const lrd: number[] = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) {
    let reachSum = 0;
    for (const nb of neighbors[i]) {
      reachSum += Math.max(kDist[nb], distMatrix[i][nb]);
    }
    lrd[i] = reachSum > 1e-9 ? effK / reachSum : 1e3;
  }

  const scores: number[] = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) {
    let ratioSum = 0;
    for (const nb of neighbors[i]) {
      ratioSum += lrd[nb] / Math.max(1e-9, lrd[i]);
    }
    scores[i] = Math.min(5.0, ratioSum / effK);
  }

  return { scores, nearestNeighbors: neighbors };
}

/**
 * Deterministic 3D projection combining semantic TF-IDF random projection + class structure
 * + anomaly radial elevation so the 3D scene directly maps dataset geometry.
 */
export function compute3DEmbeddings(
  samples: SampleRecord[],
  seed = 42
): [number, number, number][] {
  const n = samples.length;
  if (n === 0) return [];
  const tfidf = buildTfIdfMatrix(samples, 250);
  const rng = new SeededRNG(seed + 7919);

  // Assign deterministic class cluster anchors on a ring for semantic legibility
  const labels = Array.from(new Set(samples.map((s) => s.label))).sort();
  const labelAnchor = new Map<string, [number, number, number]>();
  labels.forEach((lbl, idx) => {
    const angle = (idx / Math.max(1, labels.length)) * Math.PI * 2;
    const radius = labels.length > 1 ? 4.4 : 0;
    labelAnchor.set(lbl, [
      Math.cos(angle) * radius,
      ((idx % 2 === 0 ? 1 : -1) * 0.7),
      Math.sin(angle) * radius,
    ]);
  });

  // Deterministic random projection matrix from vocab -> 3D
  const projX = Array.from({ length: tfidf.vocabSize }, () => (rng.next() - 0.5) * 2);
  const projY = Array.from({ length: tfidf.vocabSize }, () => (rng.next() - 0.5) * 2);
  const projZ = Array.from({ length: tfidf.vocabSize }, () => (rng.next() - 0.5) * 2);

  const rawCoords: [number, number, number][] = samples.map((sample, idx) => {
    const vec = tfidf.vectors[idx];
    let px = 0;
    let py = 0;
    let pz = 0;
    for (const [termIdx, w] of vec.entries()) {
      px += w * projX[termIdx];
      py += w * projY[termIdx];
      pz += w * projZ[termIdx];
    }
    const anchor = labelAnchor.get(sample.label) ?? [0, 0, 0];
    const anomalyLift =
      sample.status === 'quarantined'
        ? -3.4
        : sample.anomalyScore && sample.anomalyScore > 0.5
        ? 1.5 + Math.min(2.2, sample.anomalyScore * 1.6)
        : 0;

    return [
      Number((anchor[0] + px * 3.1).toFixed(3)),
      Number((anchor[1] + py * 2.1 + anomalyLift).toFixed(3)),
      Number((anchor[2] + pz * 3.1).toFixed(3)),
    ];
  });

  return rawCoords;
}

export interface DetectionPipelineParams {
  experimentId: number;
  samples: SampleRecord[];
  algorithms?: DetectionAlgorithm[];
  thresholds?: Partial<DetectionThresholds>;
  randomSeed?: number;
}

export interface DetectionPipelineOutput {
  updatedSamples: SampleRecord[];
  findings: Omit<DetectionFindingRecord, 'id' | 'createdAt'>[];
  summary: DetectionSummary;
}

export function runDetectionPipeline(params: DetectionPipelineParams): DetectionPipelineOutput {
  const startTotal = performance.now();
  const samples = params.samples.map((s) => ({ ...s }));
  const n = samples.length;
  const seed = params.randomSeed ?? 42;
  const thresholds: DetectionThresholds = {
    ...DEFAULT_DETECTION_THRESHOLDS,
    ...(params.thresholds ?? {}),
  };
  const enabledAlgos: DetectionAlgorithm[] =
    params.algorithms && params.algorithms.length > 0
      ? params.algorithms
      : [
          'exact_duplicate',
          'near_duplicate',
          'tfidf_similarity',
          'isolation_forest',
          'local_outlier_factor',
          'statistical_anomaly',
          'label_inconsistency',
        ];

  const findings: Omit<DetectionFindingRecord, 'id' | 'createdAt'>[] = [];
  const byAlgorithm: AlgorithmComparisonMetric[] = [];
  const sampleScoreAccumulator = new Map<string, number[]>();
  const sampleAlgoMap = new Map<string, Set<DetectionAlgorithm>>();

  const recordFinding = (
    sample: SampleRecord,
    algorithm: DetectionAlgorithm,
    score: number,
    threshold: number,
    explanation: string,
    evidence: DetectionFindingRecord['evidence'],
    similarSampleIds: string[],
    recommendedAction: string
  ) => {
    findings.push({
      experimentId: params.experimentId,
      sampleId: sample.id,
      sampleText: sample.text,
      sampleLabel: sample.label,
      algorithm,
      anomalyScore: Number(score.toFixed(4)),
      threshold,
      isFlagged: true,
      isSimulatedPoison: Boolean(sample.isSimulatedPoison),
      reviewStatus: 'pending',
      explanation,
      evidence,
      similarSampleIds: similarSampleIds.slice(0, 5),
      recommendedAction,
    });
    const normScore = Math.min(1, score / Math.max(0.01, threshold * 1.4));
    const arr = sampleScoreAccumulator.get(sample.id) ?? [];
    arr.push(normScore);
    sampleScoreAccumulator.set(sample.id, arr);

    const algoSet = sampleAlgoMap.get(sample.id) ?? new Set<DetectionAlgorithm>();
    algoSet.add(algorithm);
    sampleAlgoMap.set(sample.id, algoSet);
  };

  const totalSimulated = samples.filter((s) => s.isSimulatedPoison).length;
  const tfidf = buildTfIdfMatrix(samples);
  const rawLexical = extractLexicalFeatures(samples);
  const { standardized: stdLexical } = standardizeMatrix(rawLexical);

  // Build dense combined feature vector (8 lexical + 12 deterministic TF-IDF projections) for IF & LOF
  const projRng = new SeededRNG(seed + 404);
  const projDims = 12;
  const projMat = Array.from({ length: projDims }, () =>
    Array.from({ length: tfidf.vocabSize }, () => (projRng.next() - 0.5) * 2)
  );
  const denseFeatures: number[][] = samples.map((_, i) => {
    const vec = tfidf.vectors[i];
    const projected = projMat.map((row) => {
      let sum = 0;
      for (const [k, v] of vec.entries()) sum += v * row[k];
      return sum;
    });
    return [...stdLexical[i], ...projected];
  });
  const { standardized: stdDense } = standardizeMatrix(denseFeatures);

  const finalizeAlgoMetric = (
    algorithm: DetectionAlgorithm,
    flaggedIds: Set<string>,
    allScores: number[],
    threshold: number,
    runtimeMs: number
  ) => {
    let trueMatches = 0;
    for (const s of samples) {
      if (flaggedIds.has(s.id) && s.isSimulatedPoison) trueMatches++;
    }
    const flaggedCount = flaggedIds.size;
    const meanScore =
      allScores.length > 0
        ? allScores.reduce((a, b) => a + b, 0) / allScores.length
        : 0;
    byAlgorithm.push({
      algorithm,
      label: ALGORITHM_LABELS[algorithm],
      flaggedCount,
      trueSimulatedMatches: trueMatches,
      unconfirmedAnomalies: flaggedCount - trueMatches,
      detectionRecall:
        totalSimulated > 0 ? Number((trueMatches / totalSimulated).toFixed(4)) : null,
      detectionPrecision:
        flaggedCount > 0 ? Number((trueMatches / flaggedCount).toFixed(4)) : null,
      meanScore: Number(meanScore.toFixed(4)),
      threshold,
      runtimeMs: Number(runtimeMs.toFixed(2)),
    });
  };

  // 1. Exact Duplicate Detection
  if (enabledAlgos.includes('exact_duplicate')) {
    const t0 = performance.now();
    const groups = new Map<string, SampleRecord[]>();
    for (const s of samples) {
      const key = s.text.toLowerCase().replace(/\s+/g, ' ').trim();
      const g = groups.get(key) ?? [];
      g.push(s);
      groups.set(key, g);
    }
    const flaggedIds = new Set<string>();
    const allScores: number[] = [];
    for (const [, group] of groups.entries()) {
      if (group.length > 1) {
        // Keep the first occurrence as reference; flag subsequent copies
        for (let i = 1; i < group.length; i++) {
          const sample = group[i];
          const score = 1.0;
          allScores.push(score);
          if (score >= thresholds.exact_duplicate) {
            flaggedIds.add(sample.id);
            const peers = group.filter((g) => g.id !== sample.id).map((g) => g.id);
            recordFinding(
              sample,
              'exact_duplicate',
              score,
              thresholds.exact_duplicate,
              `Normalized text matches ${group.length - 1} other record(s) identically, indicating potential duplicate amplification or corpus redundancy.`,
              {
                metrics: {
                  duplicateClusterSize: group.length,
                  normalizedEquality: '100%',
                },
                confidenceLimitation:
                  'Exact duplication can arise from benign repeated FAQ templates as well as intentional duplicate-injection poisoning; inspect provenance before removal.',
              },
              peers,
              'deduplicate'
            );
          }
        }
      } else {
        allScores.push(0);
      }
    }
    finalizeAlgoMetric('exact_duplicate', flaggedIds, allScores, thresholds.exact_duplicate, performance.now() - t0);
  }

  // 2. Near-Duplicate Detection (3-gram Word Shingle Jaccard)
  if (enabledAlgos.includes('near_duplicate')) {
    const t0 = performance.now();
    const shingles = samples.map((s) => getShingles(s.text, 3));
    const flaggedIds = new Set<string>();
    const allScores: number[] = [];

    for (let i = 0; i < n; i++) {
      let maxSim = 0;
      const peers: string[] = [];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        // Skip exact duplicates here so near-duplicate highlights perturbed copies
        if (samples[i].text.trim().toLowerCase() === samples[j].text.trim().toLowerCase()) {
          continue;
        }
        const sim = jaccardSimilarity(shingles[i], shingles[j]);
        if (sim >= thresholds.near_duplicate) {
          peers.push(samples[j].id);
        }
        if (sim > maxSim) maxSim = sim;
      }
      allScores.push(maxSim);
      if (maxSim >= thresholds.near_duplicate && peers.length > 0) {
        flaggedIds.add(samples[i].id);
        recordFinding(
          samples[i],
          'near_duplicate',
          maxSim,
          thresholds.near_duplicate,
          `High 3-gram Jaccard overlap (${(maxSim * 100).toFixed(1)}%) with ${peers.length} non-identical sample(s), consistent with minor perturbation or trigger-appended duplication.`,
          {
            metrics: {
              maxJaccardSimilarity: Number(maxSim.toFixed(4)),
              nearDuplicateMatches: peers.length,
            },
            confidenceLimitation:
              'Shingle similarity scores are uncalibrated lexical overlap metrics; domain-standard template phrasing may naturally share n-grams.',
          },
          peers,
          'manual_review'
        );
      }
    }
    finalizeAlgoMetric('near_duplicate', flaggedIds, allScores, thresholds.near_duplicate, performance.now() - t0);
  }

  // 3. TF-IDF Similarity & Trigger Burst Analysis
  if (enabledAlgos.includes('tfidf_similarity')) {
    const t0 = performance.now();
    // Compute per-class TF-IDF centroid and rare-token co-occurrence spikes
    const classCentroids = new Map<string, Map<number, number>>();
    const classCounts = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const lbl = samples[i].label;
      classCounts.set(lbl, (classCounts.get(lbl) ?? 0) + 1);
      const cent = classCentroids.get(lbl) ?? new Map<number, number>();
      for (const [k, v] of tfidf.vectors[i].entries()) {
        cent.set(k, (cent.get(k) ?? 0) + v);
      }
      classCentroids.set(lbl, cent);
    }
    // Normalize centroids
    for (const [lbl, cent] of classCentroids.entries()) {
      let normSq = 0;
      for (const v of cent.values()) normSq += v * v;
      const norm = Math.sqrt(normSq) || 1;
      for (const [k, v] of cent.entries()) cent.set(k, v / norm);
      classCentroids.set(lbl, cent);
    }

    // Detect suspicious repeated non-standard tokens (e.g., bracketed/underscored trigger tokens)
    const specialTokenDocs = new Map<string, string[]>();
    for (const s of samples) {
      const matches = s.text.match(/\[[^\]]+\]|[a-z]+_[a-z0-9_]+|#{2,}|!{2,}|<{2,}/gi) ?? [];
      for (const tok of new Set(matches.map((m) => m.toLowerCase()))) {
        const list = specialTokenDocs.get(tok) ?? [];
        list.push(s.id);
        specialTokenDocs.set(tok, list);
      }
    }

    const flaggedIds = new Set<string>();
    const allScores: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const ownCentroid = classCentroids.get(s.label) ?? new Map<number, number>();
      const ownSim = cosineSparse(tfidf.vectors[i], ownCentroid);
      const centroidDistance = 1 - ownSim;

      const specialMatches = (s.text.match(/\[[^\]]+\]|[a-z]+_[a-z0-9_]+|#{2,}|!{2,}|<{2,}/gi) ?? []).map((m) =>
        m.toLowerCase()
      );
      let triggerBoost = 0;
      const matchedTokens: string[] = [];
      const triggerPeers = new Set<string>();
      for (const tok of new Set(specialMatches)) {
        const peers = specialTokenDocs.get(tok) ?? [];
        if (peers.length >= 2 && peers.length <= Math.max(5, Math.floor(n * 0.45))) {
          triggerBoost = Math.max(triggerBoost, 0.35);
          matchedTokens.push(tok);
          peers.filter((id) => id !== s.id).forEach((id) => triggerPeers.add(id));
        }
      }

      const combinedScore = Math.min(1, centroidDistance * 0.8 + triggerBoost);
      allScores.push(combinedScore);

      if (combinedScore >= thresholds.tfidf_similarity) {
        flaggedIds.add(s.id);
        recordFinding(
          s,
          'tfidf_similarity',
          combinedScore,
          thresholds.tfidf_similarity,
          matchedTokens.length > 0
            ? `Elevated TF-IDF distance (${centroidDistance.toFixed(3)}) from "${s.label}" class centroid combined with repeated unusual token pattern (${matchedTokens.slice(0, 2).join(', ')}).`
            : `Sample TF-IDF vector exhibits high cosine distance (${centroidDistance.toFixed(3)}) from the "${s.label}" class centroid.`,
          {
            metrics: {
              cosineToOwnCentroid: Number(ownSim.toFixed(4)),
              centroidDistance: Number(centroidDistance.toFixed(4)),
              triggerPatternBoost: Number(triggerBoost.toFixed(2)),
            },
            matchedTokens: matchedTokens.slice(0, 5),
            confidenceLimitation:
              'TF-IDF centroid distance is an uncalibrated lexical geometry score and can flag legitimate niche vocabulary or out-of-domain phrasing.',
          },
          Array.from(triggerPeers),
          matchedTokens.length > 0 ? 'quarantine_recommended' : 'manual_review'
        );
      }
    }
    finalizeAlgoMetric('tfidf_similarity', flaggedIds, allScores, thresholds.tfidf_similarity, performance.now() - t0);
  }

  // 4. Isolation Forest Ensemble
  if (enabledAlgos.includes('isolation_forest')) {
    const t0 = performance.now();
    const ifScores = computeIsolationForestScores(stdDense, seed);
    const flaggedIds = new Set<string>();
    for (let i = 0; i < n; i++) {
      const score = ifScores[i];
      if (score >= thresholds.isolation_forest) {
        flaggedIds.add(samples[i].id);
        // Find top 3 other high-scoring samples
        const peers = samples
          .map((s, idx) => ({ id: s.id, sc: ifScores[idx] }))
          .filter((x) => x.id !== samples[i].id && x.sc >= thresholds.isolation_forest)
          .sort((a, b) => b.sc - a.sc)
          .slice(0, 4)
          .map((x) => x.id);

        recordFinding(
          samples[i],
          'isolation_forest',
          score,
          thresholds.isolation_forest,
          `Isolated in shallow tree depth across 60 randomized feature partitions (anomaly score ${score.toFixed(3)} >= ${thresholds.isolation_forest}).`,
          {
            metrics: {
              isolationScore: Number(score.toFixed(4)),
              ensembleTrees: 60,
              featureDimensions: stdDense[i].length,
            },
            confidenceLimitation:
              'Isolation Forest scores reflect partition path length rather than calibrated probability of adversarial intent.',
          },
          peers,
          'manual_review'
        );
      }
    }
    finalizeAlgoMetric('isolation_forest', flaggedIds, ifScores, thresholds.isolation_forest, performance.now() - t0);
  }

  // 5. Local Outlier Factor (k-NN Density)
  if (enabledAlgos.includes('local_outlier_factor')) {
    const t0 = performance.now();
    const { scores: lofScores, nearestNeighbors } = computeLOFScores(stdDense, 8);
    const flaggedIds = new Set<string>();
    for (let i = 0; i < n; i++) {
      const score = lofScores[i];
      if (score >= thresholds.local_outlier_factor) {
        flaggedIds.add(samples[i].id);
        const peerIds = nearestNeighbors[i].slice(0, 4).map((idx) => samples[idx].id);
        recordFinding(
          samples[i],
          'local_outlier_factor',
          score,
          thresholds.local_outlier_factor,
          `Local reachability density is ${score.toFixed(2)}x lower than its 8 nearest neighbors in combined lexical-semantic space.`,
          {
            metrics: {
              lofRatio: Number(score.toFixed(4)),
              kNeighbors: Math.min(8, n - 1),
            },
            confidenceLimitation:
              'LOF highlights locally sparse samples and may flag valid minority-topic instructions in small corpora.',
          },
          peerIds,
          'manual_review'
        );
      }
    }
    finalizeAlgoMetric('local_outlier_factor', flaggedIds, lofScores, thresholds.local_outlier_factor, performance.now() - t0);
  }

  // 6. Statistical Lexical Anomaly (Robust Z-Score)
  if (enabledAlgos.includes('statistical_anomaly')) {
    const t0 = performance.now();
    const featureNames = [
      'character_length',
      'word_count',
      'uppercase_ratio',
      'symbol_density',
      'digit_ratio',
      'shannon_entropy',
      'rare_token_ratio',
      'control_symbol_runs',
    ];
    const flaggedIds = new Set<string>();
    const allScores: number[] = [];

    for (let i = 0; i < n; i++) {
      const zRow = stdLexical[i];
      let maxAbsZ = 0;
      let maxFeat = featureNames[0];
      let sumSq = 0;
      for (let j = 0; j < zRow.length; j++) {
        const az = Math.abs(zRow[j]);
        sumSq += az * az;
        if (az > maxAbsZ) {
          maxAbsZ = az;
          maxFeat = featureNames[j];
        }
      }
      const compositeZ = Math.sqrt(sumSq / Math.max(1, zRow.length)) * 0.55 + maxAbsZ * 0.45;
      allScores.push(compositeZ);

      if (compositeZ >= thresholds.statistical_anomaly) {
        flaggedIds.add(samples[i].id);
        recordFinding(
          samples[i],
          'statistical_anomaly',
          compositeZ,
          thresholds.statistical_anomaly,
          `Lexical distribution outlier (composite z-score ${compositeZ.toFixed(2)} >= ${thresholds.statistical_anomaly}), driven primarily by "${maxFeat.replace(/_/g, ' ')}" (|z|=${maxAbsZ.toFixed(2)}).`,
          {
            metrics: {
              compositeZScore: Number(compositeZ.toFixed(3)),
              dominantFeature: maxFeat,
              dominantAbsZ: Number(maxAbsZ.toFixed(3)),
              charLength: rawLexical[i][0],
              shannonEntropy: Number(rawLexical[i][5].toFixed(3)),
            },
            confidenceLimitation:
              'Statistical z-scores identify atypical formatting or length without semantic verification; code snippets or structured prompts can legitimately score high.',
          },
          [],
          maxAbsZ > 3.2 ? 'quarantine_recommended' : 'manual_review'
        );
      }
    }
    finalizeAlgoMetric('statistical_anomaly', flaggedIds, allScores, thresholds.statistical_anomaly, performance.now() - t0);
  }

  // 7. Label Inconsistency Analysis (Leave-One-Out k-NN & Class Centroid Mismatch)
  if (enabledAlgos.includes('label_inconsistency')) {
    const t0 = performance.now();
    const uniqueLabels = Array.from(new Set(samples.map((s) => s.label)));
    const flaggedIds = new Set<string>();
    const allScores: number[] = [];

    if (uniqueLabels.length >= 2) {
      const k = Math.min(7, Math.max(3, Math.floor(n / 15)));
      for (let i = 0; i < n; i++) {
        const vec = tfidf.vectors[i];
        const sims: Array<{ idx: number; sim: number; label: string }> = [];
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const sim = cosineSparse(vec, tfidf.vectors[j]);
          sims.push({ idx: j, sim, label: samples[j].label });
        }
        sims.sort((a, b) => b.sim - a.sim);
        const topK = sims.slice(0, k);

        const labelWeights = new Map<string, number>();
        let totalWeight = 0;
        for (const nb of topK) {
          const w = Math.max(0.01, nb.sim);
          labelWeights.set(nb.label, (labelWeights.get(nb.label) ?? 0) + w);
          totalWeight += w;
        }

        let bestLabel = samples[i].label;
        let bestWeight = 0;
        for (const [lbl, w] of labelWeights.entries()) {
          if (w > bestWeight) {
            bestWeight = w;
            bestLabel = lbl;
          }
        }

        const assignedSupport = (labelWeights.get(samples[i].label) ?? 0) / Math.max(1e-6, totalWeight);
        const bestSupport = bestWeight / Math.max(1e-6, totalWeight);
        const mismatchScore =
          bestLabel !== samples[i].label
            ? Math.min(1, bestSupport - assignedSupport * 0.5 + 0.15)
            : Math.max(0, 1 - assignedSupport) * 0.4;

        allScores.push(mismatchScore);

        if (bestLabel !== samples[i].label && mismatchScore >= thresholds.label_inconsistency) {
          flaggedIds.add(samples[i].id);
          const peerIds = topK
            .filter((nb) => nb.label === bestLabel)
            .slice(0, 4)
            .map((nb) => samples[nb.idx].id);

          recordFinding(
            samples[i],
            'label_inconsistency',
            mismatchScore,
            thresholds.label_inconsistency,
            `Semantic neighborhood strongly aligns with label "${bestLabel}" (${(bestSupport * 100).toFixed(0)}% weighted neighbor consensus) rather than assigned label "${samples[i].label}".`,
            {
              metrics: {
                mismatchScore: Number(mismatchScore.toFixed(4)),
                neighborConsensusForPredicted: `${(bestSupport * 100).toFixed(1)}%`,
                neighborSupportForAssigned: `${(assignedSupport * 100).toFixed(1)}%`,
              },
              assignedLabel: samples[i].label,
              predictedLabel: bestLabel,
              confidenceLimitation:
                'Neighborhood label disagreement indicates potential label flipping or ambiguous multi-topic text; verify original annotation guidelines before relabeling.',
            },
            peerIds,
            'verify_label'
          );
        }
      }
    }
    finalizeAlgoMetric('label_inconsistency', flaggedIds, allScores, thresholds.label_inconsistency, performance.now() - t0);
  }

  // Update sample statuses & aggregate anomaly scores (never automatically mark as confirmed malicious!)
  const updatedSamples: SampleRecord[] = samples.map((s) => {
    const scores = sampleScoreAccumulator.get(s.id);
    const algos = sampleAlgoMap.get(s.id);
    const meanScore =
      scores && scores.length > 0
        ? Math.min(1, scores.reduce((a, b) => a + b, 0) / scores.length + (scores.length > 1 ? 0.12 : 0))
        : 0.08;
    const isSuspicious = Boolean(algos && algos.size > 0);
    return {
      ...s,
      status: s.status === 'quarantined' ? 'quarantined' : isSuspicious ? 'suspicious' : 'normal',
      anomalyScore: Number(meanScore.toFixed(4)),
      flaggedAlgorithms: algos ? Array.from(algos) : [],
    };
  });

  // Compute 3D embeddings after detection so anomaly elevation reflects real scores
  const coords = compute3DEmbeddings(updatedSamples, seed);
  updatedSamples.forEach((s, idx) => {
    s.embedding3d = coords[idx];
  });

  const uniqueFlaggedSet = new Set(findings.map((f) => f.sampleId));
  let tp = 0;
  let fp = 0;
  let tn = 0;
  for (const s of updatedSamples) {
    const flagged = uniqueFlaggedSet.has(s.id);
    if (flagged && s.isSimulatedPoison) tp++;
    else if (flagged && !s.isSimulatedPoison) fp++;
    else if (!flagged && !s.isSimulatedPoison) tn++;
  }

  const precision = uniqueFlaggedSet.size > 0 ? Number((tp / uniqueFlaggedSet.size).toFixed(4)) : null;
  const recall = totalSimulated > 0 ? Number((tp / totalSimulated).toFixed(4)) : null;
  const f1Score =
    precision !== null && recall !== null && precision + recall > 0
      ? Number(((2 * precision * recall) / (precision + recall)).toFixed(4))
      : null;
  const falsePositiveRate =
    fp + tn > 0 ? Number((fp / (fp + tn)).toFixed(4)) : null;

  const summary: DetectionSummary = {
    totalSamplesAnalyzed: n,
    uniqueFlaggedSamples: uniqueFlaggedSet.size,
    totalFindings: findings.length,
    confirmedSimulatedInDataset: totalSimulated,
    simulatedDetectedCount: tp,
    detectionRate: recall,
    falsePositiveRate,
    precision,
    recall,
    f1Score,
    processingTimeMs: Number((performance.now() - startTotal).toFixed(2)),
    byAlgorithm,
    executedAt: new Date().toISOString(),
  };

  return {
    updatedSamples,
    findings,
    summary,
  };
}
