from pathlib import Path
import hashlib
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/ford.csv'
PROCESSED = ROOT / 'data/processed/listings.csv'
DEMO_DIR = ROOT / 'data/demo'
DEMO_LISTINGS = DEMO_DIR / 'synthetic_listings.csv'
DEMO_HOLDOUT = DEMO_DIR / 'synthetic_holdout.csv'
DEMO_TAXONOMY = DEMO_DIR / 'model_taxonomy.json'
IS_PUBLIC_DEMO_MODE = not PROCESSED.exists()

FEATURES = ['model', 'year', 'transmission', 'mileage', 'fuelType', 'tax', 'mpg', 'engineSize']
CAT = ['model', 'transmission', 'fuelType']
NUM = ['year', 'mileage', 'tax', 'mpg', 'engineSize']
SEED = 42


def load_and_clean(path=RAW):
    raw = pd.read_csv(path)
    if set(raw.columns) != set(FEATURES + ['price']) or raw.isna().any().any():
        raise ValueError('Unexpected schema or missing values')
    if (raw.price <= 0).any() or (raw.mileage < 0).any():
        raise ValueError('Invalid price or mileage')
    unique = raw.drop_duplicates()
    clean = unique.loc[unique.year <= 2026].copy()
    quality = {
        'raw_rows': len(raw),
        'exact_duplicates_removed': len(raw) - len(unique),
        'invalid_year_rows_removed': int((unique.year > 2026).sum()),
        'clean_rows': len(clean),
        'missing_cells': int(raw.isna().sum().sum()),
        'zero_engine_size_retained': int((clean.engineSize == 0).sum()),
        'raw_model_labels': int(clean.model.nunique()),
        'display_model_labels': int(clean.model.str.strip().nunique()),
        'source_sha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(),
        'year_cutoff': 2026,
    }
    return clean, quality


def display_frame(clean):
    df = clean.copy()
    df.insert(0, 'listing_id', range(1, len(df) + 1))
    df['model'] = df.model.str.strip()
    return df.reset_index(drop=True)
