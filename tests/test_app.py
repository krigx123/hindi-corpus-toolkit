import os

import pytest

pytest.importorskip("streamlit")
from streamlit.testing.v1 import AppTest  # noqa: E402

APP = os.path.join(os.path.dirname(__file__), "..", "app", "streamlit_app.py")


def test_app_runs_on_samples_and_pasted_text():
    at = AppTest.from_file(APP, default_timeout=120).run()
    assert not at.exception
    assert at.metric[0].value != "0"
    at.sidebar.radio[0].set_value("Paste").run()
    at.sidebar.text_area[0].input("यह एक वाक्य है। डॉ. राम ने कहा. वह गया!").run()
    assert not at.exception
    assert at.metric[3].value == "3"
    labels = [b.label for b in at.get("download_button")]
    assert any(l.startswith("Download all") for l in labels)
