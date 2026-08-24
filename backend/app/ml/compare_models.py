import json
import time
import joblib
from pathlib import Path
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix
from sklearn.model_selection import train_test_split

from app.ml.train import generate_synthetic_data, FEATURE_COLS
# pyrefly: ignore [missing-import]
from xgboost import XGBClassifier
from sklearn.ensemble import RandomForestClassifier

MODEL_DIR = Path(__file__).parent / "saved_models"
MODEL_DIR.mkdir(exist_ok=True)

def train_and_measure(model, X_train, y_train):
    start = time.time()
    model.fit(X_train, y_train)
    end = time.time()
    return end - start

def main():
    print("Generating synthetic data for comparison (n=3000)...")
    df = generate_synthetic_data(3000)

    X = df[FEATURE_COLS]
    y_cls = df["is_delayed"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y_cls, test_size=0.20, random_state=42, stratify=y_cls
    )

    print("Training models locally to measure training time fairly...")
    # RF Setup
    rf = RandomForestClassifier(
        n_estimators=200, max_depth=12, min_samples_leaf=5,
        class_weight="balanced", random_state=42, n_jobs=-1
    )
    rf_time = train_and_measure(rf, X_train, y_train)
    
    # XGBoost Setup
    neg_class = (y_train == 0).sum()
    pos_class = (y_train == 1).sum()
    scale_pos_weight = neg_class / pos_class if pos_class > 0 else 1.0

    xgb = XGBClassifier(
        n_estimators=200, max_depth=6, learning_rate=0.1,
        scale_pos_weight=scale_pos_weight, random_state=42, n_jobs=-1,
        eval_metric="logloss"
    )
    xgb_time = train_and_measure(xgb, X_train, y_train)

    # Evaluate RF
    rf_preds = rf.predict(X_test)
    rf_acc = accuracy_score(y_test, rf_preds)
    rf_prec = precision_score(y_test, rf_preds)
    rf_rec = recall_score(y_test, rf_preds)
    rf_f1 = f1_score(y_test, rf_preds)
    rf_cm = confusion_matrix(y_test, rf_preds)

    # Evaluate XGBoost
    xgb_preds = xgb.predict(X_test)
    xgb_acc = accuracy_score(y_test, xgb_preds)
    xgb_prec = precision_score(y_test, xgb_preds)
    xgb_rec = recall_score(y_test, xgb_preds)
    xgb_f1 = f1_score(y_test, xgb_preds)
    xgb_cm = confusion_matrix(y_test, xgb_preds)

    print("\n--- Model Comparison ---")
    print(f"{'Metric':<18} | {'Random Forest':<15} | {'XGBoost':<15}")
    print("-" * 52)
    print(f"{'Accuracy':<18} | {rf_acc*100:6.2f}%         | {xgb_acc*100:6.2f}%")
    print(f"{'Precision':<18} | {rf_prec:6.4f}          | {xgb_prec:6.4f}")
    print(f"{'Recall':<18} | {rf_rec:6.4f}          | {xgb_rec:6.4f}")
    print(f"{'F1-Score':<18} | {rf_f1:6.4f}          | {xgb_f1:6.4f}")
    print(f"{'Training Time (s)':<18} | {rf_time:6.4f}          | {xgb_time:6.4f}")
    print("-" * 52)
    print("Confusion Matrix - Random Forest:")
    print(rf_cm)
    print("Confusion Matrix - XGBoost:")
    print(xgb_cm)

    best_model_name = "XGBoost" if xgb_acc > rf_acc else "Random Forest"
    best_model_key = "xgboost" if xgb_acc > rf_acc else "rf"
    
    print("\nSummary:")
    print(f"Random Forest Accuracy : {rf_acc*100:.2f}%")
    print(f"XGBoost Accuracy       : {xgb_acc*100:.2f}%")
    print(f"\nBest Model: {best_model_name}")

    config_path = MODEL_DIR / "best_model_config.json"
    with open(config_path, "w") as f:
        json.dump({"best_model": best_model_key}, f, indent=4)
    print(f"\nSaved best model preference to {config_path}")

if __name__ == "__main__":
    main()
