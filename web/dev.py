"""Start the Hindi Corpus Toolkit web app (FastAPI + React) with one command.

    python web/dev.py                  development: API on :8000, app on :5173 (live reload)
    python web/dev.py --serve          viva / offline: build the app once, serve everything on :8000
    python web/dev.py --setup-models   build the Phase 2 datasets if needed and export the two models
    python web/dev.py --check          only check Python, packages, Node and models, then exit
    python web/dev.py --install        pip-install the web app's Python packages into THIS Python first

Works on Windows (PowerShell), macOS and Linux. Use Python 3.9-3.13 (the project venv is $HOME\\.venvs\\nlp).
"""
from __future__ import annotations

import argparse
import importlib.util
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
import webbrowser

WEB = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(WEB)
API_DIR = os.path.join(WEB, "api")
APP_DIR = os.path.join(WEB, "app")
P2 = os.path.join(ROOT, "phase2")
P2_SCRIPTS = os.path.join(P2, "scripts")
MODELS = os.environ.get("HCT_MODELS", os.path.join(P2, "models"))
MODEL_FILES = ("publisher_gbm.joblib", "fakenews_tfidf.joblib", "fakenews_tfidf_destyled.joblib", "detector_samples.json")
SPLITS = ("publishers.tsv", "fakenews.tsv", "topics.tsv")
IS_WIN = os.name == "nt"

# module -> pip requirement. The app needs the first group; --setup-models also needs the second.
APP_PKGS = {"hindi_corpus": "-e .", "fastapi": "fastapi", "uvicorn": "uvicorn[standard]", "multipart": "python-multipart",
            "sklearn": "scikit-learn", "joblib": "joblib", "numpy": "numpy"}
MODEL_PKGS = {"pandas": "pandas", "openpyxl": "openpyxl", "torch": "torch"}

ENV = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")   # Hindi text on Windows consoles and files


def say(msg: str) -> None:
    print(f"[dev] {msg}", flush=True)


def fail(msg: str) -> None:
    print(f"\n[dev] {msg}\n", file=sys.stderr, flush=True)
    sys.exit(1)


def py_cmd() -> str:
    return f'"{sys.executable}"' if " " in sys.executable else sys.executable


# ------------------------------------------------------------------------------------------- checks
def check_python() -> None:
    v = sys.version_info
    if v < (3, 9):
        fail(f"Python {v.major}.{v.minor} is too old. Use Python 3.13 (the project venv: $HOME\\.venvs\\nlp).")
    if v >= (3, 14):
        say(f"warning: Python {v.major}.{v.minor}. The app runs, but the Phase 2 pipeline needs gensim, which has no 3.14 build; "
            "the project venv uses 3.13.")


def missing(pkgs: dict[str, str]) -> list[str]:
    return [req for mod, req in pkgs.items() if importlib.util.find_spec(mod) is None]


def check_packages(need_models: bool = False) -> None:
    miss = missing(APP_PKGS) + (missing(MODEL_PKGS) if need_models else [])
    if not miss:
        return
    reqs = " ".join(f'"{m}"' if any(c in m for c in "[ ") else m for m in miss)
    files = "-r web/requirements.txt" + (" -r web/requirements-models.txt" if need_models else "")
    if importlib.util.find_spec("pip") is not None:
        how = f"    {py_cmd()} -m pip install {files}"
    else:   # made by `uv venv`: no pip inside, so install from outside with uv
        how = f'    python -m uv pip install --python "{sys.executable}" {files}\n    (run it with your system Python: this environment has no pip)'
    fail("Missing Python packages for " + sys.executable + ":\n    " + ", ".join(miss) + "\n\n"
         "Install them into this Python (from the repository root):\n" + how + "\n"
         "or run:  python web/dev.py --install" + (" --setup-models" if need_models else "") + f"\n(missing: {reqs})")


def npm() -> str:
    exe = shutil.which("npm.cmd" if IS_WIN else "npm") or shutil.which("npm")
    if not exe:
        fail("Node.js (npm) is not on PATH. Install the LTS version from https://nodejs.org, reopen the terminal, and try again.")
    return exe


def ensure_node_modules() -> None:
    if os.path.isdir(os.path.join(APP_DIR, "node_modules", "vite")):
        return
    lock = os.path.exists(os.path.join(APP_DIR, "package-lock.json"))
    say("installing the app's npm packages (first run only)...")
    run([npm(), "ci" if lock else "install", "--no-audit", "--no-fund"], cwd=APP_DIR)


def models_ready() -> bool:
    return all(os.path.exists(os.path.join(MODELS, f)) for f in MODEL_FILES)


def check_models() -> None:
    if models_ready():
        say(f"models found in {os.path.relpath(MODELS, ROOT)}")
    else:
        say("warning: the Phase 2 models are missing, so the Orthography lens prediction and the detector are off.\n"
            "      Create them once (about 5-10 minutes, downloads the public sources):  python web/dev.py --setup-models")


def run(cmd: list[str], cwd: str = ROOT, env: dict | None = None) -> None:
    r = subprocess.run(cmd, cwd=cwd, env=env or ENV)
    if r.returncode != 0:
        fail(f"Command failed (exit {r.returncode}): {' '.join(cmd)}")


# ------------------------------------------------------------------------------------------- actions
def install(need_models: bool) -> None:
    reqs = ["-r", os.path.join(WEB, "requirements.txt")]
    if need_models:
        reqs += ["-r", os.path.join(WEB, "requirements-models.txt")]
    say("installing Python packages into " + sys.executable)
    if importlib.util.find_spec("pip") is not None:
        run([sys.executable, "-m", "pip", "install", *reqs])
    elif shutil.which("uv"):                       # environments made by `uv venv` have no pip
        run([shutil.which("uv"), "pip", "install", "--python", sys.executable, *reqs])
    else:
        fail("This Python has no pip and uv is not on PATH. From the repository root, with your system Python, run:\n"
             f"    python -m uv pip install --python \"{sys.executable}\" " + " ".join(r for r in reqs if r != "-r"))


def setup_models() -> None:
    check_packages(need_models=True)
    env = dict(ENV, P2_ROOT=P2, RAW_SOURCES=os.path.join(P2, "corpus", "sources"))
    data = os.path.join(P2, "data")
    if not all(os.path.exists(os.path.join(data, f)) for f in SPLITS):
        if not os.path.isdir(os.path.join(P2, "corpus", "sources")):
            if not shutil.which("git"):
                fail("Git is not on PATH (needed to download the public sources). Install Git and reopen the terminal.")
            say("step 1/3: building the Phase 1 corpus and downloading the six sources (~250 MB, about 5 minutes)")
            run([sys.executable, "-m", "hindi_corpus.cli", "build", "--out", os.path.join(P2, "corpus")], env=env)
        else:
            say("step 1/3: sources already downloaded")
        say("step 2/3: building the Phase 2 splits (phase2/scripts/10_build_data.py)")
        run([sys.executable, os.path.join(P2_SCRIPTS, "10_build_data.py")], env=env)
    else:
        say("steps 1-2/3: Phase 2 splits already exist in phase2/data")
    say("step 3/3: training and exporting the models (phase2/scripts/16_export_models.py)")
    run([sys.executable, os.path.join(P2_SCRIPTS, "16_export_models.py")], env=env)
    say("models ready.")


def wait_for(url: str, proc: subprocess.Popen, timeout: float = 90) -> bool:
    t0 = time.time()
    while time.time() - t0 < timeout:
        if proc.poll() is not None:
            return False
        try:
            with urllib.request.urlopen(url, timeout=2):
                return True
        except Exception:
            time.sleep(0.5)
    return False


def start(cmd: list[str], cwd: str, env: dict) -> subprocess.Popen:
    # Each server gets its own process group so the whole tree can be stopped (npm -> sh -> node does not pass
    # signals on). Windows: taskkill /T; POSIX: killpg. Ctrl+C and SIGTERM reach this script, which stops them.
    kw = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if IS_WIN else {"start_new_session": True}
    return subprocess.Popen(cmd, cwd=cwd, env=env, **kw)


def stop(procs: list[subprocess.Popen]) -> None:
    for p in procs:
        if p.poll() is None:
            try:
                if IS_WIN:
                    subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
                else:
                    os.killpg(p.pid, signal.SIGTERM)
            except Exception:
                p.terminate()
    for p in procs:
        try:
            p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            p.kill()


def serve(args) -> None:
    procs: list[subprocess.Popen] = []
    api_url = f"http://127.0.0.1:{args.api_port}"
    try:
        if args.serve:
            ensure_node_modules()
            say("building the app (web/app/dist)...")
            run([npm(), "run", "build"], cwd=APP_DIR)
        api = start([sys.executable, "-m", "uvicorn", "main:app", "--app-dir", API_DIR, "--host", args.host,
                     "--port", str(args.api_port)], ROOT, ENV)
        procs.append(api)
        if not wait_for(api_url + "/api/health", api):
            fail("The API did not start; see the messages above.")
        page = api_url + "/"
        if not args.serve:
            ensure_node_modules()
            vite = start([npm(), "run", "dev", "--", "--port", str(args.app_port), "--host", args.host], APP_DIR,
                         dict(ENV, HCT_API_URL=api_url))
            procs.append(vite)
            page = f"http://{args.host}:{args.app_port}/"
            if not wait_for(page, vite):
                fail("The app (Vite) did not start; see the messages above.")
        say(f"ready: open {page}   (Ctrl+C stops everything)")
        if not args.no_browser:
            webbrowser.open(page)
        while all(p.poll() is None for p in procs):
            time.sleep(0.5)
        say("a server stopped; shutting down.")
    except KeyboardInterrupt:
        say("stopping...")
    finally:
        stop(procs)


def _terminate(*_):
    raise KeyboardInterrupt   # SIGTERM (test runners, IDEs) stops the servers like Ctrl+C does


def main() -> None:
    signal.signal(signal.SIGTERM, _terminate)
    signal.signal(signal.SIGINT, _terminate)    # also when started in the background, where SIGINT starts out ignored
    if hasattr(signal, "SIGBREAK"):
        signal.signal(signal.SIGBREAK, _terminate)   # Windows: Ctrl+Break / console close
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--serve", action="store_true", help="build the app and serve it from the API on one port (offline)")
    ap.add_argument("--setup-models", action="store_true", help="build the Phase 2 splits if needed and export the models")
    ap.add_argument("--check", action="store_true", help="check the setup and exit")
    ap.add_argument("--install", action="store_true", help="pip-install the Python packages into this Python first")
    ap.add_argument("--api-port", type=int, default=8000)
    ap.add_argument("--app-port", type=int, default=5173)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--no-browser", action="store_true", help="do not open a browser window")
    args = ap.parse_args()

    os.chdir(ROOT)
    check_python()
    if args.install:
        install(args.setup_models)
    if args.setup_models:
        setup_models()
        return
    check_packages()
    check_models()
    if args.check:
        npm()
        say("all checks passed.")
        return
    serve(args)


if __name__ == "__main__":
    main()
