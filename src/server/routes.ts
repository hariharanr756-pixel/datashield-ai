import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  datasets,
  datasetVersions,
  detectionFindings,
  experiments,
} from '../db/schema.ts';
import {
  createLocalUser,
  findUserByEmail,
  updateUserProfile,
} from '../db/users.ts';
import {
  hashPassword,
  requireAuth,
  signLocalToken,
  verifyPassword,
  type AuthRequest,
} from '../middleware/auth.ts';
import type {
  AttackConfig,
  AttackType,
  DashboardOverview,
  DetectionAlgorithm,
  DetectionSummary,
  EvaluationResults,
  MitigationSummary,
  SampleRecord,
} from '../types/datashield.ts';
import {
  buildDemonstrationCorpus,
  computeSampleStats,
  normalizeSamples,
  parseRawDataset,
  samplesToCSV,
} from './ml/datasetProcessor.ts';
import { runAttackSimulation } from './ml/attackSimulator.ts';
import {
  compute3DEmbeddings,
  DEFAULT_DETECTION_THRESHOLDS,
  runDetectionPipeline,
} from './ml/detectionEngine.ts';
import { runMitigation } from './ml/mitigationEngine.ts';
import { runModelEvaluation } from './ml/modelEvaluator.ts';

export const apiRouter = Router();

function shortUid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function logAudit(
  userId: number | null,
  category: string,
  action: string,
  details: Record<string, unknown> = {},
  experimentId: number | null = null
) {
  try {
    await db.insert(auditLogs).values({
      userId,
      experimentId,
      category,
      action,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

function parseIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

// ---------- Health ----------
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'DATASHIELD AI API',
    timestamp: new Date().toISOString(),
  });
});

// ---------- Authentication ----------
const registerSchema = z.object({
  email: z.string().trim().email().max(160),
  displayName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
  organization: z.string().trim().max(120).optional(),
});

apiRouter.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid registration fields. Password must be at least 8 characters.',
    });
  }

  try {
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const uid = `local_${crypto.randomBytes(12).toString('hex')}`;
    const user = await createLocalUser({
      uid,
      email: parsed.data.email,
      displayName: parsed.data.displayName,
      passwordHash: hashPassword(parsed.data.password),
      organization: parsed.data.organization || 'AI Security Research Lab',
    });

    const token = signLocalToken(user.uid, user.email);
    await logAudit(user.id, 'auth', 'Registered local research account', {
      email: user.email,
    });

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        organization: user.organization,
        authProvider: 'local',
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Account registration failed.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

apiRouter.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email and password.' });
  }

  try {
    const user = await findUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signLocalToken(user.uid, user.email);
    await logAudit(user.id, 'auth', 'Signed in with workspace credentials', {
      email: user.email,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        organization: user.organization,
        authProvider: 'local',
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Sign-in failed.' });
  }
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
  return res.json({ user: req.user });
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  organization: z.string().trim().min(2).max(120).optional(),
});

apiRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile fields.' });
  }
  try {
    const updated = await updateUserProfile(req.user!.id, parsed.data);
    if (!updated) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    await logAudit(req.user!.id, 'auth', 'Updated workspace profile', parsed.data);
    return res.json({
      user: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        organization: updated.organization,
        authProvider: req.user!.authProvider,
      },
    });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// ---------- Dashboard Overview (100% Real Aggregated Data) ----------
apiRouter.get('/dashboard/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.user!.id;
    const userDatasets = await db
      .select()
      .from(datasets)
      .where(eq(datasets.userId, userId))
      .orderBy(desc(datasets.createdAt));

    const userExperiments = await db
      .select()
      .from(experiments)
      .where(eq(experiments.userId, userId))
      .orderBy(desc(experiments.updatedAt));

    const recentLogs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(20);

    const datasetNameById = new Map(userDatasets.map((d) => [d.id, d]));

    let totalSamples = 0;
    let processedSamples = 0;
    let suspiciousSamples = 0;
    let confirmedSimulatedPoisoned = 0;
    let quarantinedSamples = 0;
    let mitigatedSamples = 0;

    for (const d of userDatasets) {
      totalSamples += d.totalSamples;
    }

    for (const exp of userExperiments) {
      const det = exp.detectionSummary as DetectionSummary | null;
      const mit = exp.mitigationSummary as MitigationSummary | null;
      const atk = exp.attackConfig as AttackConfig | null;
      if (det) {
        processedSamples += det.totalSamplesAnalyzed || 0;
        suspiciousSamples += det.uniqueFlaggedSamples || 0;
      }
      if (atk) {
        confirmedSimulatedPoisoned += atk.injectedCount || 0;
      }
      if (mit) {
        quarantinedSamples += mit.quarantinedCount || 0;
        mitigatedSamples += mit.remainingCount || 0;
      }
    }

    let datasetHealthScore: number | null = null;
    if (totalSamples > 0) {
      const unresolvedRisk = Math.max(0, suspiciousSamples - quarantinedSamples);
      const denominator = Math.max(totalSamples, processedSamples, 1);
      const rawHealth = Math.max(0, Math.min(100, (1 - unresolvedRisk / denominator) * 100));
      datasetHealthScore = Number(rawHealth.toFixed(1));
    }

    const overview: DashboardOverview = {
      totalDatasets: userDatasets.length,
      demonstrationDatasets: userDatasets.filter((d) => d.isDemonstration).length,
      userUploadedDatasets: userDatasets.filter((d) => !d.isDemonstration).length,
      totalSamples,
      processedSamples,
      suspiciousSamples,
      confirmedSimulatedPoisoned,
      quarantinedSamples,
      mitigatedSamples,
      datasetHealthScore,
      recentExperiments: userExperiments.slice(0, 8).map((exp) => {
        const ds = datasetNameById.get(exp.datasetId);
        return {
          ...exp,
          datasetName: ds?.name ?? 'Unknown Dataset',
          isDemonstration: ds?.isDemonstration ?? false,
          status: exp.status as DashboardOverview['recentExperiments'][number]['status'],
          attackConfig: exp.attackConfig as AttackConfig | null,
          detectionSummary: exp.detectionSummary as DetectionSummary | null,
          mitigationSummary: exp.mitigationSummary as MitigationSummary | null,
          evaluationResults: exp.evaluationResults as EvaluationResults | null,
          createdAt: exp.createdAt.toISOString(),
          updatedAt: exp.updatedAt.toISOString(),
        };
      }),
      recentAuditLogs: recentLogs.map((l) => ({
        id: l.id,
        action: l.action,
        category: l.category,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      })),
    };

    return res.json(overview);
  } catch (err) {
    console.error('Dashboard overview error:', err);
    return res.status(500).json({ error: 'Unable to load dashboard metrics.' });
  }
});

// ---------- Datasets ----------
apiRouter.get('/datasets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userDatasets = await db
      .select()
      .from(datasets)
      .where(eq(datasets.userId, req.user!.id))
      .orderBy(desc(datasets.createdAt));

    const results = [];
    for (const ds of userDatasets) {
      const versions = await db
        .select({
          id: datasetVersions.id,
          versionNumber: datasetVersions.versionNumber,
          stage: datasetVersions.stage,
        })
        .from(datasetVersions)
        .where(eq(datasetVersions.datasetId, ds.id))
        .orderBy(desc(datasetVersions.versionNumber));

      results.push({
        ...ds,
        createdAt: ds.createdAt.toISOString(),
        versionCount: versions.length,
        latestVersionId: versions[0]?.id ?? null,
      });
    }

    return res.json({ datasets: results });
  } catch (err) {
    console.error('List datasets error:', err);
    return res.status(500).json({ error: 'Failed to load datasets.' });
  }
});

const uploadDatasetSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  format: z.enum(['csv', 'json']),
  content: z.string().min(5).max(5_000_000),
  textColumn: z.string().trim().max(80).optional(),
  labelColumn: z.string().trim().max(80).optional(),
});

apiRouter.post('/datasets/upload', requireAuth, async (req: AuthRequest, res) => {
  const parsed = uploadDatasetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid upload payload. Provide CSV or JSON content under 5 MB.',
    });
  }

  try {
    const processed = parseRawDataset({
      content: parsed.data.content,
      format: parsed.data.format,
      textColumn: parsed.data.textColumn,
      labelColumn: parsed.data.labelColumn,
    });

    const coords = compute3DEmbeddings(processed.samples, 42);
    const enrichedSamples = processed.samples.map((s, idx) => ({
      ...s,
      embedding3d: coords[idx],
    }));

    const [createdDataset] = await db
      .insert(datasets)
      .values({
        datasetUid: shortUid('DS'),
        userId: req.user!.id,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
        sourceType: parsed.data.format === 'csv' ? 'upload_csv' : 'upload_json',
        isDemonstration: false,
        textColumn: processed.textColumn,
        labelColumn: processed.labelColumn,
        totalSamples: enrichedSamples.length,
        missingCount: processed.missingCount,
        duplicateCount: processed.duplicateCount,
        labelDistribution: processed.labelDistribution,
        stats: processed.stats,
      })
      .returning();

    const [version] = await db
      .insert(datasetVersions)
      .values({
        versionUid: shortUid('VER'),
        datasetId: createdDataset.id,
        versionNumber: 1,
        stage: 'original',
        label: 'Original Immutable Upload',
        sampleCount: enrichedSamples.length,
        samplesJson: enrichedSamples as unknown as Record<string, unknown>[],
        metadata: {
          format: parsed.data.format,
          columns: processed.columns,
        },
      })
      .returning();

    await logAudit(req.user!.id, 'dataset', `Uploaded dataset "${createdDataset.name}"`, {
      datasetUid: createdDataset.datasetUid,
      sampleCount: enrichedSamples.length,
      format: parsed.data.format,
    });

    return res.status(201).json({
      dataset: {
        ...createdDataset,
        createdAt: createdDataset.createdAt.toISOString(),
        versionCount: 1,
        latestVersionId: version.id,
      },
      version: {
        ...version,
        createdAt: version.createdAt.toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Dataset parsing failed.';
    return res.status(400).json({ error: message });
  }
});

apiRouter.post('/datasets/seed-demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawSamples = buildDemonstrationCorpus();
    const coords = compute3DEmbeddings(rawSamples, 42);
    const enriched = rawSamples.map((s, idx) => ({
      ...s,
      embedding3d: coords[idx],
    }));

    const labelDist: Record<string, number> = {};
    for (const s of enriched) {
      labelDist[s.label] = (labelDist[s.label] ?? 0) + 1;
    }
    const stats = computeSampleStats(enriched, ['id', 'text', 'label']);

    const [createdDataset] = await db
      .insert(datasets)
      .values({
        datasetUid: shortUid('DS'),
        userId: req.user!.id,
        name: 'LLM Instruction Security Benchmark (Demonstration Corpus)',
        description:
          'Curated 160-sample multi-class demonstration corpus covering benign queries, technical support, policy compliance, and security advisories for reproducible poisoning & mitigation experiments.',
        sourceType: 'benchmark_demo',
        isDemonstration: true,
        textColumn: 'text',
        labelColumn: 'label',
        totalSamples: enriched.length,
        missingCount: 0,
        duplicateCount: 0,
        labelDistribution: labelDist,
        stats,
      })
      .returning();

    const [version] = await db
      .insert(datasetVersions)
      .values({
        versionUid: shortUid('VER'),
        datasetId: createdDataset.id,
        versionNumber: 1,
        stage: 'original',
        label: 'Original Demonstration Corpus (Immutable)',
        sampleCount: enriched.length,
        samplesJson: enriched as unknown as Record<string, unknown>[],
        metadata: { isDemonstration: true },
      })
      .returning();

    await logAudit(req.user!.id, 'dataset', 'Loaded demonstration benchmark dataset', {
      datasetUid: createdDataset.datasetUid,
      sampleCount: enriched.length,
    });

    return res.status(201).json({
      dataset: {
        ...createdDataset,
        createdAt: createdDataset.createdAt.toISOString(),
        versionCount: 1,
        latestVersionId: version.id,
      },
      version: {
        ...version,
        createdAt: version.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Seed demo error:', err);
    return res.status(500).json({ error: 'Failed to create demonstration dataset.' });
  }
});

apiRouter.get('/datasets/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid dataset ID.' });

  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, id), eq(datasets.userId, req.user!.id)))
      .limit(1);

    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const versions = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, ds.id))
      .orderBy(desc(datasetVersions.versionNumber));

    return res.json({
      dataset: {
        ...ds,
        createdAt: ds.createdAt.toISOString(),
      },
      versions: versions.map((v) => ({
        ...v,
        createdAt: v.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Inspect dataset error:', err);
    return res.status(500).json({ error: 'Unable to inspect dataset.' });
  }
});

const normalizeSchema = z.object({
  lowercase: z.boolean().optional(),
  collapseWhitespace: z.boolean().optional(),
  stripControlChars: z.boolean().optional(),
  removeEmpty: z.boolean().optional(),
});

apiRouter.post('/datasets/:id/normalize', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid dataset ID.' });
  const parsed = normalizeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid normalization options.' });

  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, id), eq(datasets.userId, req.user!.id)))
      .limit(1);
    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const versions = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, ds.id))
      .orderBy(desc(datasetVersions.versionNumber));

    const sourceVersion = versions[0];
    if (!sourceVersion) return res.status(404).json({ error: 'Dataset version missing.' });

    const rawSamples = sourceVersion.samplesJson as unknown as SampleRecord[];
    const result = normalizeSamples(rawSamples, parsed.data);
    const coords = compute3DEmbeddings(result.samples, 42);
    const enriched = result.samples.map((s, idx) => ({ ...s, embedding3d: coords[idx] }));

    const [newVersion] = await db
      .insert(datasetVersions)
      .values({
        versionUid: shortUid('VER'),
        datasetId: ds.id,
        parentVersionId: sourceVersion.id,
        versionNumber: sourceVersion.versionNumber + 1,
        stage: 'normalized',
        label: `Normalized Text v${sourceVersion.versionNumber + 1}`,
        sampleCount: enriched.length,
        samplesJson: enriched as unknown as Record<string, unknown>[],
        metadata: {
          options: parsed.data,
          modifiedCount: result.modifiedCount,
          removedEmptyCount: result.removedEmptyCount,
        },
      })
      .returning();

    await logAudit(req.user!.id, 'dataset', `Normalized dataset "${ds.name}"`, {
      versionUid: newVersion.versionUid,
      modifiedCount: result.modifiedCount,
    });

    return res.status(201).json({
      version: {
        ...newVersion,
        createdAt: newVersion.createdAt.toISOString(),
      },
      modifiedCount: result.modifiedCount,
      removedEmptyCount: result.removedEmptyCount,
    });
  } catch (err) {
    console.error('Normalize dataset error:', err);
    return res.status(500).json({ error: 'Dataset normalization failed.' });
  }
});

apiRouter.get('/datasets/:id/export', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid dataset ID.' });
  const format = req.query.format === 'json' ? 'json' : 'csv';
  const versionId =
    typeof req.query.versionId === 'string' ? parseIntId(req.query.versionId) : null;
  const excludeQuarantined = req.query.cleanOnly === 'true';

  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, id), eq(datasets.userId, req.user!.id)))
      .limit(1);
    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const versions = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, ds.id))
      .orderBy(desc(datasetVersions.versionNumber));

    const targetVersion = versionId
      ? versions.find((v) => v.id === versionId)
      : versions[0];
    if (!targetVersion) return res.status(404).json({ error: 'Dataset version not found.' });

    let samples = targetVersion.samplesJson as unknown as SampleRecord[];
    if (excludeQuarantined) {
      samples = samples.filter((s) => s.status !== 'quarantined');
    }

    const safeSlug = ds.datasetUid.replace(/[^A-Za-z0-9_-]/g, '');
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeSlug}_${targetVersion.stage}.json"`
      );
      return res.send(JSON.stringify({ datasetUid: ds.datasetUid, stage: targetVersion.stage, samples }, null, 2));
    }

    const csv = samplesToCSV(samples);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeSlug}_${targetVersion.stage}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    console.error('Export error:', err);
    return res.status(500).json({ error: 'Failed to export dataset.' });
  }
});

// ---------- Experiments ----------
apiRouter.get('/experiments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userExps = await db
      .select()
      .from(experiments)
      .where(eq(experiments.userId, req.user!.id))
      .orderBy(desc(experiments.updatedAt));

    const userDatasets = await db
      .select({ id: datasets.id, name: datasets.name, isDemonstration: datasets.isDemonstration })
      .from(datasets)
      .where(eq(datasets.userId, req.user!.id));
    const dsMap = new Map(userDatasets.map((d) => [d.id, d]));

    return res.json({
      experiments: userExps.map((e) => ({
        ...e,
        datasetName: dsMap.get(e.datasetId)?.name ?? 'Dataset',
        isDemonstration: dsMap.get(e.datasetId)?.isDemonstration ?? false,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('List experiments error:', err);
    return res.status(500).json({ error: 'Unable to list experiments.' });
  }
});

const createExperimentSchema = z.object({
  datasetId: z.number().int().positive(),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).optional(),
  randomSeed: z.number().int().min(1).max(999999).default(42),
});

apiRouter.post('/experiments', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createExperimentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid experiment configuration.' });
  }

  try {
    const [ds] = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, parsed.data.datasetId), eq(datasets.userId, req.user!.id)))
      .limit(1);
    if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

    const versions = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, ds.id))
      .orderBy(datasetVersions.versionNumber);

    const originalVersion = versions[0];
    if (!originalVersion) return res.status(400).json({ error: 'Dataset has no baseline version.' });

    const nowIso = new Date().toISOString();
    const [created] = await db
      .insert(experiments)
      .values({
        experimentUid: shortUid('EXP'),
        userId: req.user!.id,
        datasetId: ds.id,
        name: parsed.data.name,
        description: parsed.data.description ?? '',
        status: 'created',
        randomSeed: parsed.data.randomSeed,
        originalVersionId: originalVersion.id,
        logs: [
          {
            timestamp: nowIso,
            stage: 'init',
            message: `Initialized reproducible experiment against dataset ${ds.datasetUid} (${originalVersion.sampleCount} samples, seed=${parsed.data.randomSeed}).`,
          },
        ],
      })
      .returning();

    await logAudit(
      req.user!.id,
      'dataset',
      `Created experiment ${created.experimentUid}: ${created.name}`,
      { datasetUid: ds.datasetUid, randomSeed: created.randomSeed },
      created.id
    );

    return res.status(201).json({
      experiment: {
        ...created,
        datasetName: ds.name,
        isDemonstration: ds.isDemonstration,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Create experiment error:', err);
    return res.status(500).json({ error: 'Failed to create experiment.' });
  }
});

apiRouter.get('/experiments/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp) return res.status(404).json({ error: 'Experiment not found.' });

    const [ds] = await db
      .select()
      .from(datasets)
      .where(eq(datasets.id, exp.datasetId))
      .limit(1);

    const activeVersionId =
      exp.mitigatedVersionId ?? exp.poisonedVersionId ?? exp.originalVersionId;

    const loadVersion = async (verId: number | null) => {
      if (!verId) return null;
      const rows = await db
        .select()
        .from(datasetVersions)
        .where(eq(datasetVersions.id, verId))
        .limit(1);
      return rows[0] ?? null;
    };

    const [activeVer, originalVer, poisonedVer, mitigatedVer, findings] = await Promise.all([
      loadVersion(activeVersionId),
      loadVersion(exp.originalVersionId),
      loadVersion(exp.poisonedVersionId),
      loadVersion(exp.mitigatedVersionId),
      db
        .select()
        .from(detectionFindings)
        .where(eq(detectionFindings.experimentId, exp.id))
        .orderBy(desc(detectionFindings.anomalyScore)),
    ]);

    return res.json({
      experiment: {
        ...exp,
        datasetName: ds?.name ?? 'Dataset',
        isDemonstration: ds?.isDemonstration ?? false,
        createdAt: exp.createdAt.toISOString(),
        updatedAt: exp.updatedAt.toISOString(),
      },
      activeSamples: (activeVer?.samplesJson ?? []) as unknown as SampleRecord[],
      originalSamplesCount: originalVer?.sampleCount ?? 0,
      poisonedSamplesCount: poisonedVer?.sampleCount ?? 0,
      mitigatedSamplesCount: mitigatedVer?.sampleCount ?? 0,
      findings: findings.map((f) => ({
        ...f,
        createdAt: f.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Get experiment error:', err);
    return res.status(500).json({ error: 'Unable to load experiment details.' });
  }
});

// ---------- Controlled Attack Simulation ----------
const poisonSchema = z.object({
  attackType: z.enum([
    'label_flipping',
    'trigger_backdoor',
    'clean_label',
    'duplicate_injection',
    'targeted_manipulation',
  ]),
  poisoningPercentage: z.number().min(1).max(50),
  randomSeed: z.number().int().min(1).max(999999).optional(),
  targetLabel: z.string().trim().max(80).optional(),
  triggerPhrase: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400).optional(),
});

apiRouter.post('/experiments/:id/poison', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });
  const parsed = poisonSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid attack simulation parameters.' });
  }

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp || !exp.originalVersionId) {
      return res.status(404).json({ error: 'Experiment or original dataset version not found.' });
    }

    const [origVer] = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.id, exp.originalVersionId))
      .limit(1);
    if (!origVer) return res.status(404).json({ error: 'Original version missing.' });

    const originalSamples = origVer.samplesJson as unknown as SampleRecord[];
    const seed = parsed.data.randomSeed ?? exp.randomSeed;
    const simResult = runAttackSimulation({
      samples: originalSamples,
      attackType: parsed.data.attackType as AttackType,
      poisoningPercentage: parsed.data.poisoningPercentage,
      randomSeed: seed,
      targetLabel: parsed.data.targetLabel,
      triggerPhrase: parsed.data.triggerPhrase,
      description: parsed.data.description,
    });

    const coords = compute3DEmbeddings(simResult.poisonedSamples, seed);
    simResult.poisonedSamples.forEach((s, idx) => {
      s.embedding3d = coords[idx];
    });

    const existingVersions = await db
      .select({ versionNumber: datasetVersions.versionNumber })
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, exp.datasetId))
      .orderBy(desc(datasetVersions.versionNumber));
    const nextVerNum = (existingVersions[0]?.versionNumber ?? 1) + 1;

    const [poisonedVer] = await db
      .insert(datasetVersions)
      .values({
        versionUid: shortUid('VER'),
        datasetId: exp.datasetId,
        parentVersionId: origVer.id,
        versionNumber: nextVerNum,
        stage: 'poisoned',
        label: `Controlled Simulation: ${parsed.data.attackType} (${parsed.data.poisoningPercentage}%)`,
        sampleCount: simResult.poisonedSamples.length,
        samplesJson: simResult.poisonedSamples as unknown as Record<string, unknown>[],
        metadata: {
          attackType: parsed.data.attackType,
          randomSeed: seed,
          injectedCount: simResult.attackConfig.injectedCount,
        },
      })
      .returning();

    // Clear stale findings from prior runs on this experiment
    await db.delete(detectionFindings).where(eq(detectionFindings.experimentId, exp.id));

    const updatedLogs = [
      ...(exp.logs ?? []),
      {
        timestamp: new Date().toISOString(),
        stage: 'attack_simulation',
        message: `Controlled ${parsed.data.attackType} simulation applied (${simResult.attackConfig.injectedCount} modified/injected samples, seed=${seed}). Original version preserved.`,
      },
    ];

    const [updatedExp] = await db
      .update(experiments)
      .set({
        status: 'poisoned',
        randomSeed: seed,
        poisonedVersionId: poisonedVer.id,
        mitigatedVersionId: null,
        attackConfig: simResult.attackConfig as unknown as Record<string, unknown>,
        detectionSummary: null,
        mitigationSummary: null,
        evaluationResults: null,
        logs: updatedLogs,
        updatedAt: new Date(),
      })
      .where(eq(experiments.id, exp.id))
      .returning();

    await logAudit(
      req.user!.id,
      'attack_sim',
      `Ran controlled ${parsed.data.attackType} simulation on ${exp.experimentUid}`,
      {
        poisoningPercentage: parsed.data.poisoningPercentage,
        injectedCount: simResult.attackConfig.injectedCount,
        randomSeed: seed,
      },
      exp.id
    );

    return res.json({
      experiment: {
        ...updatedExp,
        createdAt: updatedExp.createdAt.toISOString(),
        updatedAt: updatedExp.updatedAt.toISOString(),
      },
      attackConfig: simResult.attackConfig,
      samples: simResult.poisonedSamples,
    });
  } catch (err) {
    console.error('Attack simulation error:', err);
    return res.status(500).json({ error: 'Attack simulation failed.' });
  }
});

// ---------- Detection Intelligence Engine ----------
const detectSchema = z.object({
  algorithms: z
    .array(
      z.enum([
        'exact_duplicate',
        'near_duplicate',
        'tfidf_similarity',
        'isolation_forest',
        'local_outlier_factor',
        'statistical_anomaly',
        'label_inconsistency',
      ])
    )
    .optional(),
  thresholds: z
    .object({
      exact_duplicate: z.number().min(0.5).max(1).optional(),
      near_duplicate: z.number().min(0.3).max(0.99).optional(),
      tfidf_similarity: z.number().min(0.1).max(0.99).optional(),
      isolation_forest: z.number().min(0.3).max(0.95).optional(),
      local_outlier_factor: z.number().min(1.05).max(4).optional(),
      statistical_anomaly: z.number().min(1.0).max(5).optional(),
      label_inconsistency: z.number().min(0.2).max(0.95).optional(),
    })
    .optional(),
});

apiRouter.post('/experiments/:id/detect', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });
  const parsed = detectSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid detection configuration.' });
  }

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp) return res.status(404).json({ error: 'Experiment not found.' });

    const targetVerId = exp.poisonedVersionId ?? exp.originalVersionId;
    if (!targetVerId) return res.status(400).json({ error: 'No dataset version to analyze.' });

    const [targetVer] = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.id, targetVerId))
      .limit(1);
    if (!targetVer) return res.status(404).json({ error: 'Dataset version not found.' });

    const samples = targetVer.samplesJson as unknown as SampleRecord[];
    const mergedThresholds = {
      ...DEFAULT_DETECTION_THRESHOLDS,
      ...(parsed.data.thresholds ?? {}),
    };

    const output = runDetectionPipeline({
      experimentId: exp.id,
      samples,
      algorithms: parsed.data.algorithms as DetectionAlgorithm[] | undefined,
      thresholds: mergedThresholds,
      randomSeed: exp.randomSeed,
    });

    // Save updated sample anomaly scores & 3D coordinates onto the working version
    await db
      .update(datasetVersions)
      .set({
        samplesJson: output.updatedSamples as unknown as Record<string, unknown>[],
      })
      .where(eq(datasetVersions.id, targetVer.id));

    // Persist detection findings transactionally
    await db.delete(detectionFindings).where(eq(detectionFindings.experimentId, exp.id));
    let insertedFindings: typeof detectionFindings.$inferSelect[] = [];
    if (output.findings.length > 0) {
      // Insert in chunks of 200 to stay well within parameter limits
      for (let i = 0; i < output.findings.length; i += 200) {
        const chunk = output.findings.slice(i, i + 200);
        const rows = await db
          .insert(detectionFindings)
          .values(
            chunk.map((f) => ({
              experimentId: exp.id,
              sampleId: f.sampleId,
              sampleText: f.sampleText,
              sampleLabel: f.sampleLabel,
              algorithm: f.algorithm,
              anomalyScore: f.anomalyScore,
              threshold: f.threshold,
              isFlagged: f.isFlagged,
              isSimulatedPoison: f.isSimulatedPoison,
              reviewStatus: f.reviewStatus,
              explanation: f.explanation,
              evidence: f.evidence as unknown as Record<string, unknown>,
              similarSampleIds: f.similarSampleIds,
              recommendedAction: f.recommendedAction,
            }))
          )
          .returning();
        insertedFindings = insertedFindings.concat(rows);
      }
    }

    const updatedLogs = [
      ...(exp.logs ?? []),
      {
        timestamp: new Date().toISOString(),
        stage: 'detection',
        message: `Detection pipeline completed in ${output.summary.processingTimeMs} ms: ${output.summary.uniqueFlaggedSamples} unique suspicious samples flagged (${output.summary.totalFindings} total algorithm findings).`,
      },
    ];

    const [updatedExp] = await db
      .update(experiments)
      .set({
        status: 'detected',
        detectionConfig: {
          algorithms: parsed.data.algorithms ?? Object.keys(DEFAULT_DETECTION_THRESHOLDS),
          thresholds: mergedThresholds,
        },
        detectionSummary: output.summary as unknown as Record<string, unknown>,
        logs: updatedLogs,
        updatedAt: new Date(),
      })
      .where(eq(experiments.id, exp.id))
      .returning();

    await logAudit(
      req.user!.id,
      'detection',
      `Executed 7-algorithm detection on ${exp.experimentUid}`,
      {
        uniqueFlaggedSamples: output.summary.uniqueFlaggedSamples,
        totalFindings: output.summary.totalFindings,
        detectionRate: output.summary.detectionRate,
      },
      exp.id
    );

    return res.json({
      experiment: {
        ...updatedExp,
        createdAt: updatedExp.createdAt.toISOString(),
        updatedAt: updatedExp.updatedAt.toISOString(),
      },
      summary: output.summary,
      samples: output.updatedSamples,
      findings: insertedFindings.map((f) => ({
        ...f,
        createdAt: f.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Detection error:', err);
    return res.status(500).json({ error: 'Detection pipeline execution failed.' });
  }
});

// ---------- Manual Finding Review / False-Positive Triage ----------
const reviewFindingSchema = z.object({
  reviewStatus: z.enum([
    'pending',
    'confirmed_anomaly',
    'false_positive',
    'quarantined',
    'restored',
  ]),
});

apiRouter.patch('/findings/:id/review', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid finding ID.' });
  const parsed = reviewFindingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid review status.' });

  try {
    const [finding] = await db
      .select()
      .from(detectionFindings)
      .where(eq(detectionFindings.id, id))
      .limit(1);
    if (!finding) return res.status(404).json({ error: 'Finding not found.' });

    const [exp] = await db
      .select()
      .from(experiments)
      .where(
        and(eq(experiments.id, finding.experimentId), eq(experiments.userId, req.user!.id))
      )
      .limit(1);
    if (!exp) return res.status(403).json({ error: 'Access denied.' });

    const [updated] = await db
      .update(detectionFindings)
      .set({ reviewStatus: parsed.data.reviewStatus })
      .where(eq(detectionFindings.id, id))
      .returning();

    await logAudit(
      req.user!.id,
      'detection',
      `Reviewed sample ${finding.sampleId} as ${parsed.data.reviewStatus}`,
      { findingId: id, algorithm: finding.algorithm },
      exp.id
    );

    return res.json({
      finding: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Review finding error:', err);
    return res.status(500).json({ error: 'Failed to update finding review status.' });
  }
});

// ---------- Mitigation Laboratory ----------
const mitigateSchema = z.object({
  strategy: z.enum([
    'quarantine_flagged',
    'threshold_filter',
    'deduplicate_only',
    'manual_selection',
  ]),
  scoreThreshold: z.number().min(0.1).max(1).optional(),
  selectedSampleIds: z.array(z.string().max(64)).optional(),
});

apiRouter.post('/experiments/:id/mitigate', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });
  const parsed = mitigateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid mitigation configuration.' });

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp) return res.status(404).json({ error: 'Experiment not found.' });

    const sourceVerId = exp.poisonedVersionId ?? exp.originalVersionId;
    if (!sourceVerId) return res.status(400).json({ error: 'No source version available.' });

    const [sourceVer] = await db
      .select()
      .from(datasetVersions)
      .where(eq(datasetVersions.id, sourceVerId))
      .limit(1);
    if (!sourceVer) return res.status(404).json({ error: 'Source version missing.' });

    const samples = sourceVer.samplesJson as unknown as SampleRecord[];
    const output = runMitigation({
      samples,
      strategy: parsed.data.strategy,
      scoreThreshold: parsed.data.scoreThreshold,
      selectedSampleIds: parsed.data.selectedSampleIds,
      randomSeed: exp.randomSeed,
    });

    const existingVersions = await db
      .select({ versionNumber: datasetVersions.versionNumber })
      .from(datasetVersions)
      .where(eq(datasetVersions.datasetId, exp.datasetId))
      .orderBy(desc(datasetVersions.versionNumber));
    const nextVerNum = (existingVersions[0]?.versionNumber ?? 1) + 1;

    const [mitigatedVer] = await db
      .insert(datasetVersions)
      .values({
        versionUid: shortUid('VER'),
        datasetId: exp.datasetId,
        parentVersionId: sourceVer.id,
        versionNumber: nextVerNum,
        stage: 'mitigated',
        label: `Mitigated (${parsed.data.strategy}) v${nextVerNum}`,
        sampleCount: output.cleanExportSamples.length,
        samplesJson: output.mitigatedVersionSamples as unknown as Record<string, unknown>[],
        metadata: {
          strategy: parsed.data.strategy,
          quarantinedCount: output.summary.quarantinedCount,
          remainingCount: output.summary.remainingCount,
        },
      })
      .returning();

    // Sync quarantined review status on matching findings
    if (output.summary.quarantinedSampleIds.length > 0) {
      const quarantinedSet = new Set(output.summary.quarantinedSampleIds);
      const expFindings = await db
        .select()
        .from(detectionFindings)
        .where(eq(detectionFindings.experimentId, exp.id));
      for (const f of expFindings) {
        if (quarantinedSet.has(f.sampleId) && f.reviewStatus === 'pending') {
          await db
            .update(detectionFindings)
            .set({ reviewStatus: 'quarantined' })
            .where(eq(detectionFindings.id, f.id));
        }
      }
    }

    const updatedLogs = [
      ...(exp.logs ?? []),
      {
        timestamp: new Date().toISOString(),
        stage: 'mitigation',
        message: `Mitigation (${parsed.data.strategy}) quarantined ${output.summary.quarantinedCount} samples; ${output.summary.remainingCount} samples retained in version ${mitigatedVer.versionUid}. Original dataset untouched.`,
      },
    ];

    const [updatedExp] = await db
      .update(experiments)
      .set({
        status: 'mitigated',
        mitigatedVersionId: mitigatedVer.id,
        mitigationSummary: output.summary as unknown as Record<string, unknown>,
        logs: updatedLogs,
        updatedAt: new Date(),
      })
      .where(eq(experiments.id, exp.id))
      .returning();

    await logAudit(
      req.user!.id,
      'mitigation',
      `Applied ${parsed.data.strategy} mitigation to ${exp.experimentUid}`,
      {
        quarantinedCount: output.summary.quarantinedCount,
        remainingCount: output.summary.remainingCount,
        versionUid: mitigatedVer.versionUid,
      },
      exp.id
    );

    return res.json({
      experiment: {
        ...updatedExp,
        createdAt: updatedExp.createdAt.toISOString(),
        updatedAt: updatedExp.updatedAt.toISOString(),
      },
      summary: output.summary,
      samples: output.mitigatedVersionSamples,
      mitigatedVersionId: mitigatedVer.id,
    });
  } catch (err) {
    console.error('Mitigation error:', err);
    return res.status(500).json({ error: 'Mitigation execution failed.' });
  }
});

// ---------- Reproducible Model Training & Evaluation ----------
apiRouter.post('/experiments/:id/evaluate', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp || !exp.originalVersionId) {
      return res.status(404).json({ error: 'Experiment not found.' });
    }

    const loadSamples = async (verId: number | null): Promise<SampleRecord[] | null> => {
      if (!verId) return null;
      const [row] = await db
        .select()
        .from(datasetVersions)
        .where(eq(datasetVersions.id, verId))
        .limit(1);
      return row ? (row.samplesJson as unknown as SampleRecord[]) : null;
    };

    const [originalSamples, poisonedSamples, mitigatedSamples] = await Promise.all([
      loadSamples(exp.originalVersionId),
      loadSamples(exp.poisonedVersionId),
      loadSamples(exp.mitigatedVersionId),
    ]);

    if (!originalSamples) {
      return res.status(400).json({ error: 'Original dataset version missing.' });
    }

    const detSummary = exp.detectionSummary as DetectionSummary | null;
    const evaluation = runModelEvaluation({
      originalSamples,
      poisonedSamples,
      mitigatedSamples,
      attackConfig: exp.attackConfig as AttackConfig | null,
      detectionRate: detSummary?.detectionRate ?? null,
      randomSeed: exp.randomSeed,
    });

    const updatedLogs = [
      ...(exp.logs ?? []),
      {
        timestamp: new Date().toISOString(),
        stage: 'evaluation',
        message: evaluation.canTrain
          ? `Model evaluation completed in ${evaluation.trainingTimeMs} ms (Clean Acc: ${((evaluation.clean?.accuracy ?? 0) * 100).toFixed(1)}%${evaluation.poisoned ? `, Poisoned Acc: ${(evaluation.poisoned.accuracy * 100).toFixed(1)}%` : ''}${evaluation.mitigated ? `, Mitigated Acc: ${(evaluation.mitigated.accuracy * 100).toFixed(1)}%` : ''}).`
          : `Model evaluation skipped: ${evaluation.limitationNote}`,
      },
    ];

    const [updatedExp] = await db
      .update(experiments)
      .set({
        status: 'evaluated',
        evaluationResults: evaluation as unknown as Record<string, unknown>,
        logs: updatedLogs,
        updatedAt: new Date(),
      })
      .where(eq(experiments.id, exp.id))
      .returning();

    await logAudit(
      req.user!.id,
      'evaluation',
      `Evaluated models for ${exp.experimentUid}`,
      {
        canTrain: evaluation.canTrain,
        cleanAccuracy: evaluation.clean?.accuracy ?? null,
        poisonedAccuracy: evaluation.poisoned?.accuracy ?? null,
        mitigatedAccuracy: evaluation.mitigated?.accuracy ?? null,
      },
      exp.id
    );

    return res.json({
      experiment: {
        ...updatedExp,
        createdAt: updatedExp.createdAt.toISOString(),
        updatedAt: updatedExp.updatedAt.toISOString(),
      },
      evaluation,
    });
  } catch (err) {
    console.error('Model evaluation error:', err);
    return res.status(500).json({ error: 'Model evaluation failed.' });
  }
});

apiRouter.get('/experiments/:id/export-json', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid experiment ID.' });

  try {
    const [exp] = await db
      .select()
      .from(experiments)
      .where(and(eq(experiments.id, id), eq(experiments.userId, req.user!.id)))
      .limit(1);
    if (!exp) return res.status(404).json({ error: 'Experiment not found.' });

    const findings = await db
      .select()
      .from(detectionFindings)
      .where(eq(detectionFindings.experimentId, exp.id));

    const safeId = exp.experimentUid.replace(/[^A-Za-z0-9_-]/g, '');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${safeId}_bundle.json"`);
    return res.send(JSON.stringify({ experiment: exp, findings }, null, 2));
  } catch (err) {
    console.error('Experiment export error:', err);
    return res.status(500).json({ error: 'Failed to export experiment.' });
  }
});

apiRouter.get('/audit-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, req.user!.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);

    return res.json({
      logs: logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Audit logs error:', err);
    return res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});
