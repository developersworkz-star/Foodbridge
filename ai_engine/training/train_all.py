"""Train every model from the synthetic datasets (about 1-2 minutes). Run this once after installing, so the saved
models match YOUR scikit-learn/pandas versions:

    python -m ai_engine.training.train_all           (from the project root)

New versions are added next to old ones (v0001, v0002, ...) and the newest becomes active. Nothing is deleted unless you
pass --clean (on Windows, OneDrive can lock files, so deleting is optional and never fatal).
"""
import argparse
import os
import shutil
import stat

from ai_engine.config import SAVED
from ai_engine.datasets import generate_datasets
from ai_engine.training import train_demand_model, train_surplus_model, train_waste_risk_model


def _remove_old_versions() -> None:
    def on_error(func, path, exc_info):          # read-only or locked files (common on Windows/OneDrive): try once, then skip
        try:
            os.chmod(path, stat.S_IWRITE)
            func(path)
        except OSError:
            print(f"  (could not delete {path}; leaving it. That's harmless, the newest version is used)")
    for d in SAVED.iterdir() if SAVED.exists() else []:
        if d.is_dir():
            shutil.rmtree(d, onerror=on_error)


def main(regenerate: bool = False, clean: bool = False) -> None:
    if regenerate or not (generate_datasets.DATASETS / "restaurant_surplus_dataset.csv").exists():
        generate_datasets.main()
    if clean:
        _remove_old_versions()
    s = train_surplus_model.main(quiet=True)
    d = train_demand_model.main(quiet=True)
    w = train_waste_risk_model.main(quiet=True)
    print(f"surplus   {s['version']}: {s['selected_model']}, test MAE {s['test_metrics']['mae']} meals, R2 {s['test_metrics']['r2']} ({s['improvement_over_best_baseline_pct']}% vs best baseline)")
    print(f"demand    {d['version']}: {d['selected_model']}, test MAE {d['test_metrics']['mae']} servings, R2 {d['test_metrics']['r2']} ({d['improvement_over_best_baseline_pct']}% vs best baseline)")
    print(f"waste risk {w['version']}: experiment only, {w['selected_model']} test macro-F1 {w['test_metrics']['f1_macro']} (rule-based in production)")
    print("Reports written to ai_engine/evaluation/. All training data here is SYNTHETIC.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--regenerate", action="store_true", help="regenerate the synthetic CSVs first")
    ap.add_argument("--clean", action="store_true", help="delete old saved model versions first (optional)")
    ap.add_argument("--keep", action="store_true", help="accepted for compatibility; keeping old versions is now the default")
    a = ap.parse_args()
    main(a.regenerate, a.clean)
