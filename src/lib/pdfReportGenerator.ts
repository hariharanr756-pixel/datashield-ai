import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  DetectionFindingRecord,
  ExperimentRecord,
  UserProfile,
} from '../types/datashield';

function pct(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
  return `${(val * 100).toFixed(2)}%`;
}

export function generateAcademicPdfReport(params: {
  experiment: ExperimentRecord;
  findings: DetectionFindingRecord[];
  user: UserProfile | null;
}): void {
  const { experiment, findings, user } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  let y = 46;

  // Header Banner (Deep Navy)
  doc.setFillColor(5, 10, 20);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFillColor(6, 182, 212);
  doc.rect(0, 88, pageWidth, 3, 'F');

  doc.setTextColor(34, 211, 238);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DATASHIELD AI  |  ENTERPRISE AI SECURITY RESEARCH REPORT', margin, 32);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(
    'Understanding and Mitigating Data Poisoning in Large Language Models',
    margin,
    56
  );

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Experiment ID: ${experiment.experimentUid}   |   Generated: ${new Date().toISOString()}   |   Author: ${user?.displayName ?? 'Researcher'}`,
    margin,
    74
  );

  y = 112;
  doc.setTextColor(15, 23, 42);

  // 1. Experimental Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Experiment Overview & Provenance', margin, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 26, 46], textColor: [248, 250, 252] },
    head: [['Parameter', 'Recorded Value']],
    body: [
      ['Experiment Identifier', experiment.experimentUid],
      ['Experiment Title', experiment.name],
      ['Dataset Source', `${experiment.datasetName ?? 'Dataset'} (${experiment.isDemonstration ? 'Demonstration Corpus' : 'User Uploaded'})`],
      ['Workflow Status', experiment.status.toUpperCase()],
      ['Reproducible Random Seed', String(experiment.randomSeed)],
      ['Researcher / Organization', `${user?.displayName ?? 'Researcher'} — ${user?.organization ?? 'AI Security Research Lab'}`],
      ['Description', experiment.description || 'Not provided'],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;

  // 2. Methodology & Controlled Attack Simulation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Methodology & Controlled Attack Simulation', margin, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const methodText =
    'Original dataset snapshots are preserved immutably in PostgreSQL. Controlled poisoning simulations operate on versioned branches using deterministic seeded sampling (Mulberry32 PRNG). Evaluation splits stratify the original clean corpus into 70% training, 15% validation, and 15% held-out test partitions prior to poisoning and mitigation so that test sets remain strictly leakage-free.';
  const splitMethod = doc.splitTextToSize(methodText, pageWidth - margin * 2);
  doc.text(splitMethod, margin, y);
  y += splitMethod.length * 13 + 8;

  if (experiment.attackConfig) {
    const atk = experiment.attackConfig;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [15, 26, 46], textColor: [248, 250, 252] },
      head: [['Attack Vector', 'Intensity', 'Target Class', 'Trigger Phrase', 'Modified/Injected', 'Post-Attack Size']],
      body: [
        [
          atk.attackType.replace(/_/g, ' '),
          `${atk.poisoningPercentage}%`,
          atk.targetLabel ?? 'N/A',
          atk.triggerPhrase ?? 'N/A',
          String(atk.injectedCount),
          String(atk.totalAfterAttack),
        ],
      ],
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  } else {
    doc.setTextColor(100, 116, 139);
    doc.text('No controlled attack simulation was executed for this experiment.', margin, y);
    doc.setTextColor(15, 23, 42);
    y += 18;
  }

  // 3. Detection Intelligence Results
  if (y > 670) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Multi-Algorithm Detection Intelligence Results', margin, y);
  y += 10;

  if (experiment.detectionSummary) {
    const det = experiment.detectionSummary;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 4.5 },
      headStyles: { fillColor: [15, 26, 46], textColor: [248, 250, 252] },
      head: [['Algorithm', 'Threshold', 'Flagged', 'Matched Simulated', 'Unconfirmed', 'Recall', 'Precision', 'Time (ms)']],
      body: det.byAlgorithm.map((a) => [
        a.label,
        a.threshold.toFixed(2),
        String(a.flaggedCount),
        String(a.trueSimulatedMatches),
        String(a.unconfirmedAnomalies),
        pct(a.detectionRecall),
        pct(a.detectionPrecision),
        a.runtimeMs.toFixed(1),
      ]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Unified Detection Summary: ${det.uniqueFlaggedSamples} unique suspicious samples flagged across ${det.totalSamplesAnalyzed} analyzed records | Combined Recall: ${pct(det.recall)} | Precision: ${pct(det.precision)} | F1: ${pct(det.f1Score)} | FPR: ${pct(det.falsePositiveRate)} | Runtime: ${det.processingTimeMs} ms.`,
      margin,
      y,
      { maxWidth: pageWidth - margin * 2 }
    );
    y += 30;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Detection pipeline has not yet been executed on this experiment.', margin, y);
    y += 20;
  }

  // 4. Mitigation Operations
  if (y > 680) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('4. Reversible Mitigation Operations', margin, y);
  y += 10;

  if (experiment.mitigationSummary) {
    const mit = experiment.mitigationSummary;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [15, 26, 46], textColor: [248, 250, 252] },
      head: [['Strategy', 'Threshold', 'Input Rows', 'Quarantined', 'Clean Retained', 'Simulated Removed']],
      body: [
        [
          mit.strategy.replace(/_/g, ' '),
          mit.thresholdUsed.toFixed(2),
          String(mit.originalCount),
          String(mit.quarantinedCount),
          String(mit.remainingCount),
          String(mit.simulatedPoisonRemoved),
        ],
      ],
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('No mitigation snapshot has been generated yet.', margin, y);
    y += 18;
  }

  // 5. Model Evaluation Comparison
  if (y > 650) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('5. Leakage-Free Model Training & Evaluation', margin, y);
  y += 10;

  const ev = experiment.evaluationResults;
  if (ev && ev.canTrain) {
    const rows: string[][] = [];
    if (ev.clean) {
      rows.push([
        'Clean Baseline',
        String(ev.clean.trainSamples),
        pct(ev.clean.accuracy),
        pct(ev.clean.precision),
        pct(ev.clean.recall),
        pct(ev.clean.f1Score),
        pct(ev.clean.falsePositiveRate),
        pct(ev.clean.attackSuccessRate),
      ]);
    }
    if (ev.poisoned) {
      rows.push([
        'Poisoned Corpus',
        String(ev.poisoned.trainSamples),
        pct(ev.poisoned.accuracy),
        pct(ev.poisoned.precision),
        pct(ev.poisoned.recall),
        pct(ev.poisoned.f1Score),
        pct(ev.poisoned.falsePositiveRate),
        pct(ev.poisoned.attackSuccessRate),
      ]);
    }
    if (ev.mitigated) {
      rows.push([
        'Mitigated Corpus',
        String(ev.mitigated.trainSamples),
        pct(ev.mitigated.accuracy),
        pct(ev.mitigated.precision),
        pct(ev.mitigated.recall),
        pct(ev.mitigated.f1Score),
        pct(ev.mitigated.falsePositiveRate),
        pct(ev.mitigated.attackSuccessRate),
      ]);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 4.5 },
      headStyles: { fillColor: [15, 26, 46], textColor: [248, 250, 252] },
      head: [['Training Split', 'Train N', 'Accuracy', 'Precision', 'Recall', 'F1-Score', 'FPR', 'Attack Success (ASR)']],
      body: rows,
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      ev?.limitationNote || 'Model evaluation has not been executed yet.',
      margin,
      y,
      { maxWidth: pageWidth - margin * 2 }
    );
    y += 24;
  }

  // 6. Interpretation, Limitations & Conclusion
  if (y > 640) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('6. Interpretation, Limitations & Conclusion', margin, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const interpretation = [
    `Observed Findings: ${findings.length} algorithm-level findings were persisted for manual XAI inspection. Anomalies represent uncalibrated geometric, statistical, or lexical deviations rather than calibrated probabilities of adversarial intent.`,
    'Limitations: Linear TF-IDF + Softmax Logistic classifiers provide rapid, reproducible validation of corpus hygiene impacts, whereas full-scale transformer fine-tuning may exhibit additional representation-level dynamics requiring external GPU execution (supported via the included Python FastAPI + PyTorch reference backend).',
    'Conclusion: Combining multi-algorithm anomaly detection, human-in-the-loop Explainable AI triage, and immutable dataset versioning provides a measurable, auditable defense layer against training-data poisoning in LLM workflows.',
  ];

  for (const para of interpretation) {
    const lines = doc.splitTextToSize(para, pageWidth - margin * 2);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 8;
  }

  doc.save(`DATASHIELD_AI_${experiment.experimentUid}_Report.pdf`);
}
