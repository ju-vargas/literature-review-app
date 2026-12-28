"""Junta as referencias das tres bases e monta o grafo do acervo."""
import json
from collections import Counter
from itertools import combinations
from pathlib import Path
from mapa.acervo import textos_dos_bibs
from mapa.busca import le_incluidos
from mapa.caminho import monta_evolucao
from mapa.config import ARTIGOS, GRAFO, NOMES_LINHAS, PAGINA
from mapa.fontes import busca_openalex, coleta_fontes, resumo_openalex
from mapa.latex import chaves_dos_bibs, poe_latex
from mapa.linhas import monta_linhas
from mapa.saida import grava, grava_js, para_json
from mapa.textos import MESMA_REFERENCIA, limpa_doi, norm, parecido

CAMPOS_NO = ("titulo", "curto", "autores", "ano", "veiculo", "doi", "resumo", "citado", "pdf", "contagem")
TITULO_CURTO_DEMAIS = 20


class Uniao:
    """Junta DOI e titulo da mesma obra vindos de bases diferentes."""
    def __init__(self):
        self.pai = {}

    def raiz(self, x):
        self.pai.setdefault(x, x)
        while self.pai[x] != x:
            x = self.pai[x]
        return x

    def add(self, doi, titulo):
        chaves = ["d:" + doi] if doi else []
        if titulo and len(norm(titulo)) >= TITULO_CURTO_DEMAIS:
            chaves.append("t:" + norm(titulo))
        if not chaves:
            return None
        for c in chaves[1:]:
            self.pai[self.raiz(c)] = self.raiz(chaves[0])
        return chaves[0]

    def junta(self, a, b):
        menor, maior = sorted((self.raiz(a), self.raiz(b)))
        self.pai[maior] = menor


def completa_sem_doi(artigos):
    for a in artigos:
        if a["doi"]:
            continue
        obra = busca_openalex(a["titulo"])
        if obra:
            a["doi"], a["titulo"] = limpa_doi(obra["doi"]), obra["title"]
        print("sem DOI na Crossref:", a["titulo"][:60], "->", a["doi"], obra and obra["id"])


def listas_de_referencias(oa, s2, cr, refs_openalex):
    """Referencias de um artigo em cada base, como pares (doi, titulo)."""
    return dict(
        openalex=[(limpa_doi(refs_openalex[r]["doi"]), refs_openalex[r]["title"]) for r in oa.get("referenced_works", []) if r in refs_openalex],
        semantic=[(limpa_doi((r.get("externalIds") or {}).get("DOI")), r.get("title")) for r in s2.get("references") or []],
        crossref=[(limpa_doi(r.get("DOI")), r.get("article-title")) for r in cr.get("reference", [])])


def metadados(oa, s2, cr):
    autores = [f"{x.get('given', '')} {x.get('family', '')}".strip() for x in cr.get("author", [])] or \
              [x["author"]["display_name"] for x in oa.get("authorships", [])] or [x["name"] for x in s2.get("authors") or []]
    sobrenome = (cr.get("author") or [{}])[0].get("family") or (autores[0].split()[-1] if autores else "?")
    ano = ((cr.get("issued") or {}).get("date-parts") or [[None]])[0][0] or oa.get("publication_year") or s2.get("year")
    return dict(autores=autores, ano=ano, curto=f"{sobrenome} {ano}",
                veiculo=(cr.get("container-title") or [""])[0] or s2.get("venue") or "",
                citado=max(oa.get("cited_by_count") or 0, s2.get("citationCount") or 0),
                resumo=resumo_openalex(oa.get("abstract_inverted_index")) or s2.get("abstract") or "")


def registra_referencias(uniao, listas):
    """Devolve {chave: titulo} das referencias de um artigo."""
    nomes = {}
    for lista in listas.values():
        for doi, titulo in lista:
            chave = uniao.add(doi, titulo)
            if chave:
                nomes.setdefault(chave, titulo or doi)
    return nomes


def junta_titulos_parecidos(uniao, nomes):
    """So junta se um dos lados nao tem DOI: dois DOIs diferentes sao obras diferentes."""
    for (k1, t1), (k2, t2) in combinations(nomes.items(), 2):
        falta_doi = k1[0] == "t" or k2[0] == "t"
        if falta_doi and uniao.raiz(k1) != uniao.raiz(k2) and parecido(t1, t2) >= MESMA_REFERENCIA:
            uniao.junta(k1, k2)
            print("  juntei:", t1[:60], "|", t2[:60])


def distingue_repetidos(rotulos):
    """Li 2017, Li 2017 -> Li 2017a, Li 2017b."""
    total, vistos, saida = Counter(rotulos), Counter(), []
    for r in rotulos:
        saida.append(r + chr(ord("a") + vistos[r]) if total[r] > 1 else r)
        vistos[r] += 1
    return saida


def monta_grafo(artigos, fontes):
    uniao, chaves, nomes_por_artigo, artigos = Uniao(), [], [], [dict(a) for a in artigos]
    for a in artigos:
        oa, s2, cr = (fontes[base].get(a["doi"]) or {} for base in ("openalex", "semantic", "crossref"))
        listas = listas_de_referencias(oa, s2, cr, fontes["refs_openalex"])
        chaves.append(uniao.add(a["doi"], a["titulo"]))
        nomes_por_artigo.append(registra_referencias(uniao, listas))
        a.update(metadados(oa, s2, cr), contagem={base: len(refs) for base, refs in listas.items()})
    for nomes in nomes_por_artigo:
        junta_titulos_parecidos(uniao, nomes)
    for a, curto in zip(artigos, distingue_repetidos([a["curto"] for a in artigos])):
        a["curto"] = curto

    titulos = {}
    for nomes in nomes_por_artigo:
        for chave, titulo in nomes.items():
            titulos.setdefault(uniao.raiz(chave), titulo)
    refs = [{uniao.raiz(k) for k in nomes} - {uniao.raiz(chave)} for nomes, chave in zip(nomes_por_artigo, chaves)]
    nos = [{k: a[k] for k in CAMPOS_NO} | dict(pdf=Path(a["pdf"]).as_uri() if a["pdf"] else None, id=i, nrefs=len(refs[i])) for i, a in enumerate(artigos)]
    citacoes = citacoes_internas(refs, [uniao.raiz(c) for c in chaves])
    return dict(nos=nos, citacoes=citacoes, comuns=referencias_em_comum(refs, titulos),
                evolucao=monta_evolucao(citacoes, [n["ano"] for n in nos]),
                linhas=monta_linhas(refs, titulos, nos, NOMES_LINHAS))


def citacoes_internas(refs, raizes):
    dono = {r: i for i, r in enumerate(raizes)}
    return [dict(de=i, para=dono[r]) for i, citadas in enumerate(refs) for r in sorted(citadas) if r in dono]


def referencias_em_comum(refs, titulos):
    pares = ((i, j, refs[i] & refs[j]) for i, j in combinations(range(len(refs)), 2))
    return [dict(de=i, para=j, peso=len(x), titulos=sorted(titulos.get(r, r) for r in x)) for i, j, x in pares if x]


def mostra_resumo(grafo):
    for n in grafo["nos"]:
        arestas = sum(n["id"] in (e["de"], e["para"]) for e in grafo["citacoes"])
        print(f"{n['id']:2} {n['curto'][:22]:22} refs {n['contagem']} uniao {n['nrefs']:3} resumo {bool(n['resumo'])!s:5} arestas {arestas}")
    print("citacoes", len(grafo["citacoes"]), "| pares com ref. comum", len(grafo["comuns"]))
    for linha in grafo["linhas"]["grupos"]:
        print(f"linha de pesquisa: {linha['nome']} ({len(linha['artigos'])})")
    print("caminho principal:", " -> ".join(grafo["nos"][i]["curto"] for i in grafo["evolucao"]["principal"]))


def junta_incluidos(artigos, incluidos):
    """O artigo incluido pela busca sai da lista extra quando o PDF dele entra no acervo."""
    com_pdf = {a["doi"] for a in artigos}
    return artigos + [dict(pdf=None, titulo=i["titulo"], doi=i["doi"]) for i in incluidos if i["doi"] not in com_pdf]


def coleta():
    artigos = json.loads(ARTIGOS.read_text())
    completa_sem_doi(artigos)
    artigos = junta_incluidos(artigos, le_incluidos())
    fontes = coleta_fontes([a["doi"] for a in artigos if a["doi"]])
    grafo = monta_grafo(artigos, fontes)
    poe_latex(grafo["nos"], fontes["crossref"], chaves_dos_bibs(textos_dos_bibs()))
    grava(GRAFO, para_json(grafo))
    grava_js(PAGINA / "dados.js", DADOS=grafo)
    mostra_resumo(grafo)
