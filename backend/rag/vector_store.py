import math
import re
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np

from ..config import ICMR_DIR

try:
    import faiss  # type: ignore
    from sentence_transformers import SentenceTransformer  # type: ignore
    HAS_FAISS = True
except Exception:
    faiss = None
    SentenceTransformer = None
    HAS_FAISS = False


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


class ICMRVectorStore:
    """Vector store over the 12 ICMR clinical guideline .txt documents."""

    def __init__(self, docs_dir: Path = ICMR_DIR):
        self.docs_dir = docs_dir
        self.documents: List[Dict[str, str]] = []
        self.backend = "numpy-tfidf"
        self.vocab: Dict[str, int] = {}
        self.idf: Optional[np.ndarray] = None
        self.doc_matrix: Optional[np.ndarray] = None
        self.faiss_index = None
        self.embed_model = None
        self._build_index()

    def _load_documents(self):
        self.documents = []
        if not self.docs_dir.exists():
            return
        for path in sorted(self.docs_dir.glob("*.txt")):
            text = path.read_text(encoding="utf-8")
            self.documents.append(
                {
                    "id": path.stem,
                    "filename": path.name,
                    "text": text,
                }
            )

    def _build_index(self):
        self._load_documents()
        if not self.documents:
            return

        if HAS_FAISS:
            try:
                self.embed_model = SentenceTransformer("all-MiniLM-L6-v2")
                texts = [d["text"] for d in self.documents]
                embeddings = self.embed_model.encode(texts, normalize_embeddings=True)
                embeddings = np.asarray(embeddings, dtype=np.float32)
                dim = embeddings.shape[1]
                self.faiss_index = faiss.IndexFlatIP(dim)
                self.faiss_index.add(embeddings)
                self.backend = "faiss-sentence-transformers"
                return
            except Exception:
                pass

        # Pure-NumPy TF-IDF cosine similarity index (always available offline)
        tokenized = [_tokenize(d["text"]) for d in self.documents]
        vocab_set = sorted({tok for toks in tokenized for tok in toks})
        self.vocab = {tok: idx for idx, tok in enumerate(vocab_set)}
        n_docs = len(tokenized)
        n_terms = len(self.vocab)

        df = np.zeros(n_terms, dtype=np.float32)
        tf = np.zeros((n_docs, n_terms), dtype=np.float32)

        for i, toks in enumerate(tokenized):
            seen = set()
            for tok in toks:
                j = self.vocab[tok]
                tf[i, j] += 1.0
                if tok not in seen:
                    df[j] += 1.0
                    seen.add(tok)
            if toks:
                tf[i] /= len(toks)

        self.idf = np.log((1.0 + n_docs) / (1.0 + df)) + 1.0
        mat = tf * self.idf
        norms = np.linalg.norm(mat, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self.doc_matrix = mat / norms
        self.backend = "numpy-tfidf"

    def _embed_query_tfidf(self, query: str) -> np.ndarray:
        vec = np.zeros(len(self.vocab), dtype=np.float32)
        toks = _tokenize(query)
        if not toks:
            return vec
        for tok in toks:
            if tok in self.vocab:
                vec[self.vocab[tok]] += 1.0
        vec = (vec / len(toks)) * self.idf
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        return vec

    def search(self, query: str, top_k: int = 3) -> List[Dict]:
        if not self.documents:
            return []

        k = min(top_k, len(self.documents))
        if self.backend == "faiss-sentence-transformers" and self.faiss_index is not None:
            q_emb = self.embed_model.encode([query], normalize_embeddings=True)
            q_emb = np.asarray(q_emb, dtype=np.float32)
            scores, indices = self.faiss_index.search(q_emb, k)
            results = []
            for score, idx in zip(scores[0], indices[0]):
                if idx < 0:
                    continue
                doc = self.documents[int(idx)]
                results.append({**doc, "score": float(score)})
            return results

        q_vec = self._embed_query_tfidf(query)
        scores = self.doc_matrix @ q_vec
        top_idx = np.argsort(scores)[::-1][:k]
        return [
            {**self.documents[int(i)], "score": float(scores[int(i)])}
            for i in top_idx
        ]


_vector_store = None


def get_vector_store() -> ICMRVectorStore:
    global _vector_store
    if _vector_store is None:
        _vector_store = ICMRVectorStore()
    return _vector_store
