import os
import joblib
import pandas as pd
from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
# pyrefly: ignore [missing-import]
from xgboost import XGBClassifier

BASE_DIR = Path(__file__).parent
DATASET_PATH = BASE_DIR / "cleaned_dataset.csv"
MODEL_DIR = BASE_DIR / "saved_models"
MODEL_DIR.mkdir(exist_ok=True)

FEATURE_COLS = [
    "distance_km",
    "traffic_level",
    "weather",
    "news_severity",
    "eta_hours"
]

def train_unified_models():
    print("="*50)
    print("Unified ML Training Pipeline")
    print("="*50)
    
    # 1. Load Data
    print("\n[INFO] Loading dataset:", DATASET_PATH)
    df = pd.read_csv(DATASET_PATH)
    
    # 2. Extract Features and Target
    X = df[FEATURE_COLS]
    y = df["risk_level"]
    
    # Verify Target Labels
    unique_labels = sorted(y.unique().tolist())
    print(f"[INFO] Target labels detected: {unique_labels}")
    if unique_labels != [0, 1, 2]:
        print(f"[WARNING] Expected [0, 1, 2], got {unique_labels}. Check preprocessing.")
    
    # 3. Train/Test Split
    print("\n[INFO] Performing Train/Test Split (80/20, random_state=42)")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )
    
    # 4. Train Random Forest
    print("\n[INFO] Training Random Forest Classifier...")
    rf_clf = RandomForestClassifier(
        n_estimators=200, max_depth=12, min_samples_leaf=5,
        class_weight="balanced", random_state=42, n_jobs=-1
    )
    rf_clf.fit(X_train, y_train)
    rf_path = MODEL_DIR / "delay_classifier.pkl"
    joblib.dump(rf_clf, rf_path)
    print(f"[OK] Saved Random Forest to {rf_path}")
    
    # 5. Train XGBoost
    print("\n[INFO] Training XGBoost Classifier...")
    xgb_clf = XGBClassifier(
        n_estimators=200, max_depth=6, learning_rate=0.1,
        random_state=42, n_jobs=-1, eval_metric="mlogloss"
    )
    xgb_clf.fit(X_train, y_train)
    xgb_path = MODEL_DIR / "xgboost_model.pkl"
    joblib.dump(xgb_clf, xgb_path)
    print(f"[OK] Saved XGBoost to {xgb_path}")
    
    # Save feature cols order
    joblib.dump(FEATURE_COLS, MODEL_DIR / "feature_cols.pkl")
    print(f"[OK] Saved Feature Columns to {MODEL_DIR / 'feature_cols.pkl'}")
    
    print("\n[INFO] Unified Training Completed Successfully!")

if __name__ == "__main__":
    train_unified_models()
