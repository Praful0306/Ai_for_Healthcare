"""Lightweight keyword/BM25 RAG over the 12 ICMR guideline text files."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

_TOKEN_RE = re.compile(r"[a-z0-9_]+")
_GUIDELINES_DIR = Path(__file__).resolve().parent / "guidelines"


@dataclass(frozen=True)
class GuidelineDoc:
    """Loaded ICMR guideline document."""

    doc_id: str
    title: str
    content: str
    tokens: tuple[str, ...]
    tf: dict[str, int]


def _tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN_RE.findall(text.lower()) if len(t) >= 2]


@lru_cache(maxsize=1)
def _load_corpus() -> tuple[list[GuidelineDoc], dict[str, float], float]:
    docs: list[GuidelineDoc] = []
    if not _GUIDELINES_DIR.exists():
        return docs, {}, 1.0

    for path in sorted(_GUIDELINES_DIR.glob("*.txt")):
        raw = path.read_text(encoding="utf-8").strip()
        if not raw:
            continue
        first_line = raw.splitlines()[0].strip()
        tokens = tuple(_tokenize(f"{path.stem} {raw}"))
        tf: dict[str, int] = {}
        for tok in tokens:
            tf[tok] = tf.get(tok, 0) + 1
        docs.append(
            GuidelineDoc(
                doc_id=path.stem,
                title=first_line,
                content=raw,
                tokens=tokens,
                tf=tf,
            )
        )

    if not docs:
        return docs, {}, 1.0

    n_docs = len(docs)
    df: dict[str, int] = {}
    for doc in docs:
        for term in doc.tf:
            df[term] = df.get(term, 0) + 1

    idf = {term: math.log(1.0 + (n_docs - freq + 0.5) / (freq + 0.5)) for term, freq in df.items()}
    avg_len = sum(len(d.tokens) for d in docs) / n_docs
    return docs, idf, avg_len


def search_guidelines(query: str, *, top_k: int = 3) -> list[GuidelineDoc]:
    """Return top-k ICMR guideline documents matching the query via BM25."""
    docs, idf, avg_len = _load_corpus()
    if not docs:
        return []
    q_tokens = _tokenize(query)
    if not q_tokens:
        return docs[:top_k]

    k1 = 1.5
    b = 0.75
    scored: list[tuple[float, GuidelineDoc]] = []
    for doc in docs:
        doc_len = len(doc.tokens) or 1
        score = 0.0
        for term in q_tokens:
            tf = doc.tf.get(term, 0)
            if tf == 0:
                continue
            term_idf = idf.get(term, 0.0)
            denom = tf + k1 * (1.0 - b + b * (doc_len / avg_len))
            score += term_idf * ((tf * (k1 + 1.0)) / denom)
        if score > 0.0:
            scored.append((score, doc))

    scored.sort(key=lambda pair: (-pair[0], pair[1].doc_id))
    return [doc for _, doc in scored[:top_k]]
