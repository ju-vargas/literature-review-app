"""Busca por palavras nas bases abertas: OpenAlex, Crossref e arXiv. Nao usa o Claude."""
import html, re, threading, time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
import requests
from mapa.fontes import CAMPOS_OA, CROSSREF, ESPERA, OPENALEX, resumo_openalex
from mapa.textos import limpa_doi, norm

ARXIV = "https://export.arxiv.org/api/query"
ATOM = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom"}
CAMPOS_CR = "DOI,title,author,issued,container-title,is-referenced-by-count,abstract"
RESULTADOS = 15
INTERVALO_ARXIV = 3  # pedido pelas regras de uso do arXiv
trava_arxiv = threading.Lock()


def consulta(url, params):
    r = requests.get(url, params=params, timeout=ESPERA)
    if r.status_code == 429:
        raise RuntimeError("limite gratuito de buscas atingido")
    if not r.ok:
        raise RuntimeError(f"erro HTTP {r.status_code}")
    return r


def limpa(texto):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", texto or "")).split())


def artigo(doi, titulo, ano, autores, veiculo, citado, resumo):
    return dict(doi=limpa_doi(doi), titulo=limpa(titulo) or "Sem título", ano=ano, autores=autores, veiculo=limpa(veiculo), citado=citado, resumo=limpa(resumo))


def de_openalex(obra):
    fonte = (obra.get("primary_location") or {}).get("source") or {}
    return artigo(obra.get("doi"), obra.get("title"), obra.get("publication_year"), [a["author"]["display_name"] for a in obra.get("authorships", [])],
                  fonte.get("display_name"), obra.get("cited_by_count") or 0, resumo_openalex(obra.get("abstract_inverted_index")))


def de_crossref(obra):
    autores = [f"{a.get('given', '')} {a.get('family') or a.get('name') or ''}".strip() for a in obra.get("author", [])]
    ano = ((obra.get("issued") or {}).get("date-parts") or [[None]])[0][0]
    return artigo(obra["DOI"], (obra.get("title") or [""])[0], ano, autores, (obra.get("container-title") or [""])[0], obra.get("is-referenced-by-count") or 0, obra.get("abstract"))


def de_arxiv(entrada):
    texto = lambda caminho: entrada.findtext(caminho, "", ATOM)
    numero = re.sub(r"v\d+$", "", texto("a:id").rsplit("/abs/", 1)[-1])
    return artigo(texto("x:doi") or f"10.48550/arxiv.{numero}", texto("a:title"), int(texto("a:published")[:4]), [a.text for a in entrada.findall("a:author/a:name", ATOM)],
                  texto("x:journal_ref") or "arXiv", None, texto("a:summary"))


def busca_openalex(termo, desde):
    filtro = {"filter": f"from_publication_date:{desde}"} if desde else {}
    return [de_openalex(o) for o in consulta(OPENALEX, {"search": termo, "per-page": RESULTADOS, "select": CAMPOS_OA} | filtro).json()["results"]]


def busca_crossref(termo, desde):
    filtro = "type:journal-article,type:proceedings-article" + (f",from-pub-date:{desde}" if desde else "")
    return [de_crossref(o) for o in consulta(CROSSREF, {"query.bibliographic": termo, "rows": RESULTADOS, "filter": filtro, "select": CAMPOS_CR}).json()["message"]["items"]]


def busca_arxiv(termo, desde):
    palavras = re.findall(r"\w+", termo)
    if not palavras:
        return []
    pedido = " AND ".join(f"all:{p}" for p in palavras) + (f" AND submittedDate:[{desde:%Y%m%d}0000 TO 299912312359]" if desde else "")
    with trava_arxiv:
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
                igual = a | dict(bases=[], posicao=posicao)
                juntos.append(igual)
            if base not in igual["bases"]:
                igual["bases"].append(base)
            igual.update(posicao=min(igual["posicao"], posicao), doi=igual["doi"] or a["doi"], resumo=igual["resumo"] or a["resumo"])
            dono.update({c: igual for c in chaves})
    juntos.sort(key=lambda a: (-len(a["bases"]), a["posicao"]))
    return [{k: v for k, v in a.items() if k != "posicao"} for a in juntos]


def busca_artigos(termo, desde=None):
    """Devolve (artigos, avisos). Uma base fora do ar nao impede as outras."""
    por_base, avisos = {}, []
    with ThreadPoolExecutor(len(BASES)) as ex:
        pedidos = {base: ex.submit(busca, termo, desde) for base, busca in BASES.items()}
    for base, pedido in pedidos.items():
        try:
            por_base[base] = pedido.result()
        except requests.RequestException:
            avisos.append(f"{base}: sem resposta")
        except (RuntimeError, ValueError, KeyError, ET.ParseError) as e:
            avisos.append(f"{base}: {e}")
    if not por_base:
        raise RuntimeError("Nenhuma base respondeu. " + "; ".join(avisos) + ".")
    return junta(por_base), avisos
