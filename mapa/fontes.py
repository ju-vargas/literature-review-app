"""Consultas a OpenAlex, Semantic Scholar e Crossref.

As respostas ficam em dados/bruto; apague um arquivo de la para baixar de novo.
"""
import json, re, time
from concurrent.futures import ThreadPoolExecutor
import requests
from mapa.config import BRUTO
from mapa.textos import MESMO_TITULO, limpa_doi, norm, parecido

OPENALEX = "https://api.openalex.org/works"
CROSSREF = "https://api.crossref.org/works"
SEMANTIC = "https://api.semanticscholar.org/graph/v1/paper/batch"
CAMPOS_OA = "id,doi,title,publication_year,authorships,primary_location,cited_by_count,referenced_works,abstract_inverted_index"
CAMPOS_S2 = "title,abstract,year,venue,authors,citationCount,referenceCount,references.title,references.externalIds"
TENTATIVAS = 3
ESPERA = 40


def baixar(nome, url, metodo="get", opcional=False, **kw):
    arq = BRUTO / f"{re.sub(r'[^a-z0-9.]+', '_', nome.lower())}.json"
    if arq.exists():
        return json.loads(arq.read_text())
    for tentativa in range(TENTATIVAS):
        r = requests.request(metodo, url, timeout=ESPERA, **kw)
        if r.status_code != 429 and r.status_code < 500:
            break
        time.sleep(2 ** (tentativa + 1))
    if r.status_code == 404:
        return None
    if opcional and not r.ok:
        print(f"AVISO: {nome} indisponivel (HTTP {r.status_code}); rode de novo mais tarde para completar")
        return None
    r.raise_for_status()
    BRUTO.mkdir(parents=True, exist_ok=True)
    arq.write_text(r.text)
    return r.json()


def consulta_crossref(caminho="", **params):
    """Consulta sem cache, usada para achar DOIs."""
    r = requests.get(CROSSREF + caminho, params=params, timeout=ESPERA)
    time.sleep(0.3)
    return r.json()["message"] if r.ok else None


def lotes(xs, n):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def busca_openalex(titulo):
    achados = baixar("oa_busca_" + norm(titulo)[:60], OPENALEX, params={"search": titulo, "per-page": 5, "select": CAMPOS_OA})
    return next((w for w in achados["results"] if w["title"] and parecido(titulo, w["title"]) >= MESMO_TITULO), None)


def obras_openalex(dois):
    obras = []
    for i, lote in enumerate(lotes(dois, 40)):
        obras += baixar(f"oa_artigos_{i}", OPENALEX, params={"filter": "doi:" + "|".join(lote), "per-page": 100, "select": CAMPOS_OA})["results"]
    return {limpa_doi(w["doi"]): w for w in obras}


def referencias_openalex(ids, executor):
    def baixa_lote(numerado):
        i, lote = numerado
        return baixar(f"oa_refs_{i}", OPENALEX, params={
            "filter": "openalex:" + "|".join(lote), "per-page": 100, "select": "id,doi,title,publication_year"})

    return {w["id"]: w for parte in executor.map(baixa_lote, enumerate(lotes(ids, 50))) for w in parte["results"]}


def obras_semantic(dois):
    obras = baixar("s2_artigos", SEMANTIC, "post", True, params={"fields": CAMPOS_S2}, json={"ids": ["DOI:" + d for d in dois]})
    return dict(zip(dois, obras or []))


def obras_crossref(dois, executor):
    respostas = executor.map(lambda d: baixar("cr_" + d, f"{CROSSREF}/{d}"), dois)
    return {d: (r or {}).get("message") or {} for d, r in zip(dois, respostas)}


def coleta_fontes(dois):
    openalex = obras_openalex(dois)
    ids = sorted({r.rsplit("/", 1)[1] for w in openalex.values() for r in w["referenced_works"]})
    with ThreadPoolExecutor(4) as ex:
        semantic = ex.submit(obras_semantic, dois)
        crossref = obras_crossref(dois, ex)
        refs = referencias_openalex(ids, ex)
        print(f"referencias distintas na OpenAlex: {len(ids)}, resolvidas: {len(refs)}")
        return dict(openalex=openalex, semantic=semantic.result(), crossref=crossref, refs_openalex=refs)
