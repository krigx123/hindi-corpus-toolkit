"""Shared paths and helpers for Phase 2 (orthographic shortcuts in Hindi text classification)."""
import os
ROOT = os.environ.get("P2_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CORPUS = os.path.join(ROOT, "corpus", "clean")      # Phase 1 clean corpus (hindi-corpus build)
DATA, MODELS, RESULTS, PLOTS = (os.path.join(ROOT, d) for d in ("data", "models", "results", "plots"))
for d in (DATA, MODELS, RESULTS, PLOTS):
    os.makedirs(d, exist_ok=True)
LABELS = ["भारत", "विदेश", "विज्ञान", "खेल", "मनोरंजन", "सोशल"]
EN = {"भारत": "India", "विदेश": "World", "विज्ञान": "Science", "खेल": "Sports", "मनोरंजन": "Entertainment", "सोशल": "Social"}
SEED = 42


def logistic_regression(C=1.0, **kw):
    """LogisticRegression with regularisation strength C, without deprecation warnings.
    scikit-learn >= 1.10 replaces C by alpha = 1/C (same model); older versions only know C."""
    import inspect
    from sklearn.linear_model import LogisticRegression
    if "alpha" in inspect.signature(LogisticRegression).parameters:
        return LogisticRegression(alpha=1.0 / C, **kw)
    return LogisticRegression(C=C, **kw)
