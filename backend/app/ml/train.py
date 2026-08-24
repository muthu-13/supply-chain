"""
Random Forest model training on synthetic supply chain data.
Generates two models:
  - delay_classifier.pkl  → predicts if shipment will be delayed (binary)
  - delay_regressor.pkl   → predicts how many days of delay
  - feature_cols.pkl      → ordered list of feature column names

Run once to generate trained model files:
    python -m app.ml.train
"""
import numpy as np
import pandas as pd
import joblib
from pathlib import Path
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, mean_absolute_error

# ── Output directory ──────────────────────────────────────────────────────────
MODEL_DIR = Path(__file__).parent / "saved_models"
MODEL_DIR.mkdir(exist_ok=True)


def generate_synthetic_data(n_samples: int = 3000) -> pd.DataFrame:
    """
    Generate realistic synthetic supply chain shipment data for training.
    Features reflect real-world logistics variables: distance, weight,
    weather risk, carrier reliability, port congestion, and more.
    """
    np.random.seed(42)

    # Route distance in km (50–15000)
    distance_km = np.random.exponential(scale=3000, size=n_samples).clip(50, 15_000)

    # Weight in kg (1–5000)
    weight_kg = np.random.exponential(scale=500, size=n_samples).clip(1, 5_000)

    # Transport mode: 0=road, 1=rail, 2=sea, 3=air
    transport_mode = np.random.choice([0, 1, 2, 3], size=n_samples, p=[0.30, 0.10, 0.40, 0.20])

    # Carrier reliability (0 = unreliable, 1 = perfect)
    carrier_reliability = np.random.beta(5, 2, size=n_samples)

    # Port / hub congestion index (0 = clear, 1 = very congested)
    port_congestion = np.random.beta(2, 5, size=n_samples)

    # Combined weather risk at origin + destination
    weather_origin = np.random.beta(2, 8, size=n_samples)
    weather_dest   = np.random.beta(2, 8, size=n_samples)
    weather_score  = (weather_origin + weather_dest) / 2

    # Season (0=spring, 1=summer, 2=fall, 3=winter) — winter adds risk
    season      = np.random.randint(0, 4, size=n_samples)
    season_risk = np.where(season == 3, 0.15, 0.0)

    # Days already in transit
    days_in_transit = np.random.randint(1, 60, size=n_samples)

    # Number of transfer / customs crossing points
    num_transfers = np.random.randint(0, 6, size=n_samples)

    # Historical delay rate for that route (0–1)
    route_delay_rate = np.random.beta(2, 6, size=n_samples)

    # ── Physics-based delay probability ──────────────────────────────────────
    raw_delay_prob = (
        0.20 * (distance_km / 15_000)
        + 0.15 * (1 - carrier_reliability)
        + 0.20 * port_congestion
        + 0.15 * weather_score
        + 0.10 * season_risk
        + 0.10 * (num_transfers / 6)
        + 0.10 * route_delay_rate
        + np.random.normal(0, 0.05, n_samples)   # Gaussian noise
    ).clip(0, 1)

    is_delayed = (raw_delay_prob > 0.45).astype(int)

    # Delay days (meaningful only when delayed)
    base_delay = raw_delay_prob * 15   # max ~15 days
    delay_days = np.where(
        is_delayed,
        base_delay + np.random.exponential(2, n_samples),
        0.0
    ).clip(0, 30)

    return pd.DataFrame({
        "distance_km":        distance_km,
        "weight_kg":          weight_kg,
        "transport_mode":     transport_mode,
        "carrier_reliability": carrier_reliability,
        "port_congestion":    port_congestion,
        "weather_score":      weather_score,
        "season":             season,
        "days_in_transit":    days_in_transit,
        "num_transfers":      num_transfers,
        "route_delay_rate":   route_delay_rate,
        "is_delayed":         is_delayed,
        "delay_days":         delay_days,
    })


# Feature columns used by both training and inference
FEATURE_COLS = [
    "distance_km", "weight_kg", "transport_mode",
    "carrier_reliability", "port_congestion", "weather_score",
    "season", "days_in_transit", "num_transfers", "route_delay_rate",
]


def train_and_save():
    """Train Random Forest classifier + regressor and save to disk."""
    print("[INFO] Generating synthetic training data (n=3000)...")
    df = generate_synthetic_data(3000)

    X     = df[FEATURE_COLS]
    y_cls = df["is_delayed"]
    y_reg = df["delay_days"]

    X_train, X_test, y_cls_train, y_cls_test, y_reg_train, y_reg_test = train_test_split(
        X, y_cls, y_reg, test_size=0.20, random_state=42, stratify=y_cls
    )

    # ── Classifier: will shipment be delayed? ─────────────────────────────────
    print("[INFO] Training Random Forest Classifier...")
    classifier = RandomForestClassifier(
        n_estimators=200,
        max_depth=12,
        min_samples_leaf=5,
        class_weight="balanced",   # handles imbalanced delay/on-time split
        random_state=42,
        n_jobs=-1,
    )
    classifier.fit(X_train, y_cls_train)
    cls_preds = classifier.predict(X_test)
    print(classification_report(y_cls_test, cls_preds, target_names=["On Time", "Delayed"]))

    # ── Regressor: how many days of delay? ───────────────────────────────────
    print("[INFO] Training Random Forest Regressor (delay days)...")
    delayed_mask_train = y_reg_train > 0
    delayed_mask_test  = y_reg_test  > 0

    regressor = RandomForestRegressor(
        n_estimators=200,
        max_depth=10,
        min_samples_leaf=5,
        random_state=42,
        n_jobs=-1,
    )
    regressor.fit(X_train[delayed_mask_train], y_reg_train[delayed_mask_train])
    reg_preds = regressor.predict(X_test[delayed_mask_test])
    mae = mean_absolute_error(y_reg_test[delayed_mask_test], reg_preds)
    print(f"   Regressor MAE: {mae:.2f} days")

    # -- Save models
    joblib.dump(classifier, MODEL_DIR / "delay_classifier.pkl")
    joblib.dump(regressor,  MODEL_DIR / "delay_regressor.pkl")
    joblib.dump(FEATURE_COLS, MODEL_DIR / "feature_cols.pkl")
    print(f"[OK] Random Forest models saved to {MODEL_DIR}")


if __name__ == "__main__":
    train_and_save()
