# 🛡️ DATASHIELD AI
### Detect. Defend. Preserve AI Integrity.

**An Intelligent Data Poisoning Detection and Mitigation Framework for Large Language Models (LLMs).**

<p align="center">
  <strong>AI Security · Machine Learning · Cybersecurity · Data Integrity</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Project-DATASHIELD%20AI-00BCD4?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Domain-AI%20Security-172A46?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Status-Under%20Development-orange?style=for-the-badge" />
</p>

---

## 📌 Overview

**DATASHIELD AI** is an AI security research platform designed to investigate, detect, analyze and mitigate data poisoning attacks targeting Large Language Model training datasets.

Data poisoning is a serious threat to machine learning systems. Manipulated training samples can influence model behaviour, introduce vulnerabilities, reduce prediction reliability and compromise AI system integrity.

DATASHIELD AI provides an integrated research environment for controlled poisoning experiments, anomaly detection, explainable analysis, data mitigation and model performance evaluation.

The platform combines machine learning algorithms, dataset analytics, interactive 3D visualization and experimental reporting in a unified application.

## 🎯 Project Objectives

- Understand different data poisoning techniques affecting LLMs.
- Simulate controlled poisoning scenarios.
- Identify suspicious and anomalous training samples.
- Apply machine learning-based detection techniques.
- Explain why samples are flagged.
- Mitigate suspicious data through filtering and quarantine.
- Evaluate model performance before and after mitigation.
- Improve awareness of trustworthy and secure AI development.

## ✨ Core Features

| Module | Description |
|---|---|
| 🖥️ Security Command Center | Centralized security and dataset monitoring |
| 📂 Dataset Laboratory | Upload, inspect, preprocess and manage datasets |
| ⚠️ Attack Simulation | Controlled data poisoning experiments |
| 🔍 Detection Engine | Multiple anomaly and similarity detection techniques |
| 🧠 Explainable AI | Inspection and explanation of suspicious samples |
| 🛡️ Mitigation Laboratory | Quarantine, filtering and dataset cleaning |
| 🌐 3D Feature Space | Interactive 3D dataset visualization |
| 📊 Model Evaluation | Performance measurement and comparison |
| 🧪 Experiment Management | Save, track and reproduce experiments |
| 📈 Research Analytics | Interactive research graphs and metrics |
| 📄 PDF Reports | Generate downloadable experiment reports |

## 🔬 Research Methodology

The platform follows a structured experimental workflow:

```text
       DATASET COLLECTION
               |
               ▼
       DATA PREPROCESSING
               |
               ▼
      ATTACK SIMULATION
               |
               ▼
       POISON DETECTION
               |
               ▼
      EXPLAINABLE ANALYSIS
               |
               ▼
       DATA MITIGATION
               |
               ▼
       MODEL EVALUATION
               |
               ▼
       RESULTS & REPORTS
```

### Detection Techniques

The planned detection framework includes:

- Exact duplicate detection
- Near-duplicate detection
- TF-IDF similarity analysis
- Isolation Forest
- Local Outlier Factor
- Statistical anomaly detection
- Label inconsistency analysis

### Controlled Attack Simulations

- Label-flipping attacks
- Trigger-based text poisoning
- Clean-label poisoning demonstrations
- Duplicate-data injection
- Targeted sample manipulation

*Anomaly detection results must be reviewed carefully. An anomalous sample is not automatically a malicious sample.*

## 🏗️ System Architecture

DATASHIELD AI is designed around a modular architecture.

```text
┌─────────────────────────────────────┐
│          REACT FRONTEND             │
│                                     │
│ Dashboard | Dataset Lab | Analytics │
│ 3D Views  | Experiments | Reports   │
└──────────────────┬──────────────────┘
                   │
                   ▼
┌─────────────────────────────────────┐
│            FASTAPI BACKEND          │
│                                     │
│ Dataset APIs | Experiment APIs      │
│ Detection APIs | Mitigation APIs    │
└──────────────────┬──────────────────┘
                   │
                   ▼
┌─────────────────────────────────────┐
│       MACHINE LEARNING ENGINE       │
│                                     │
│ Scikit-learn | PyTorch              │
│ NLP Processing | Detection Models   │
└──────────────────┬──────────────────┘
                   │
                   ▼
┌─────────────────────────────────────┐
│         DATA & STORAGE LAYER        │
│                                     │
│ PostgreSQL | Dataset Storage        │
│ Experiment Records | Audit Logs     │
└─────────────────────────────────────┘
```

## 🛠️ Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Framer Motion
- Three.js
- React Three Fiber
- Drei
- Recharts
- Lucide React

### Backend
- Python
- FastAPI
- Pydantic
- Pandas
- NumPy

### Machine Learning and NLP
- Scikit-learn
- PyTorch
- Hugging Face Transformers

### Database and Testing
- PostgreSQL
- SQLAlchemy
- Pytest
- Vitest
- Playwright

*The technologies listed describe the intended platform stack; individual integrations and modules are subject to implementation and verification.*

## 📂 Project Structure

The intended modular organization is:

```text
DATASHIELD-AI/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── dashboard/
│   │   ├── visualization/
│   │   ├── services/
│   │   └── styles/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── services/
│   │   ├── detection/
│   │   ├── mitigation/
│   │   └── evaluation/
│   ├── tests/
│   └── requirements.txt
│
├── datasets/
├── experiments/
├── reports/
├── docs/
├── .env.example
├── .gitignore
└── README.md
```

*The actual repository structure should be updated to match the implemented files.*

## ⚙️ Installation and Setup

### Prerequisites

- Node.js
- npm
- Python 3.10+
- Git
- PostgreSQL (if using persistent database storage)

### 1. Clone the repository

```bash
git clone https://github.com/hariharanr756-pixel/datashield-ai.git

cd datashield-ai
```

### 2. Install frontend dependencies

```bash
cd frontend
npm install
```

### 3. Start the frontend

```bash
npm run dev
```

### 4. Configure the backend

Open another terminal:

```bash
cd backend

python -m venv venv
```

Activate the environment.

Windows:

```powershell
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 5. Start the backend

```bash
uvicorn app.main:app --reload
```

### 6. Access the application

Frontend:

```text
http://localhost:5173
```

Backend API:

```text
http://localhost:8000
```

API documentation:

```text
http://localhost:8000/docs
```

**Note:** These commands assume the corresponding frontend and backend structure exists. Adjust paths and configuration to match the actual repository.

## 📊 Evaluation Metrics

The research framework aims to evaluate:

| Metric | Purpose |
|---|---|
| Accuracy | Overall prediction correctness |
| Precision | Correctness of positive predictions |
| Recall | Ability to identify positive samples |
| F1-score | Balance between precision and recall |
| False Positive Rate | Incorrect suspicious-sample identification |
| Detection Rate | Identification of controlled poisoned samples |
| Attack Success Rate | Effectiveness of applicable backdoor experiments |
| Mitigation Effectiveness | Reduction in poisoning impact |

All reported metrics should be generated from reproducible experiments, not fabricated demonstrations.

## 🔐 Security and Reliability

DATASHIELD AI emphasizes:

- Dataset integrity.
- Secure file handling.
- Input validation.
- Reproducible experiments.
- Dataset version preservation.
- Reversible mitigation operations.
- Audit logging.
- Explainable detection.
- Responsible AI research.

## 🚀 Future Development

Potential extensions include:

- Advanced transformer-based anomaly detection.
- More robust poisoning detection methods.
- Larger-scale LLM evaluation.
- Advanced backdoor analysis.
- Explainable machine learning improvements.
- Distributed dataset analysis.
- Additional research benchmarks.

## 🎓 Research Significance

DATASHIELD AI aims to demonstrate how data integrity and poisoning mitigation contribute to trustworthy artificial intelligence.

By combining controlled attack simulations, machine learning-based detection, explainability and mitigation, the platform provides a structured environment for studying security challenges in modern language models.

## 👨‍💻 Project Information

**Project:** DATASHIELD AI

**Full Title:** Understanding and Mitigating Data Poisoning in Large Language Models (LLMs).

**Domain:** Artificial Intelligence, Machine Learning and Cybersecurity.

**Development Environment:** Google AI Studio.

**Repository:** [github.com/hariharanr756-pixel/datashield-ai](https://github.com/hariharanr756-pixel/datashield-ai)

## 📜 License

This project is intended for academic research and educational purposes.

A formal open-source license can be added after confirming project ownership and third-party dependency licensing.

---

<p align="center">
  <strong>DATASHIELD AI</strong><br/>
  Detect. Defend. Preserve AI Integrity.
  <br/><br/>
  <sub>Building a more secure and trustworthy AI ecosystem.</sub>
</p>
