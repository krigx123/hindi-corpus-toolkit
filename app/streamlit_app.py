"""Entry point for `streamlit run app/streamlit_app.py` and Streamlit Community Cloud."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

import runpy  # noqa: E402

runpy.run_module("hindi_corpus.app", run_name="__main__")
