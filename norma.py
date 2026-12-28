"""Comparacao de titulos."""
import difflib, re, unicodedata


def norm(t):
    t = unicodedata.normalize("NFKD", re.sub(r"<[^>]+>", "", t)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", t.lower())


def parecido(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b), autojunk=False).ratio()
