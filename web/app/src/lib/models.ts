/** Display names of the four fake-news detectors in the Phase 2 results. */
export const MODEL_NAMES: Record<string, string> = {
  tfidf_word_lr: "Word TF-IDF + logistic regression",
  tfidf_char_lr: "Character TF-IDF + logistic regression",
  fasttext_avg_lr: "Averaged FastText + logistic regression",
  cnn_fasttext: "CNN on FastText vectors",
};
