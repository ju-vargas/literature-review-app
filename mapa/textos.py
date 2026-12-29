"""Normalizacao e comparacao de titulos."""
import difflib, re, unicodedata

MESMO_TITULO = 0.9
MESMA_REFERENCIA = 0.92


def norm(t):
    t = unicodedata.normalize("NFKD", re.sub(r"<[^>]+>", "", t)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", t.lower())


def parecido(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b), autojunk=False).ratio()


def entradas_do_bib(texto):
    return re.split(r"(?=@[A-Za-z]+\s*\{)", texto)


def limpa_doi(d):
    return re.sub(r"^https?://(dx\.)?doi\.org/", "", d.strip().lower()) if d else None
