"""
XGBoost model training on synthetic supply chain data.
Generates one model:
  - xgboost_model.pkl  → predicts if shipment will be delayed (binary)

Run once to generate trained model files:
    python -m app.ml.train_xgboost
"""
import joblib
from pathlib import Path
# pyrefly: ignore [missing-import]
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

from app.ml.train import generate_synthetic_data, FEATURE_COLS

# ── Output directory ──────────────────────────────────────────────────────────
MODEL_DIR = Path(__file__).parent / "saved_models"
MODEL_DIR.mkdir(exist_ok=True)


def train_and_save_xgboost():
    """Train XGBoost classifier and save to disk."""
    print("[INFO] Generating synthetic training data (n=3000)...")
    # Same seed and generation logic as RF model
    df = generate_synthetic_data(3000)

    X     = df[FEATURE_COLS]
    y_cls = df["is_delayed"]

    # Use the same split logic
    X_train, X_test, y_cls_train, y_cls_test = train_test_split(
        X, y_cls, test_size=0.20, random_state=42, stratify=y_cls
    )

    # ── Classifier: will shipment be delayed? ─────────────────────────────────
    print("[INFO] Training XGBoost Classifier...")
    # Scale positive weights if classes are imbalanced
    neg_class = (y_cls_train == 0).sum()
    pos_class = (y_cls_train == 1).sum()
    scale_pos_weight = neg_class / pos_class if pos_class > 0 else 1.0

    classifier = XGBClassifier(
        n_estimators=200,
        max_depth=6,
        learning_rate=0.1,
        scale_pos_weight=scale_pos_weight,
        random_state=42,
        n_jobs=-1,
        eval_metric="logloss"
    )
    classifier.fit(X_train, y_cls_train)
    cls_preds = classifier.predict(X_test)
    print(classification_report(y_cls_test, cls_preds, target_names=["On Time", "Delayed"]))

    # -- Save model
    joblib.dump(classifier, MODEL_DIR / "xgboost_model.pkl")
    print(f"[OK] XGBoost model saved to {MODEL_DIR}")


if __name__ == "__main__":
    train_and_save_xgboost()
