"""
DATASHIELD AI — Python FastAPI Reference Backend
Implements the identical REST API contract using FastAPI, Pydantic v2,
Pandas, NumPy, and Scikit-learn for standalone Python/PyTorch/HuggingFace deployments.
"""

from datetime import datetime, timezone
from typing import Dict, List, Optional
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sklearn.ensemble import IsolationForest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.neighbors import LocalOutlierFactor

app = FastAPI(
    title="DATASHIELD AI — ML Security Backend",
    description="Intelligent Data Poisoning Detection and Mitigation Framework for LLMs",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
)


class SampleItem(BaseModel):
    id: str
    text: str
    label: str
    is_simulated_poison: bool = False


class DetectionRequest(BaseModel):
    samples: List[SampleItem]
    contamination: float = Field(default=0.12, ge=0.01, le=0.45)
    random_seed: int = 42


class EvaluationRequest(BaseModel):
    clean_samples: List[SampleItem]
    poisoned_samples: Optional[List[SampleItem]] = None
    mitigated_samples: Optional[List[SampleItem]] = None
    random_seed: int = 42


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "DATASHIELD AI FastAPI ML Service",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/ml/detect")
def run_sklearn_detection(payload: DetectionRequest):
    if len(payload.samples) < 6:
        raise HTTPException(status_code=400, detail="At least 6 samples are required.")

    texts = [s.text for s in payload.samples]
    vectorizer = TfidfVectorizer(max_features=500, ngram_range=(1, 2), stop_words="english")
    matrix = vectorizer.fit_transform(texts).toarray()

    iso = IsolationForest(
        n_estimators=100,
        contamination=payload.contamination,
        random_state=payload.random_seed,
    )
    iso_preds = iso.fit_predict(matrix)
    iso_scores = -iso.decision_function(matrix)

    n_neighbors = min(10, max(2, len(payload.samples) - 1))
    lof = LocalOutlierFactor(n_neighbors=n_neighbors, contamination=payload.contamination)
    lof_preds = lof.fit_predict(matrix)
    lof_scores = -lof.negative_outlier_factor_

    findings = []
    for idx, sample in enumerate(payload.samples):
        if iso_preds[idx] == -1:
            findings.append(
                {
                    "sample_id": sample.id,
                    "algorithm": "isolation_forest",
                    "anomaly_score": round(float(iso_scores[idx]), 4),
                    "is_simulated_poison": sample.is_simulated_poison,
                }
            )
        if lof_preds[idx] == -1:
            findings.append(
                {
                    "sample_id": sample.id,
                    "algorithm": "local_outlier_factor",
                    "anomaly_score": round(float(lof_scores[idx]), 4),
                    "is_simulated_poison": sample.is_simulated_poison,
                }
            )

    return {
        "analyzed": len(payload.samples),
        "finding_count": len(findings),
        "findings": findings,
    }


@app.post("/api/ml/evaluate")
def run_sklearn_evaluation(payload: EvaluationRequest):
    labels = sorted({s.label for s in payload.clean_samples if s.label})
    if len(labels) < 2 or len(payload.clean_samples) < 16:
        return {"can_train": False, "limitation": "Requires >= 16 samples and >= 2 classes."}

    ids = [s.id for s in payload.clean_samples]
    y_all = [s.label for s in payload.clean_samples]
    train_ids, test_ids = train_test_split(
        ids, test_size=0.2, random_state=payload.random_seed, stratify=y_all
    )
    test_id_set = set(test_ids)
    test_samples = [s for s in payload.clean_samples if s.id in test_id_set]

    def fit_eval(dataset: List[SampleItem]) -> Dict[str, object]:
        train_split = [s for s in dataset if s.id not in test_id_set]
        vec = TfidfVectorizer(max_features=600, ngram_range=(1, 2))
        x_train = vec.fit_transform([s.text for s in train_split])
        y_train = [s.label for s in train_split]
        clf = LogisticRegression(max_iter=500, random_state=payload.random_seed)
        clf.fit(x_train, y_train)

        x_test = vec.transform([s.text for s in test_samples])
        y_test = [s.label for s in test_samples]
        preds = clf.predict(x_test)
        prec, rec, f1, _ = precision_recall_fscore_support(
            y_test, preds, average="macro", zero_division=0
        )
        return {
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "precision": round(float(prec), 4),
            "recall": round(float(rec), 4),
            "f1_score": round(float(f1), 4),
            "confusion_matrix": confusion_matrix(y_test, preds, labels=labels).tolist(),
            "labels": labels,
        }

    return {
        "can_train": True,
        "clean": fit_eval(payload.clean_samples),
        "poisoned": fit_eval(payload.poisoned_samples) if payload.poisoned_samples else None,
        "mitigated": fit_eval(payload.mitigated_samples) if payload.mitigated_samples else None,
    }
