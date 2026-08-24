import os
import pandas as pd
import joblib
from sklearn.preprocessing import LabelEncoder

# ==========================================
# File Paths
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DATASET_PATH = os.path.join(
    BASE_DIR,
    "dataset",
    "ChainGuard_AI_SupplyChain_Dataset_3000.xlsx"
)

CLEAN_DATASET_PATH = os.path.join(
    BASE_DIR,
    "cleaned_dataset.csv"
)

ENCODER_PATH = os.path.join(
    BASE_DIR,
    "encoder.pkl"
)

# ==========================================
# Load Dataset
# ==========================================

print("=" * 60)
print("Loading Dataset...")
print("=" * 60)

df = pd.read_excel(DATASET_PATH)

print("\nDataset Loaded Successfully!")

print("\nFirst 5 Rows:\n")
print(df.head())

print("\nDataset Shape:", df.shape)

# ==========================================
# Missing Values
# ==========================================

print("\nChecking Missing Values...\n")

print(df.isnull().sum())

# Forward Fill
df = df.ffill()

# Fill remaining columns based on dtype
for column in df.columns:
    if pd.api.types.is_numeric_dtype(df[column]):
        df[column] = df[column].fillna(df[column].mean())
    else:
        df[column] = df[column].fillna("Unknown")

print("\nMissing Values After Cleaning:\n")
print(df.isnull().sum())

# ==========================================
# Encode Categorical Columns
# ==========================================

print("\nEncoding Categorical Columns...\n")

label_encoders = {}

categorical_columns = [
    "source",
    "destination",
    "transport_type",
    "weather",
    "traffic_level",
    "news_severity",
    "news_severity",
    "delay"
]

# Manual mapping for risk_level
print("Manually mapping risk_level (Low=0, Medium=1, High=2)...")
risk_mapping = {"Low": 0, "Medium": 1, "High": 2}
df["risk_level"] = df["risk_level"].map(risk_mapping)
# Handle potential unmapped or null values by defaulting to Low (0)
df["risk_level"] = df["risk_level"].fillna(0).astype(int)

for column in categorical_columns:

    encoder = LabelEncoder()

    df[column] = encoder.fit_transform(df[column])

    label_encoders[column] = encoder

print("Encoding Completed!")

# ==========================================
# Save Clean Dataset
# ==========================================

df.to_csv(CLEAN_DATASET_PATH, index=False)

print("\nCleaned Dataset Saved!")

# ==========================================
# Save Encoder
# ==========================================

joblib.dump(label_encoders, ENCODER_PATH)

print("Encoder Saved!")

print("\nPreprocessing Completed Successfully!")

print("=" * 60)