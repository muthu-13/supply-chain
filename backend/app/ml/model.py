"""
Unified ML Model inference wrapper for Random Forest and XGBoost.
"""
import logging
import pandas as pd
from pathlib import Path
import numpy as np
import time

logger = logging.getLogger(__name__)

MODEL_DIR = Path(__file__).parent / "saved_models"

_rf_classifier = None
_xgb_classifier = None
_feature_cols = None


def _load_models() -> bool:
    global _rf_classifier, _xgb_classifier, _feature_cols
    try:
        import joblib
    except ImportError:
        logger.warning("joblib not installed — ML model unavailable.")
        return False

    rf_path = MODEL_DIR / "delay_classifier.pkl"
    xgb_path = MODEL_DIR / "xgboost_model.pkl"
    feat_path = MODEL_DIR / "feature_cols.pkl"

    if feat_path.exists():
        _feature_cols = joblib.load(feat_path)
        if rf_path.exists():
            _rf_classifier = joblib.load(rf_path)
        if xgb_path.exists():
            _xgb_classifier = joblib.load(xgb_path)
        return True
    return False


def _score_to_level(score: float) -> str:
    """Convert numeric risk score (0–100) to categorical level."""
    if score >= 67:
        return "High"
    elif score >= 34:
        return "Medium"
    else:
        return "Low"


def _derive_metrics(predicted_class: int, confidence: float) -> tuple:
    """
    Derives UI metrics (risk_score, delay_days) based on predicted class (0=Low, 1=Medium, 2=High).
    Returns (risk_score, delay_days).
    """
    if predicted_class == 2:
        # High Risk
        risk_score = 60 + (confidence * 40.0) # max 100
        delay_days = 5.0 + (confidence * 10.0)
    elif predicted_class == 1:
        # Medium Risk
        risk_score = 30 + (confidence * 30.0) # max 60
        delay_days = 2.0 + (confidence * 3.0)
    else:
        # Low Risk
        risk_score = confidence * 30.0 # max 30
        delay_days = 0.0

    return min(risk_score, 100.0), delay_days


def predict_delay(features: dict) -> dict:
    global _rf_classifier, _feature_cols

    if _rf_classifier is None:
        loaded = _load_models()
        if not loaded or _rf_classifier is None:
            return {"error": "Model not loaded", "model_available": False}

    try:
        row = {col: [features.get(col, 0)] for col in _feature_cols}
        X = pd.DataFrame(row)

        start_time = time.time()
        proba = _rf_classifier.predict_proba(X)[0]
        pred_class = int(_rf_classifier.predict(X)[0])
        confidence = float(proba[pred_class])
        confidence = max(0.0, min(1.0, confidence))
        end_time = time.time()
        prediction_time = (end_time - start_time) * 1000  # in ms

        risk_score, predicted_days = _derive_metrics(pred_class, confidence)
        risk_level = _score_to_level(risk_score)

        return {
            "delay_probability": round(confidence, 4),
            "predicted_delay_days": round(predicted_days, 1),
            "risk_score": round(risk_score, 1),
            "risk_level": risk_level,
            "prediction_time": round(prediction_time, 2),
            "confidence": round(confidence, 4),
            "suggestions": [],
            "model_available": True,
        }
    except Exception as exc:
        logger.error(f"Inference failed: {exc}")
        return {"error": str(exc), "model_available": False}


def predict_compare(features: dict) -> dict:
    global _rf_classifier, _xgb_classifier, _feature_cols

    if _rf_classifier is None or _xgb_classifier is None:
        loaded = _load_models()
        if not loaded:
            return {"error": "Models not loaded"}

    try:
        row = {col: [features.get(col, 0)] for col in _feature_cols}
        X = pd.DataFrame(row)

        print("=========================================================")
        print("INPUT FEATURES")
        print("=========================================================")
        print(f"Distance:      {features.get('distance_km')}")
        print(f"Traffic:       {features.get('traffic_level')}")
        print(f"Weather:       {features.get('weather')}")
        print(f"News Severity: {features.get('news_severity')}")
        print(f"ETA:           {features.get('eta_hours')}")
        print(f"Encoded Feature Vector: {X.values.tolist()[0]}")
        print("=========================================================")

        results = {"rf": None, "xgboost": None}

        # Random Forest Evaluation
        if _rf_classifier:
            start_time = time.time()
            rf_pred = int(_rf_classifier.predict(X)[0])
            rf_proba = _rf_classifier.predict_proba(X)[0]
            rf_conf = float(rf_proba[rf_pred])
            end_time = time.time()
            rf_time = (end_time - start_time) * 1000
            
            # Bound probability validation
            rf_conf = max(0.0, min(1.0, rf_conf))

            print("RANDOM FOREST")
            print("=========================================================")
            print(f"predict():       {rf_pred}")
            print(f"predict_proba(): {rf_proba.tolist()}")
            print(f"Prediction:      {rf_pred}")
            print(f"Confidence:      {rf_conf * 100:.1f}%")
            print("=========================================================")

            rf_score, rf_days = _derive_metrics(rf_pred, rf_conf)
            results["rf"] = {
                "delay_probability": round(rf_conf, 4),
                "predicted_delay_days": round(rf_days, 1),
                "risk_score": round(rf_score, 1),
                "risk_level": _score_to_level(rf_score),
                "prediction_time": round(rf_time, 2),
                "confidence": round(rf_conf, 4),
            }

        # XGBoost Evaluation
        if _xgb_classifier:
            start_time = time.time()
            xgb_pred = int(_xgb_classifier.predict(X)[0])
            xgb_proba = _xgb_classifier.predict_proba(X)[0]
            xgb_conf = float(xgb_proba[xgb_pred])
            end_time = time.time()
            xgb_time = (end_time - start_time) * 1000
            
            # Bound probability validation
            xgb_conf = max(0.0, min(1.0, xgb_conf))

            print("XGBOOST")
            print("=========================================================")
            print(f"predict():       {xgb_pred}")
            print(f"predict_proba(): {xgb_proba.tolist()}")
            print(f"Prediction:      {xgb_pred}")
            print(f"Confidence:      {xgb_conf * 100:.1f}%")
            print("=========================================================")

            xgb_score, xgb_days = _derive_metrics(xgb_pred, xgb_conf)
            results["xgboost"] = {
                "delay_probability": round(xgb_conf, 4),
                "predicted_delay_days": round(xgb_days, 1),
                "risk_score": round(xgb_score, 1),
                "risk_level": _score_to_level(xgb_score),
                "prediction_time": round(xgb_time, 2),
                "confidence": round(xgb_conf, 4),
            }

        # Difference auto-explanation
        if _rf_classifier and _xgb_classifier and rf_pred != xgb_pred:
            print("PREDICTION DIFFERENCE DETECTED")
            print(f"Reason: Different learning algorithms (Ensemble Trees vs Gradient Boosting) often have different decision boundaries.")
            print(f"Class probability differences: RF gave class {rf_pred} at {rf_conf*100:.1f}%, XGB gave class {xgb_pred} at {xgb_conf*100:.1f}%.")
            print("=========================================================")

        return results
    except Exception as exc:
        logger.error(f"Compare inference failed: {exc}")
        return {"error": str(exc)}
