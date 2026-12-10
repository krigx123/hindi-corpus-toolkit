"""Run the whole Phase 2 pipeline on Windows, macOS or Linux:

    python scripts\\run_all.py              (PowerShell / cmd)
    python scripts/run_all.py              (macOS / Linux)
    python scripts\\run_all.py --from 11    (resume from a step)

Needs Python 3.9-3.13 (gensim has no Python 3.14 build yet) and Git on PATH, plus:
    pip install "hindi-corpus[build] @ git+https://github.com/krigx123/hindi-corpus-toolkit" gensim scikit-learn torch matplotlib
(or, from a clone of hindi-corpus-toolkit:  pip install -e "<path to the clone>[build]" gensim scikit-learn torch matplotlib)
"""
import argparse, importlib.util, os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STEPS = [
    ("01", None, "Phase 1 corpus + the six public sources (downloads ~250 MB, ~5 min)"),
    ("02", "02b_train_embeddings_clean.py", "FastText embeddings (literature, film reviews, treebank)"),
    ("10", "10_build_data.py", "Build the publishers / fakenews / topics datasets"),
    ("11", "11_fingerprint.py", "Part 1: orthographic fingerprinting"),
    ("12", "12_shortcut_audit.py", "Part 2: shortcut audit (the longest step, ~12 min)"),
    ("13", "12b_genre_probe.py", "Part 2c: genre probe on BBC and Bhaskar"),
    ("14", "13_cross_publisher_topics.py", "Part 2b: BBC -> Bhaskar transfer"),
    ("15", "14_embedding_checks.py", "Embedding checks"),
    ("16", "15_plots.py", "Figures"),
]
NEEDED = {"hindi_corpus": "hindi-corpus[build]", "pandas": "pandas", "openpyxl": "openpyxl", "gensim": "gensim",
          "sklearn": "scikit-learn", "torch": "torch", "matplotlib": "matplotlib"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="start", default="01", help="step number to start from (01, 02, 10 ... 16)")
    a = ap.parse_args()
    if sys.version_info >= (3, 14):
        sys.exit("Python %d.%d is too new: gensim (FastText) has no ready-made package for it yet and fails to compile.\n"
                 "Use Python 3.13 in a separate environment:\n"
                 "    pip install uv\n"
                 "    uv venv --python 3.13 $HOME\\.venvs\\nlp\n"
                 "    uv pip install --python $HOME\\.venvs\\nlp \"hindi-corpus[build] @ git+https://github.com/krigx123/hindi-corpus-toolkit\" gensim scikit-learn torch matplotlib\n"
                 "    & $HOME\\.venvs\\nlp\\Scripts\\python.exe scripts\\run_all.py" % sys.version_info[:2])
    missing = [pkg for mod, pkg in NEEDED.items() if importlib.util.find_spec(mod) is None]
    if missing:
        sys.exit("Missing Python packages: " + ", ".join(missing) + "\nInstall them first (see the top of this file).")
    if shutil.which("git") is None:
        sys.exit("Git is not on PATH. Install Git for Windows (https://git-scm.com/download/win) and reopen the terminal.")
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8",       # Hindi text on Windows consoles/files
               RAW_SOURCES=os.path.join(ROOT, "corpus", "sources"), P2_ROOT=ROOT)
    t_all = time.time()
    for num, script, desc in STEPS:
        if num < a.start:
            continue
        print(f"\n=== step {num}: {desc}", flush=True)
        t0 = time.time()
        if script is None:
            if os.path.isdir(os.path.join(ROOT, "corpus", "clean")):
                print("corpus already built - skipping (delete the 'corpus' folder to rebuild)")
                continue
            cmd = [sys.executable, "-m", "hindi_corpus.cli", "build", "--out", os.path.join(ROOT, "corpus")]
        else:
            cmd = [sys.executable, os.path.join(HERE, script)]
        r = subprocess.run(cmd, cwd=HERE, env=env)
        if r.returncode != 0:
            sys.exit(f"\nStep {num} failed (exit code {r.returncode}). Fix the error above, then resume with:\n"
                     f"    python scripts{os.sep}run_all.py --from {num}")
        print(f"--- step {num} done in {time.time() - t0:.0f} s", flush=True)
    print(f"\nAll done in {(time.time() - t_all) / 60:.1f} min. Results: {os.path.join(ROOT, 'results')}")


if __name__ == "__main__":
    main()
