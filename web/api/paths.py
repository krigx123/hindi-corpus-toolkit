"""Repository paths, and import paths for the Phase 1 library and the Phase 2 scripts."""
import os
import sys

API_DIR = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.dirname(API_DIR)
ROOT = os.path.dirname(WEB_DIR)
SRC = os.path.join(ROOT, "src")
PHASE2 = os.path.join(ROOT, "phase2")
P2_SCRIPTS = os.path.join(PHASE2, "scripts")
RESULTS = os.path.join(PHASE2, "results")
MODELS = os.environ.get("HCT_MODELS", os.path.join(PHASE2, "models"))
DATA = os.path.join(ROOT, "data")
API_DATA = os.path.join(API_DIR, "data")
DIST = os.path.join(WEB_DIR, "app", "dist")
REPO_URL = "https://github.com/krigx123/hindi-corpus-toolkit"

for p in (SRC, P2_SCRIPTS):
    if p not in sys.path:
        sys.path.insert(0, p)
