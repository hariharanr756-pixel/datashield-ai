# DATASHIELD AI — Installation, Local Development & Deployment Guide

## Architecture Overview

DATASHIELD AI ships with:
1. **React + TypeScript + Vite Frontend (`src/`)** — Enterprise landing site, Security Command Center, Dataset Laboratory, Attack Simulation Lab, 7-Algorithm Detection Engine, Explainable AI Inspector, Mitigation Lab, Interactive Three.js 3D Explorer, Model Evaluation Center, Research Analytics, Experiment Management, and Academic PDF Report Generator.
2. **PostgreSQL + Drizzle ORM Persistence (`src/db/`)** — Relational schema for users, datasets, immutable dataset versions, experiments, detection findings, and audit logs.
3. **Full-Stack Express + ML Engine (`server.ts`, `src/server/`)** — Live server on port `3000` executing real TF-IDF, Jaccard, Isolation Forest, Local Outlier Factor, Z-score statistical analysis, Label Inconsistency detection, controlled poisoning simulations, reversible mitigation, and leakage-free Softmax Logistic Regression evaluation.
4. **Python FastAPI Reference Service (`backend/`)** — Standalone FastAPI + Scikit-learn + SQLAlchemy service for external Python/PyTorch/Hugging Face model execution.

## Local Development

```bash
npm install
npm run dev
```

Run automated tests:

```bash
npm test
npm run lint
npm run build
```

## Optional External Python FastAPI Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```
