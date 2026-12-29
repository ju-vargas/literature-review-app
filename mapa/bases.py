"""Busca por palavras nas bases abertas: OpenAlex, Crossref e arXiv. Nao usa o Claude."""
import html, os, re, time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import requests
from mapa import consulta as consultas
from mapa.fontes import CAMPOS_OA, CROSSREF, ESPERA, OPENALEX, resumo_openalex
from mapa.textos import limpa_doi, norm
from mapa.versoes import junta_dois

ARXIV = "https://export.arxiv.org/api/query"
ATOM = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom"}
CAMPOS_DA_BUSCA = CAMPOS_OA + ",best_oa_location"
CAMPOS_CR = "DOI,title,author,issued,container-title,is-referenced-by-count,abstract"
RESULTADOS = 25  # por termo e por base
CONFERIDOS_CROSSREF = 100  # a Crossref ignora AND, OR e aspas; destes, ficam so os que cumprem o termo
INTERVALO_ARXIV = 3  # pedido pelas regras de uso do arXiv
TENTATIVAS, MAIOR_PAUSA = 2, 60
CHAVE_OPENALEX = "MAPA_OPENALEX_CHAVE"  # opcional e gratuita, em openalex.org


class Limite(RuntimeError):
    """A base pediu para parar por enquanto."""


def pausa_pedida(resposta):
    pedida = resposta.headers.get("Retry-After", "")
    return int(pedida) + 1 if pedida.isdigit() else MAIOR_PAUSA


def consulta(url, params):
    for tentativa in range(TENTATIVAS):
        r = requests.get(url, params=params, timeout=ESPERA)
        if r.status_code != 429:
            break
        pausa = pausa_pedida(r)
        if tentativa + 1 == TENTATIVAS or pausa > MAIOR_PAUSA:
            raise Limite("search limit reached")
        time.sleep(pausa)
    if not r.ok:
        raise RuntimeError(f"HTTP error {r.status_code}")
    return r


def limpa(texto):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", texto or "")).split())


def link_seguro(url):
    """O endereco vem de fora e vira link na pagina."""
    return url if url and url.startswith(("https://", "http://")) else None


def artigo(doi, titulo, ano, autores, veiculo, citado, resumo, pdf_aberto=None):
    """pdf_aberto e o endereco do PDF gratuito, quando a base informa um."""
    return dict(pdf_aberto=link_seguro(pdf_aberto), doi=limpa_doi(doi), titulo=limpa(titulo) or "Untitled", ano=ano, autores=autores, veiculo=limpa(veiculo), citado=citado, resumo=limpa(resumo))


def de_openalex(obra):
    fonte = (obra.get("primary_location") or {}).get("source") or {}
    return artigo(obra.get("doi"), obra.get("title"), obra.get("publication_year"), [a["author"]["display_name"] for a in obra.get("authorships", [])],
                  fonte.get("display_name"), obra.get("cited_by_count") or 0, resumo_openalex(obra.get("abstract_inverted_index")), (obra.get("best_oa_location") or {}).get("pdf_url"))


def de_crossref(obra):
    autores = [f"{a.get('given', '')} {a.get('family') or a.get('name') or ''}".strip() for a in obra.get("author", [])]
    ano = ((obra.get("issued") or {}).get("date-parts") or [[None]])[0][0]
    return artigo(obra["DOI"], (obra.get("title") or [""])[0], ano, autores, (obra.get("container-title") or [""])[0], obra.get("is-referenced-by-count") or 0, obra.get("abstract"))


def de_arxiv(entrada):
    texto = lambda caminho: entrada.findtext(caminho, "", ATOM)
    numero = re.sub(r"v\d+$", "", texto("a:id").rsplit("/abs/", 1)[-1])
    return artigo(texto("x:doi") or f"10.48550/arxiv.{numero}", texto("a:title"), int(texto("a:published")[:4]), [a.text for a in entrada.findall("a:author/a:name", ATOM)],
                  texto("x:journal_ref") or "arXiv", None, texto("a:summary"), f"https://arxiv.org/pdf/{numero}")


def busca_openalex(termo, desde, ate=None):
    params = {"search": termo, "per-page": RESULTADOS, "select": CAMPOS_DA_BUSCA}
    if filtros := [f"{nome}:{dia}" for nome, dia in (("from_publication_date", desde), ("to_publication_date", ate)) if dia]:
        params["filter"] = ",".join(filtros)
    if os.environ.get(CHAVE_OPENALEX):
        params["api_key"] = os.environ[CHAVE_OPENALEX]
    return [de_openalex(o) for o in consulta(OPENALEX, params).json()["results"]]


def busca_crossref(termo, desde, ate=None):
    arvore, conferir = consultas.le(termo), consultas.estruturado(termo)
    filtro = "type:journal-article,type:proceedings-article" + (f",from-pub-date:{desde}" if desde else "") + (f",until-pub-date:{ate}" if ate else "")
    params = {"query.bibliographic": consultas.em_palavras(arvore), "rows": CONFERIDOS_CROSSREF if conferir else RESULTADOS, "filter": filtro, "select": CAMPOS_CR}
    artigos = [de_crossref(o) for o in consulta(CROSSREF, params).json()["message"]["items"]]
    return [a for a in artigos if not conferir or consultas.casa(arvore, a["titulo"] + " " + a["resumo"])][:RESULTADOS]


def busca_arxiv(termo, desde, ate=None):
    pedido = consultas.para_arxiv(consultas.le(termo))
    if desde or ate:
        pedido += f" AND submittedDate:[{desde or date(1900, 1, 1):%Y%m%d}0000 TO {ate or date(2999, 12, 31):%Y%m%d}2359]"
    r = consulta(ARXIV, {"search_query": pedido, "max_results": RESULTADOS, "sortBy": "relevance"})
    time.sleep(INTERVALO_ARXIV)
    return [de_arxiv(e) for e in ET.fromstring(r.content).findall("a:entry", ATOM)]


BASES = {"OpenAlex": busca_openalex, "Crossref": busca_crossref, "arXiv": busca_arxiv}


def junta(por_base):
    """Um artigo por DOI ou titulo. Primeiro os que mais bases acharam; no empate, os mais bem colocados."""
    juntos, dono = [], {}
    for base, artigos in por_base.items():
        for posicao, a in enumerate(artigos):
            chaves = [c for c in (a["doi"], norm(a["titulo"])) if c]
            igual = next((dono[c] for c in chaves if c in dono), None)
            if not igual:
                igual = a | dict(bases=[], registros={}, posicao=posicao)
                juntos.append(igual)
            igual["registros"][base] = igual["registros"].get(base, 0) + 1
            junta_dois(igual, a)
            if base not in igual["bases"]:
                igual["bases"].append(base)
            igual.update(posicao=min(igual["posicao"], posicao), resumo=igual["resumo"] or a["resumo"], pdf_aberto=igual.get("pdf_aberto") or a.get("pdf_aberto"))
            dono.update({c: igual for c in chaves})
    juntos.sort(key=lambda a: (-len(a["bases"]), a["posicao"]))
    return [{k: v for k, v in a.items() if k != "posicao"} for a in juntos]


def busca_artigos(termo, desde=None, so=None, ate=None):
    """Devolve (artigos, falhas por base). Uma base fora do ar nao impede as outras."""
    por_base, falhas = {}, {}
    escolhidas = {base: busca for base, busca in BASES.items() if so is None or base in so}
    with ThreadPoolExecutor(len(BASES)) as ex:
        pedidos = {base: ex.submit(busca, termo, desde, ate) for base, busca in escolhidas.items()}
    for base, pedido in pedidos.items():
        try:
            por_base[base] = pedido.result()
        except requests.RequestException:
            falhas[base] = RuntimeError("no response")
        except (RuntimeError, ValueError, KeyError, ET.ParseError) as e:
            falhas[base] = e
    return junta(por_base), falhas
