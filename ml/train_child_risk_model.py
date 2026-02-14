import argparse
from pathlib import Path

from ml.child_risk import train_and_save_from_db


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the offline OrphanageCare360 child risk model from the DB JSON.")
    parser.add_argument("--db", dest="db_path", default="orphancare360_db.json", help="Path to DB JSON file.")
    parser.add_argument(
        "--out",
        dest="out_path",
        default="ml/models/child_risk_model.joblib",
        help="Output path for the trained joblib bundle.",
    )
    args = parser.parse_args()

    db_path = Path(args.db_path).expanduser().resolve()
    out_path = Path(args.out_path).expanduser().resolve()

    bundle = train_and_save_from_db(db_path, out_path)
    print(f"Saved model to: {out_path}")
    print(f"Version: {bundle.get('version')}")
    print(f"Trained at: {bundle.get('trained_at')}")
    print(f"Label source: {bundle.get('label_source')}")


if __name__ == "__main__":
    main()
