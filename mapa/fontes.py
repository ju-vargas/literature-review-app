"""Consultas a OpenAlex, Semantic Scholar e Crossref.

As respostas ficam em dados/bruto; apague um arquivo de la para baixar de novo.
"""
import hashlib, json, os, re, time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import urlsplit
import requests
from mapa import uso
from mapa.config import BRUTO
from mapa.saida import grava
from mapa.textos import MESMO_TITULO, limpa_doi, norm, parecido

OPENALEX = "https://api.openalex.org/works"
FONTES_OPENALEX = "https://api.openalex.org/sources"  # revistas, conferencias e repositorios
CROSSREF = "https://api.crossref.org/works"
SEMANTIC = "https://api.semanticscholar.org/graph/v1/paper/batch"
CAMPOS_OA = "id,doi,title,publication_year,authorships,primary_location,cited_by_count,referenced_works,abstract_inverted_index"
CAMPOS_S2 = "title,abstract,year,venue,authors,citationCount,referenceCount,references.title,references.externalIds"
CHAVE_OPENALEX = "MAPA_OPENALEX_CHAVE"  # opcional e gratuita, em openalex.org
TENTATIVAS, MAIOR_PAUSA = 3, 60
ESPERA = 40


class LimiteAtingido(SystemExit):
    """Sem tratamento, encerra o comando com a explicacao."""
    def __init__(self, explicacao, segundos=0):
        super().__init__(explicacao)
        self.volta = (uso.agora() + timedelta(seconds=segundos)).isoformat() if segundos else None


def autorizacao(url):
    """No cabecalho, e nao no endereco, que aparece nas mensagens de erro."""
    chave = os.environ.get(CHAVE_OPENALEX)
    return {"Authorization": f"Bearer {chave}"} if chave and url in (OPENALEX, FONTES_OPENALEX) else {}


def confere_openalex():
    """O menor pedido possivel, so para ler nos cabecalhos quanto resta do limite."""
    uso.registra_resposta(OPENALEX, requests.get(OPENALEX, params={"per-page": 1, "select": "id"}, headers=autorizacao(OPENALEX), timeout=ESPERA))


def segundos_pedidos(resposta):
    pedidos = resposta.headers.get("Retry-After", "")
    return int(pedidos) if pedidos.isdigit() else 0


def explica_limite(url, segundos):
    texto = f"{urlsplit(url).hostname} reached its request limit"
    if segundos:
        horas, minutos = divmod(segundos // 60 + 1, 60)
        texto += f", which resets in about {f'{horas} h ' if horas else ''}{minutos} min"
    texto += ". What was already downloaded is saved; run it again later to continue."
    if url == OPENALEX and not os.environ.get(CHAVE_OPENALEX):
        texto += f" A free key from openalex.org has its own limit: set {CHAVE_OPENALEX} before opening the app."
    return texto


def baixar(nome, url, metodo="get", opcional=False, **kw):
    arq = BRUTO / f"{re.sub(r'[^a-z0-9.]+', '_', nome.lower())}.json"
    if arq.exists():
        return json.loads(arq.read_text())
    for tentativa in range(TENTATIVAS):
        r = uso.registra_resposta(url, requests.request(metodo, url, timeout=ESPERA, headers=autorizacao(url), **kw))
        if r.status_code != 429 and r.status_code < 500:
            break
        if r.status_code == 429 and segundos_pedidos(r) > MAIOR_PAUSA:
            break
        time.sleep(2 ** (tentativa + 1))
    if r.status_code == 404:
        return None
    if opcional and not r.ok:
        print(f"WARNING: {nome} unavailable (HTTP {r.status_code}); run it again later to complete the data")
        return None
    if r.status_code == 429:
        raise LimiteAtingido(explica_limite(url, segundos_pedidos(r)), segundos_pedidos(r))
    r.raise_for_status()
    BRUTO.mkdir(parents=True, exist_ok=True)
    grava(arq, r.text)
    return r.json()


def consulta_crossref(caminho="", **params):
    """Consulta sem cache, usada para achar DOIs."""
    r = uso.registra_resposta(CROSSREF, requests.get(CROSSREF + caminho, params=params, timeout=ESPERA))
    time.sleep(0.3)
    return r.json()["message"] if r.ok else None


def lotes(xs, n):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def nome_do_lote(prefixo, itens):
    """O nome depende do conteudo: se a lista de artigos mudar, a resposta antiga nao serve."""
    return f"{prefixo}_{hashlib.sha256(json.dumps(itens).encode()).hexdigest()[:16]}"


def resumo_openalex(indice):
    if not indice:
        return ""
    return " ".join(p for _, p in sorted((i, p) for p, posicoes in indice.items() for i in posicoes))


def busca_openalex(titulo):
    achados = baixar("oa_busca_" + norm(titulo)[:60], OPENALEX, params={"search": titulo, "per-page": 5, "select": CAMPOS_OA})
    return next((w for w in achados["results"] if w["title"] and parecido(titulo, w["title"]) >= MESMO_TITULO), None)


def obras_openalex(dois):
    obras = []
    for lote in lotes(dois, 40):
        obras += baixar(nome_do_lote("oa_artigos", lote), OPENALEX, params={"filter": "doi:" + "|".join(lote), "per-page": 100, "select": CAMPOS_OA})["results"]
    return {limpa_doi(w["doi"]): w for w in obras}


def referencias_openalex(ids, executor):
    """Devolve (referencias, faltas). Se o limite acabar no meio, o mapa sai com as que ja vieram: os artigos nao dependem delas."""
    limites, perdidas = [], []

    def baixa_lote(lote):
        try:
            return baixar(nome_do_lote("oa_refs", lote), OPENALEX, params={
                "filter": "openalex:" + "|".join(lote), "per-page": 100, "select": "id,doi,title,publication_year"})["results"]
        except LimiteAtingido as e:
            limites.append(e)
            perdidas.extend(lote)
            return []

    refs = {w["id"]: w for parte in executor.map(baixa_lote, lotes(ids, 50)) for w in parte}
    return refs, dict(faltam=len(perdidas), total=len(ids), volta=limites[0].volta if limites else None, aviso=str(limites[0]) if limites else "")


def obras_semantic(dois):
    if not dois:
        return {}
    obras = baixar(nome_do_lote("s2_artigos", dois), SEMANTIC, "post", True, params={"fields": CAMPOS_S2}, json={"ids": ["DOI:" + d for d in dois]})
    return dict(zip(dois, obras or []))


def contextos_semantic(doi):
    r = baixar("s2_contextos_" + doi, SEMANTIC.replace("/batch", f"/DOI:{doi}/references"), opcional=True, params={"fields": "contexts,title,externalIds", "limit": 1000})
    return (r or {}).get("data") or []


def obras_crossref(dois, executor):
    respostas = executor.map(lambda d: baixar("cr_" + d, f"{CROSSREF}/{d}"), dois)
    return {d: (r or {}).get("message") or {} for d, r in zip(dois, respostas)}


def coleta_fontes(dois):
    openalex = obras_openalex(dois)
    ids = sorted({r.rsplit("/", 1)[1] for w in openalex.values() for r in w["referenced_works"]})
    with ThreadPoolExecutor(4) as ex:
        semantic = ex.submit(obras_semantic, dois)
        crossref = obras_crossref(dois, ex)
        refs, faltas = referencias_openalex(ids, ex)
        print(f"distinct references on OpenAlex: {len(ids)}, resolved: {len(refs)}")
        return dict(openalex=openalex, semantic=semantic.result(), crossref=crossref, refs_openalex=refs, faltas=faltas)
