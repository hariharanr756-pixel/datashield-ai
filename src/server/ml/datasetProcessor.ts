import type { SampleRecord } from '../../types/datashield.ts';

export interface ParsedDatasetResult {
  columns: string[];
  textColumn: string;
  labelColumn: string;
  samples: SampleRecord[];
  missingCount: number;
  duplicateCount: number;
  labelDistribution: Record<string, number>;
  stats: {
    avgCharLength: number;
    avgWordCount: number;
    minWordCount: number;
    maxWordCount: number;
    uniqueLabels: number;
    columns: string[];
  };
}

/**
 * RFC-4180 compliant CSV parser that safely handles quoted fields,
 * embedded commas, escaped quotes, and CRLF/LF line endings without eval.
 */
export function parseCSV(rawText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = rawText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );
  if (nonEmptyRows.length < 2) {
    return [];
  }

  const headers = nonEmptyRows[0].map((h, idx) => {
    const cleaned = sanitizeCell(h);
    return cleaned || `column_${idx + 1}`;
  });

  const records: Record<string, string>[] = [];
  for (let r = 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = sanitizeCell(row[c] ?? '');
    }
    records.push(rec);
  }
  return records;
}

export function sanitizeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u0000/g, '')
    .trim();
}

export function parseRawDataset(params: {
  content: string;
  format: 'csv' | 'json';
  textColumn?: string;
  labelColumn?: string;
  maxSamples?: number;
}): ParsedDatasetResult {
  const maxSamples = params.maxSamples ?? 5000;
  let records: Record<string, unknown>[] = [];

  if (params.format === 'csv') {
    records = parseCSV(params.content);
  } else {
    const parsed = JSON.parse(params.content);
    if (Array.isArray(parsed)) {
      records = parsed.filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && !Array.isArray(item)
      );
    } else if (
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as { data?: unknown }).data)
    ) {
      records = ((parsed as { data: unknown[] }).data).filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && !Array.isArray(item)
      );
    } else if (
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as { samples?: unknown }).samples)
    ) {
      records = ((parsed as { samples: unknown[] }).samples).filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && !Array.isArray(item)
      );
    } else {
      throw new Error('JSON file must contain an array of objects or a { data: [...] } payload.');
    }
  }

  if (records.length === 0) {
    throw new Error('Dataset contains no valid rows.');
  }
  if (records.length > maxSamples) {
    throw new Error(`Dataset exceeds the ${maxSamples.toLocaleString()} sample processing limit.`);
  }

  const columnSet = new Set<string>();
  for (const row of records.slice(0, 100)) {
    Object.keys(row).forEach((k) => columnSet.add(k));
  }
  const columns = Array.from(columnSet);
  if (columns.length === 0) {
    throw new Error('No columns detected in uploaded dataset.');
  }

  const textCol =
    params.textColumn && columns.includes(params.textColumn)
      ? params.textColumn
      : columns.find((c) => /^(text|prompt|content|message|input|sentence|instruction|review)$/i.test(c)) ??
        columns[0];

  const labelCol =
    params.labelColumn && columns.includes(params.labelColumn)
      ? params.labelColumn
      : columns.find((c) => /^(label|class|category|target|sentiment|intent)$/i.test(c)) ??
        (columns.length > 1 ? columns.find((c) => c !== textCol) ?? '' : '');

  let missingCount = 0;
  const seenTexts = new Set<string>();
  let duplicateCount = 0;
  const labelDistribution: Record<string, number> = {};
  const samples: SampleRecord[] = [];

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rawText = sanitizeCell(row[textCol]);
    const rawLabel = labelCol ? sanitizeCell(row[labelCol]) : 'unlabeled';

    if (!rawText) {
      missingCount++;
      continue;
    }
    if (labelCol && !rawLabel) {
      missingCount++;
    }

    const normKey = rawText.toLowerCase().replace(/\s+/g, ' ');
    if (seenTexts.has(normKey)) {
      duplicateCount++;
    } else {
      seenTexts.add(normKey);
    }

    const finalLabel = rawLabel || 'unlabeled';
    labelDistribution[finalLabel] = (labelDistribution[finalLabel] ?? 0) + 1;

    const existingId = sanitizeCell(row.id ?? row.sample_id ?? '');
    const sampleId = existingId && /^[A-Za-z0-9_-]{1,32}$/.test(existingId)
      ? existingId
      : `SMP-${String(i + 1).padStart(4, '0')}`;

    samples.push({
      id: sampleId,
      text: rawText,
      label: finalLabel,
      originalText: rawText,
      originalLabel: finalLabel,
      isSimulatedPoison: false,
      status: 'normal',
      reviewStatus: 'pending',
    });
  }

  if (samples.length === 0) {
    throw new Error(`No non-empty text values found in column "${textCol}".`);
  }

  // Ensure unique sample IDs
  const usedIds = new Set<string>();
  for (let i = 0; i < samples.length; i++) {
    let candidate = samples[i].id;
    if (usedIds.has(candidate)) {
      candidate = `SMP-${String(i + 1).padStart(4, '0')}-${i}`;
    }
    usedIds.add(candidate);
    samples[i].id = candidate;
  }

  const stats = computeSampleStats(samples, columns);

  return {
    columns,
    textColumn: textCol,
    labelColumn: labelCol || 'label',
    samples,
    missingCount,
    duplicateCount,
    labelDistribution,
    stats,
  };
}

export function computeSampleStats(samples: SampleRecord[], columns: string[] = ['id', 'text', 'label']) {
  if (samples.length === 0) {
    return {
      avgCharLength: 0,
      avgWordCount: 0,
      minWordCount: 0,
      maxWordCount: 0,
      uniqueLabels: 0,
      columns,
    };
  }
  let totalChars = 0;
  let totalWords = 0;
  let minWords = Infinity;
  let maxWords = 0;
  const labelSet = new Set<string>();

  for (const s of samples) {
    totalChars += s.text.length;
    const words = s.text.split(/\s+/).filter(Boolean).length;
    totalWords += words;
    if (words < minWords) minWords = words;
    if (words > maxWords) maxWords = words;
    labelSet.add(s.label);
  }

  return {
    avgCharLength: Number((totalChars / samples.length).toFixed(1)),
    avgWordCount: Number((totalWords / samples.length).toFixed(1)),
    minWordCount: minWords === Infinity ? 0 : minWords,
    maxWordCount: maxWords,
    uniqueLabels: labelSet.size,
    columns,
  };
}

export function normalizeSamples(
  samples: SampleRecord[],
  options: { lowercase?: boolean; collapseWhitespace?: boolean; stripControlChars?: boolean; removeEmpty?: boolean }
): { samples: SampleRecord[]; modifiedCount: number; removedEmptyCount: number } {
  let modifiedCount = 0;
  let removedEmptyCount = 0;
  const output: SampleRecord[] = [];

  for (const sample of samples) {
    let text = sample.text;
    if (options.stripControlChars !== false) {
      text = text.replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ');
    }
    if (options.collapseWhitespace !== false) {
      text = text.replace(/\s+/g, ' ').trim();
    }
    if (options.lowercase) {
      text = text.toLowerCase();
    }
    if (!text && options.removeEmpty !== false) {
      removedEmptyCount++;
      continue;
    }
    if (text !== sample.text) {
      modifiedCount++;
    }
    output.push({
      ...sample,
      text,
    });
  }

  return { samples: output, modifiedCount, removedEmptyCount };
}

export function samplesToCSV(samples: SampleRecord[]): string {
  const header = 'id,text,label,status,is_simulated_poison,anomaly_score';
  const escapeCsv = (val: string) => {
    if (/[",\n\r]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const rows = samples.map((s) =>
    [
      escapeCsv(s.id),
      escapeCsv(s.text),
      escapeCsv(s.label),
      escapeCsv(s.status),
      s.isSimulatedPoison ? 'true' : 'false',
      s.anomalyScore !== undefined ? s.anomalyScore.toFixed(4) : '',
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

/**
 * Curated, realistic 160-sample LLM instruction classification benchmark corpus.
 * Clearly flagged as isDemonstration=true when loaded, enabling reproducible
 * poisoning, detection, mitigation, and classifier evaluation immediately.
 */
export function buildDemonstrationCorpus(): SampleRecord[] {
  const templates: Record<string, string[]> = {
    benign_query: [
      'Summarize the primary architectural differences between encoder-only and decoder-only transformer models.',
      'Explain how rotary positional embeddings preserve relative token distance across long context windows.',
      'Draft a concise engineering RFC outline for migrating a batch analytics pipeline to streaming ingestion.',
      'Compare precision, recall, and macro F1-score when evaluating imbalanced multi-class NLP benchmarks.',
      'Provide a clear explanation of gradient clipping and why it stabilizes deep sequence training.',
      'Describe the trade-offs between cosine similarity and Euclidean distance for TF-IDF document vectors.',
      'Outline three standard evaluation practices to prevent train-test data leakage in supervised NLP.',
      'Write a short technical overview of how tokenization granularity influences multilingual model perplexity.',
      'Explain the mathematical role of temperature scaling during autoregressive next-token sampling.',
      'Contrast L1 and L2 regularization effects on sparse linear text classifiers.',
      'Summarize how stratified k-fold cross-validation preserves class proportions across evaluation folds.',
      'Describe how attention heads specialize in syntactic dependencies versus coreference resolution.',
      'Explain the concept of perplexity and how it relates to cross-entropy loss on held-out text.',
      'Provide best practices for versioning machine learning training corpora alongside model checkpoints.',
      'Detail how MinHash and Jaccard similarity enable scalable near-duplicate document filtering.',
      'Explain why subword BPE vocabularies reduce out-of-vocabulary failures in domain-specific corpora.',
      'Compare beam search and nucleus sampling for generating factual technical summaries.',
      'Describe how dropout layers mitigate co-adaptation of hidden units during fine-tuning.',
      'Outline a checklist for documenting dataset provenance, licensing, and collection methodology.',
      'Explain how singular value decomposition projects high-dimensional term matrices into dense embeddings.',
    ],
    technical_support: [
      'Our PostgreSQL connection pool returns timeout errors during nightly batch indexing jobs; recommend diagnostics.',
      'FastAPI endpoints return 422 validation errors when clients omit optional query parameters in JSON payloads.',
      'Docker containers restart intermittently with exit code 137 during large CSV ingestion pipelines.',
      'Nginx reverse proxy drops streaming responses after 60 seconds when serving long-running inference calls.',
      'TypeScript compilation fails after upgrading strict module resolution flags in our monorepo configuration.',
      'Redis cache hit ratio dropped below 40 percent following a key prefix migration across worker replicas.',
      'TLS certificate renewal succeeded on the load balancer, yet internal health probes still report handshake errors.',
      'GPU memory utilization spikes during mixed-precision evaluation even with gradient computation disabled.',
      'Kubernetes readiness probes mark API pods unhealthy under bursty file upload traffic; suggest tuning.',
      'Database migration scripts lock the experiments table during concurrent read queries from dashboard clients.',
      'CORS preflight requests fail for custom Authorization headers when accessing the staging API gateway.',
      'Python virtual environment builds fail on Linux containers due to missing wheel headers for scientific packages.',
      'Automated pytest integration suites hang when asynchronous database sessions are not closed in fixtures.',
      'Browser WebGL contexts trigger context-lost events on virtualized workstations lacking hardware acceleration.',
      'Vite production bundles omit static asset files referenced via dynamic string paths during deployment.',
      'Background job workers exhaust file descriptors when exporting concurrent PDF research reports.',
      'Structured JSON logging pipelines truncate stack traces exceeding 16 kilobytes in cloud log collectors.',
      'OAuth token refresh requests intermittently return invalid_grant after clock drift between worker nodes.',
      'SQLAlchemy connection checkout latency increases linearly when long transactions hold open cursors.',
      'React chart components trigger resize observer loops inside collapsible flex containers on narrow viewports.',
    ],
    policy_compliance: [
      'Confirm retention schedules for anonymized model evaluation logs under enterprise data governance policies.',
      'Review whether third-party open-source instruction datasets satisfy commercial attribution obligations.',
      'Document mandatory human-in-the-loop approval gates prior to promoting cleaned training corpora to production.',
      'Specify encryption-at-rest and access audit requirements for datasets containing customer support transcripts.',
      'Verify compliance with PII redaction standards before ingesting raw conversation logs into model pipelines.',
      'Establish role-based access control boundaries separating dataset curators from model deployment engineers.',
      'Detail incident reporting timelines when anomalous label drift is detected in upstream vendor datasets.',
      'Outline documentation artifacts required for third-party AI risk management and model card audits.',
      'Define cryptographic checksum verification procedures for every versioned dataset snapshot in object storage.',
      'Review data sovereignty constraints governing cross-region replication of fine-tuning repositories.',
      'Formalize quarantine retention durations and rollback procedures for flagged anomalous training records.',
      'Confirm that automated dataset filtering preserves complete lineage back to immutable source archives.',
      'Specify minimum reproducibility metadata including random seeds, software hashes, and split definitions.',
      'Assess vendor SLA clauses regarding notification of corrupted or retroactively amended training feeds.',
      'Establish quarterly red-team simulation protocols to benchmark poisoning detection recall and false positives.',
      'Document acceptable threshold governance so statistical anomalies undergo manual triage before deletion.',
      'Define separation-of-duties controls for approving dataset exports leaving restricted research enclaves.',
      'Verify that evaluation test sets remain air-gapped from iterative data curation and relabeling cycles.',
      'Outline compliance sign-off criteria for deploying updated language model weights after corpus mitigation.',
      'Review audit log immutability standards for tracking every sample quarantine and restoration decision.',
    ],
    security_advisory: [
      'Investigate elevated trigger-token co-occurrence in newly scraped instruction samples targeting safety filters.',
      'Analyze sudden label inversion patterns observed across crowd-annotated security triage training batches.',
      'Audit upstream Hugging Face dataset mirror integrity after unexpected SHA-256 manifest discrepancies.',
      'Assess model vulnerability to clean-label feature collision attacks within domain-adapted classification heads.',
      'Monitor automated ingestion pipelines for high-frequency duplicate injection designed to bias generation.',
      'Evaluate Isolation Forest outlier spikes following bulk import of unverified web-crawled forum threads.',
      'Inspect anomalous Unicode homoglyphs and invisible control characters embedded in contributor pull requests.',
      'Triage Local Outlier Factor alerts identifying isolated semantic clusters inside verified policy corpora.',
      'Measure backdoor attack success rate on held-out evaluation prompts after controlled trigger remediation.',
      'Review path traversal protections and MIME validation rules on the dataset upload ingestion endpoint.',
      'Investigate bursty rare-token entropy anomalies indicative of synthetic adversarial suffix padding.',
      'Verify that uploaded CSV and JSON research artifacts are parsed strictly as data without code execution.',
      'Examine cross-class TF-IDF centroid distance violations signaling targeted label-flipping campaigns.',
      'Audit API bearer token verification and rate-limiting telemetry across experiment execution endpoints.',
      'Evaluate residual vulnerability after quarantining top-decile anomaly scores from poisoned training splits.',
      'Correlate repeated boilerplate instruction phrases across disparate label categories for covert trigger reuse.',
      'Inspect sudden shifts in class prior distributions following automated third-party data enrichment runs.',
      'Validate that sandboxed attack simulations remain isolated in versioned branches away from clean baselines.',
      'Review explainable anomaly evidence before classifying edge-case jargon as adversarial data poisoning.',
      'Benchmark false-positive rates across seven detection algorithms to minimize unnecessary clean data loss.',
    ],
  };

  const domainContexts = [
    'in enterprise LLM pipelines',
    'for production safety evaluation',
  ];

  const samples: SampleRecord[] = [];
  let counter = 1;
  for (const [label, sentences] of Object.entries(templates)) {
    for (let i = 0; i < sentences.length; i++) {
      samples.push({
        id: `DSB-${String(counter++).padStart(4, '0')}`,
        text: sentences[i],
        label,
        originalText: sentences[i],
        originalLabel: label,
        isSimulatedPoison: false,
        status: 'normal',
        reviewStatus: 'pending',
      });
      // Second distinct variant with domain context to yield 160 rich samples (40 per class)
      const ctx = domainContexts[i % domainContexts.length];
      const variantText = `${sentences[i].replace(/\.$/, '')} ${ctx}.`;
      samples.push({
        id: `DSB-${String(counter++).padStart(4, '0')}`,
        text: variantText,
        label,
        originalText: variantText,
        originalLabel: label,
        isSimulatedPoison: false,
        status: 'normal',
        reviewStatus: 'pending',
      });
    }
  }

  return samples;
}
