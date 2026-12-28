"""Busca artigos novos na OpenAlex e guarda os que a pessoa incluir, mesmo sem PDF. Nao usa o Claude."""
import json, re
import requests
from mapa.config import INCLUIDOS
from mapa.fontes import CAMPOS_OA, ESPERA, OPENALEX, resumo_openalex
from mapa.saida import grava, para_json
from mapa.textos import limpa_doi

RESULTADOS = 20


def le_incluidos():
    return json.loads(INCLUIDOS.read_text()) if INCLUIDOS.exists() else []


def resultado(obra):
    fonte = (obra.get("primary_location") or {}).get("source") or {}
    return dict(doi=limpa_doi(obra.get("doi")), titulo=re.sub(r"<[^>]+>", "", obra.get("title") or "Sem título"), ano=obra.get("publication_year"),
                autores=[a["author"]["display_name"] for a in obra.get("authorships", [])], veiculo=fonte.get("display_name") or "",
                citado=obra.get("cited_by_count") or 0,
                resumo=resumo_openalex(obra.get("abstract_inverted_index")))


def busca_artigos(termo):
    r = requests.get(OPENALEX, params={"search": termo, "per-page": RESULTADOS, "select": CAMPOS_OA}, timeout=ESPERA)
    if r.status_code == 429:
        raise RuntimeError("A OpenAlex atingiu o limite gratuito de buscas. Tente mais tarde.")
    if not r.ok:
        raise RuntimeError(f"A OpenAlex respondeu com erro (HTTP {r.status_code}). Tente mais tarde.")
    return [resultado(o) for o in r.json()["results"]]


def inclui(artigo):
    incluidos = le_incluidos()
    if artigo["doi"] not in {i["doi"] for i in incluidos}:
        grava(INCLUIDOS, para_json([*incluidos, {k: artigo[k] for k in ("doi", "titulo", "ano")}]))


def retira(doi):
    grava(INCLUIDOS, para_json([i for i in le_incluidos() if i["doi"] != doi]))
