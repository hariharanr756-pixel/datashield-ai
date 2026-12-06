import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('researcher'),
  passwordHash: text('password_hash'),
  organization: text('organization').notNull().default('AI Security Research Lab'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const datasets = pgTable('datasets', {
  id: serial('id').primaryKey(),
  datasetUid: text('dataset_uid').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  sourceType: text('source_type').notNull().default('upload_csv'),
  isDemonstration: boolean('is_demonstration').notNull().default(false),
  textColumn: text('text_column').notNull().default('text'),
  labelColumn: text('label_column').notNull().default('label'),
  totalSamples: integer('total_samples').notNull().default(0),
  missingCount: integer('missing_count').notNull().default(0),
  duplicateCount: integer('duplicate_count').notNull().default(0),
  labelDistribution: jsonb('label_distribution').$type<Record<string, number>>().notNull().default({}),
  stats: jsonb('stats').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const datasetVersions = pgTable('dataset_versions', {
  id: serial('id').primaryKey(),
  versionUid: text('version_uid').notNull().unique(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  parentVersionId: integer('parent_version_id'),
  versionNumber: integer('version_number').notNull().default(1),
  stage: text('stage').notNull().default('original'),
  label: text('label').notNull().default('Original Ingestion'),
  sampleCount: integer('sample_count').notNull().default(0),
  samplesJson: jsonb('samples_json').$type<Record<string, unknown>[]>().notNull().default([]),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const experiments = pgTable('experiments', {
  id: serial('id').primaryKey(),
  experimentUid: text('experiment_uid').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  datasetId: integer('dataset_id')
    .references(() => datasets.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('created'),
  randomSeed: integer('random_seed').notNull().default(42),
  originalVersionId: integer('original_version_id').references(() => datasetVersions.id),
  poisonedVersionId: integer('poisoned_version_id').references(() => datasetVersions.id),
  mitigatedVersionId: integer('mitigated_version_id').references(() => datasetVersions.id),
  attackConfig: jsonb('attack_config').$type<Record<string, unknown> | null>(),
  detectionConfig: jsonb('detection_config').$type<Record<string, unknown> | null>(),
  detectionSummary: jsonb('detection_summary').$type<Record<string, unknown> | null>(),
  mitigationSummary: jsonb('mitigation_summary').$type<Record<string, unknown> | null>(),
  evaluationResults: jsonb('evaluation_results').$type<Record<string, unknown> | null>(),
  logs: jsonb('logs').$type<Array<{ timestamp: string; stage: string; message: string }>>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const detectionFindings = pgTable('detection_findings', {
  id: serial('id').primaryKey(),
  experimentId: integer('experiment_id')
    .references(() => experiments.id, { onDelete: 'cascade' })
    .notNull(),
  sampleId: text('sample_id').notNull(),
  sampleText: text('sample_text').notNull(),
  sampleLabel: text('sample_label').notNull().default(''),
  algorithm: text('algorithm').notNull(),
  anomalyScore: real('anomaly_score').notNull(),
  threshold: real('threshold').notNull(),
  isFlagged: boolean('is_flagged').notNull().default(true),
  isSimulatedPoison: boolean('is_simulated_poison').notNull().default(false),
  reviewStatus: text('review_status').notNull().default('pending'),
  explanation: text('explanation').notNull(),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull().default({}),
  similarSampleIds: jsonb('similar_sample_ids').$type<string[]>().notNull().default([]),
  recommendedAction: text('recommended_action').notNull().default('manual_review'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  experimentId: integer('experiment_id').references(() => experiments.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  category: text('category').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  datasets: many(datasets),
  experiments: many(experiments),
  auditLogs: many(auditLogs),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  owner: one(users, {
    fields: [datasets.userId],
    references: [users.id],
  }),
  versions: many(datasetVersions),
  experiments: many(experiments),
}));

export const datasetVersionsRelations = relations(datasetVersions, ({ one }) => ({
  dataset: one(datasets, {
    fields: [datasetVersions.datasetId],
    references: [datasets.id],
  }),
}));

export const experimentsRelations = relations(experiments, ({ one, many }) => ({
  owner: one(users, {
    fields: [experiments.userId],
    references: [users.id],
  }),
  dataset: one(datasets, {
    fields: [experiments.datasetId],
    references: [datasets.id],
  }),
  findings: many(detectionFindings),
  auditLogs: many(auditLogs),
}));

export const detectionFindingsRelations = relations(detectionFindings, ({ one }) => ({
  experiment: one(experiments, {
    fields: [detectionFindings.experimentId],
    references: [experiments.id],
  }),
}));
