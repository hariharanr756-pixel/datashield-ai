import React from 'react';
import {
  ArrowRight,
  Database,
  Eye,
  FileText,
  GitBranch,
  Layers,
  Lock,
  ScanSearch,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { HeroNeuralNetwork3D } from '../components/three/HeroNeuralNetwork3D';
import { Button } from '../components/ui/primitives';

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterPlatform: () => void;
}

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Multi-Algorithm Detection Intelligence',
    description:
      'Runs seven complementary statistical, lexical, and geometric detectors—Exact & Near-Duplicate Shingling, TF-IDF Centroid Distance, Isolation Forest, Local Outlier Factor, Z-Score Lexical Analysis, and Label Inconsistency—in a unified pipeline.',
    icon: ScanSearch,
    span: 'lg:col-span-2',
  },
  {
    index: '02.',
    title: 'Controlled Poisoning Laboratory',
    description:
      'Reproducibly simulate label-flipping, trigger-based backdoors, clean-label feature collisions, duplicate injection, and targeted manipulation with deterministic random seeds.',
    icon: SlidersHorizontal,
    span: 'lg:col-span-1',
  },
  {
    index: '03.',
    title: 'Explainable AI Triage',
    description:
      'Every flagged sample surfaces exact anomaly scores against configurable thresholds, similar peer samples, feature evidence, and explicit confidence limitations prior to quarantine.',
    icon: Eye,
    span: 'lg:col-span-1',
  },
  {
    index: '04.',
    title: 'Reversible Mitigation & Versioning',
    description:
      'Original corpora remain immutable. Individual or bulk quarantine, threshold filtering, and deduplication generate versioned snapshots with complete PostgreSQL audit trails.',
    icon: GitBranch,
    span: 'lg:col-span-2',
  },
  {
    index: '05.',
    title: 'Leakage-Free Model Evaluation',
    description:
      'Stratified train/validation/test splits isolate clean evaluation sets prior to poisoning, comparing Clean, Poisoned, and Mitigated classifiers across accuracy, F1, confusion matrices, and Attack Success Rate.',
    icon: Layers,
    span: 'lg:col-span-2',
  },
  {
    index: '06.',
    title: 'Interactive 3D & Academic PDF Reporting',
    description:
      'Explore thousands of dataset samples in an interactive Three.js feature space and export formal research PDFs containing methodology, metrics, limitations, and experiment IDs.',
    icon: FileText,
    span: 'lg:col-span-1',
  },
];

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Ingest & Validate',
    summary: 'Upload CSV or JSON corpora with column mapping, missing-value auditing, normalization, and immutable Version 1 hashing.',
  },
  {
    step: '02',
    title: 'Simulate Attacks',
    summary: 'Branch a reproducible seeded version and inject controlled label flips, backdoor triggers, or clean-label perturbations.',
  },
  {
    step: '03',
    title: 'Detect & Explain',
    summary: 'Execute all seven detection algorithms, inspect per-sample XAI evidence, and triage false positives in 3D or tabular view.',
  },
  {
    step: '04',
    title: 'Mitigate & Version',
    summary: 'Quarantine confirmed anomalies, generate a cleaned dataset snapshot, and export verified CSV/JSON artifacts.',
  },
  {
    step: '05',
    title: 'Evaluate & Report',
    summary: 'Train clean, poisoned, and mitigated models against a held-out test set and compile an academic PDF research report.',
  },
];

export function LandingPage({ isAuthenticated, onEnterPlatform }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#050a14] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#050a14]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a href="#top" className="shrink-0">
            <BrandLogo />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#overview" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Methodology
            </a>
            <a href="#architecture" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
            <a href="#security" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="shrink-0">
            <Button onClick={onEnterPlatform} size="md">
              {isAuthenticated ? 'Open Workspace' : 'Launch Platform'}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section with Interactive 3D Neural Defense Visualization */}
        <section className="mx-auto max-w-7xl px-6 pt-14 pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-sm font-medium text-cyan-400">
                Detect. Defend. Preserve AI Integrity.
              </p>
              <h1
                className="font-display font-bold text-white tracking-tight leading-[1.12]"
                style={{ fontSize: 'clamp(2.25rem, 3.6vw, 3.35rem)', textWrap: 'balance' }}
              >
                Understanding and Mitigating Data Poisoning in Large Language Models
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                DATASHIELD AI is an enterprise security research platform for inspecting training corpora, executing reproducible poisoning simulations, running seven statistical and geometric anomaly detectors, and validating mitigation impact without test-set leakage.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Button onClick={onEnterPlatform} size="lg">
                  {isAuthenticated ? 'Open Security Command Center' : 'Access Research Platform'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <a
                  href="#architecture"
                  className="text-sm font-medium text-slate-300 hover:text-cyan-300 transition-colors whitespace-nowrap px-2 py-2"
                >
                  Inspect Architecture
                </a>
              </div>
              <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                <span>7 Detection Algorithms</span>
                <span aria-hidden="true">·</span>
                <span>5 Controlled Attack Modes</span>
                <span aria-hidden="true">·</span>
                <span>Immutable Dataset Versioning</span>
                <span aria-hidden="true">·</span>
                <span>PostgreSQL Audit Trail</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <HeroNeuralNetwork3D />
            </div>
          </div>
        </section>

        {/* Project Introduction & Problem Overview */}
        <section id="overview" className="border-t border-slate-800/70 bg-[#070e1c]">
          <div className="mx-auto max-w-7xl px-6 py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium text-cyan-400">Problem Overview</p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
                  Why training-corpus integrity is the weakest link in LLM security
                </h2>
              </div>
              <div className="lg:col-span-7 space-y-5 text-slate-300 text-sm sm:text-base leading-relaxed">
                <p>
                  Modern instruction-tuned Large Language Models ingest massive, heterogeneous corpora drawn from web crawls, contributor repositories, and third-party annotation pipelines. Modifying a small fraction of training rows—through covert trigger phrases, label inversions, duplicate amplification, or clean-label perturbations—can degrade decision boundaries or implant persistent backdoors while leaving surface-level data schemas intact.
                </p>
                <p>
                  DATASHIELD AI treats dataset hygiene as an auditable engineering discipline. Rather than presenting opaque black-box alerts, the platform separates uncalibrated anomaly scores from confirmed ground-truth simulations, enforces manual Explainable AI triage, preserves immutable original datasets, and measures actual downstream classifier recovery on held-out test splits.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Platform Capabilities (Asymmetric Bento Grid) */}
        <section id="capabilities" className="mx-auto max-w-7xl px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-cyan-400">Platform Capabilities</p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              End-to-end engineering modules for corpus defense
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-5">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.index}
                  className={`${cap.span} rounded-lg bg-[#0a1222] border border-slate-800/90 p-6 flex flex-col justify-between hover:border-slate-700 transition-colors`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-cyan-400">{cap.index}</span>
                      <Icon className="w-4 h-4 text-slate-400" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold text-white">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">
                      {cap.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Research Methodology & 5-Stage Pipeline */}
        <section id="workflow" className="border-t border-slate-800/70 bg-[#070e1c]">
          <div className="mx-auto max-w-7xl px-6 py-20">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-cyan-400">Research Methodology</p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Reproducible five-stage experimental workflow
              </h2>
              <p className="mt-3 text-sm text-slate-400 leading-relaxed">
                Every experiment receives a unique identifier, records deterministic random seeds, and tracks version lineage from raw ingestion through evaluation.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-5 gap-6">
              {WORKFLOW_STAGES.map((stage) => (
                <div key={stage.step} className="border-t border-slate-800 pt-5">
                  <div className="font-mono text-xs text-cyan-400">{stage.step}</div>
                  <h3 className="mt-2 font-display text-base font-semibold text-white">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                    {stage.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Technical Architecture & Security Guarantees */}
        <section id="architecture" className="mx-auto max-w-7xl px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium text-cyan-400">Technical Architecture</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Layered frontend, ML processing, and relational persistence
              </h2>
              <div className="divide-y divide-slate-800/80 border-y border-slate-800/80">
                <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4 text-sm font-medium text-white">
                    Interactive Frontend
                  </div>
                  <div className="sm:col-span-8 text-sm text-slate-400">
                    React 19, TypeScript, Tailwind CSS, Three.js WebGL instanced 3D explorer, Recharts analytics, and client-side academic PDF generation.
                  </div>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4 text-sm font-medium text-white">
                    ML & Detection Layer
                  </div>
                  <div className="sm:col-span-8 text-sm text-slate-400">
                    Server-side TF-IDF vectorization, Jaccard 3-gram shingling, Isolation Forest ensemble, Local Outlier Factor, robust Z-score analysis, k-NN label consistency, and L2 Softmax Logistic evaluation—paired with a standalone Python FastAPI + Scikit-learn reference backend.
                  </div>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4 text-sm font-medium text-white">
                    Database & Lineage
                  </div>
                  <div className="sm:col-span-8 text-sm text-slate-400">
                    PostgreSQL relational persistence via Drizzle ORM storing users, datasets, immutable version snapshots, per-finding triage state, evaluation matrices, and security audit logs.
                  </div>
                </div>
              </div>
            </div>

            <div id="security" className="lg:col-span-5 rounded-lg bg-[#0a1222] border border-slate-800/90 p-7 space-y-5">
              <div className="flex items-center gap-2.5 text-white font-display font-semibold text-base">
                <ShieldCheck className="w-5 h-5 text-cyan-400" />
                Security & Integrity Controls
              </div>
              <ul className="space-y-4 text-sm text-slate-300">
                <li className="flex items-start gap-3">
                  <Lock className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    Server-verified bearer authentication supporting both Google Sign-In and scrypt-hashed workspace accounts, with tokens kept strictly in memory.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Database className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    Strict file size enforcement, safe RFC-4180 CSV/JSON parsing without code execution, parameterized SQL queries, and user-scoped resource ownership checks.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <GitBranch className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                  <span>
                    Non-destructive dataset versioning guarantees original datasets are never overwritten and held-out test splits stay isolated from poisoning operations.
                  </span>
                </li>
              </ul>
              <div className="pt-3">
                <Button onClick={onEnterPlatform} className="w-full">
                  {isAuthenticated ? 'Continue to Workspace' : 'Sign In & Start Experiment'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Enterprise Footer */}
      <footer className="border-t border-slate-800/80 bg-[#040811]">
        <div className="mx-auto max-w-7xl px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <BrandLogo size="sm" />
            <p className="text-xs text-slate-500">
              Understanding and Mitigating Data Poisoning in Large Language Models · Detect. Defend. Preserve AI Integrity.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-slate-400">
            <a href="#overview" className="hover:text-white transition-colors">Overview</a>
            <a href="#capabilities" className="hover:text-white transition-colors">Capabilities</a>
            <a href="#workflow" className="hover:text-white transition-colors">Methodology</a>
            <button
              type="button"
              onClick={onEnterPlatform}
              className="text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              Launch Platform
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
