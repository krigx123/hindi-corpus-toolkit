"""hindi_corpus: build, clean, segment and analyse Hindi text corpora."""
from .analyze import AnalysisReport, analyze_text, classify_raw_token
from .normalize import clean_paragraph, is_mostly_hindi, normalise_chars
from .segment import naive_segment, segment
from .stats import coverage_table, type_token
from .tokenize import aksharas, words
from .variants import canonical, variant_groups

__version__ = "0.1.0"
__all__ = ["AnalysisReport", "analyze_text", "classify_raw_token", "clean_paragraph", "is_mostly_hindi",
           "normalise_chars", "naive_segment", "segment", "coverage_table", "type_token", "aksharas",
           "words", "canonical", "variant_groups"]
