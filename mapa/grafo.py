"""Junta as referencias das tres bases e monta o grafo do acervo."""
import json
from collections import Counter
from itertools import combinations
from pathlib import Path
from mapa import versoes
from mapa.acervo import textos_dos_bibs
from mapa.busca import chaves as chaves_da_obra, confere_versoes, le_incluidos
from mapa.caminho import monta_evolucao
from mapa.config import ARTIGOS, FALTAS, GRAFO, NOMES_LINHAS, GERADOS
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
        print("no DOI on Crossref:", a["titulo"][:60], "->", a["doi"], obra and obra["id"])


def listas_de_referencias(oa, s2, cr, refs_openalex):
    """Referencias de um artigo em cada base, como pares (doi, titulo)."""
    return dict(
        openalex=[(limpa_doi(refs_openalex[r]["doi"]), refs_openalex[r]["title"]) for r in oa.get("referenced_works", []) if r in refs_openalex],
        semantic=[(limpa_doi((r.get("externalIds") or {}).get("DOI")), r.get("title")) for r in s2.get("references") or []],
        crossref=[(limpa_doi(r.get("DOI")), r.get("article-title")) for r in cr.get("reference", [])])


def metadados(oa, s2, cr, da_busca):
    """O que a busca trouxe so entra onde as bases da coleta nao tem nada, como em artigos que so estao no arXiv."""
    autores = [f"{x.get('given', '')} {x.get('family', '')}".strip() for x in cr.get("author", [])] or \
              [x["author"]["display_name"] for x in oa.get("authorships", [])] or [x["name"] for x in s2.get("authors") or []] or da_busca.get("autores") or []
    sobrenome = (cr.get("author") or [{}])[0].get("family") or (autores[0].split()[-1] if autores else "?")
    ano = ((cr.get("issued") or {}).get("date-parts") or [[None]])[0][0] or oa.get("publication_year") or s2.get("year") or da_busca.get("ano")
    return dict(autores=autores, ano=ano, curto=f"{sobrenome} {ano}",
                veiculo=(cr.get("container-title") or [""])[0] or s2.get("venue") or da_busca.get("veiculo") or "",
                citado=max(oa.get("cited_by_count") or 0, s2.get("citationCount") or 0, da_busca.get("citado") or 0),
                resumo=resumo_openalex(oa.get("abstract_inverted_index")) or s2.get("abstract") or da_busca.get("resumo") or "")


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
            print("  merged:", t1[:60], "|", t2[:60])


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
        da_busca = dict(a.get("da_busca") or {})
        for doi in a.get("outros_dois", []):  # o preprint soma as referencias dele e recebe as citacoes que apontam para ele
            outras = [fontes[base].get(doi) or {} for base in ("openalex", "semantic", "crossref")]
            for base, refs in listas_de_referencias(*outras, fontes["refs_openalex"]).items():
                listas[base] = listas[base] + [r for r in refs if r not in listas[base]]
            uniao.junta(chaves[-1], uniao.add(doi, None))
            da_busca["resumo"] = da_busca.get("resumo") or metadados(*outras, {})["resumo"]
        nomes_por_artigo.append(registra_referencias(uniao, listas))
        a.update(metadados(oa, s2, cr, da_busca), contagem={base: len(refs) for base, refs in listas.items()})
    for nomes in nomes_por_artigo:
        junta_titulos_parecidos(uniao, nomes)
    for a, curto in zip(artigos, distingue_repetidos([a["curto"] for a in artigos])):
        a["curto"] = curto

    titulos = {}
    for nomes in nomes_por_artigo:
        for chave, titulo in nomes.items():
            titulos.setdefault(uniao.raiz(chave), titulo)
    refs = [{uniao.raiz(k) for k in nomes} - {uniao.raiz(chave)} for nomes, chave in zip(nomes_por_artigo, chaves)]
    nos = [{k: a[k] for k in CAMPOS_NO} | dict(pdf=Path(a["pdf"]).as_uri() if a["pdf"] else None, id=i, nrefs=len(refs[i])) | ({"outros_dois": a["outros_dois"]} if a.get("outros_dois") else {}) for i, a in enumerate(artigos)]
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
        print(f"{n['id']:2} {n['curto'][:22]:22} refs {n['contagem']} union {n['nrefs']:3} abstract {bool(n['resumo'])!s:5} edges {arestas}")
    print("citations", len(grafo["citacoes"]), "| pairs with shared refs", len(grafo["comuns"]))
    for linha in grafo["linhas"]["grupos"]:
        print(f"research line: {linha['nome']} ({len(linha['artigos'])})")
    print("main path:", " -> ".join(grafo["nos"][i]["curto"] for i in grafo["evolucao"]["principal"]))


def junta_incluidos(artigos, incluidos):
    """O artigo incluido pela busca sai da lista extra quando o PDF dele entra no acervo."""
    com_pdf = {c for a in artigos for c in chaves_da_obra(a)}
    preprints = {c for a in artigos if versoes.e_preprint(a["doi"]) for c in chaves_da_obra(a)}
    publicado = lambda i: not versoes.e_preprint(i["doi"]) and i["doi"] not in com_pdf and not preprints.isdisjoint(chaves_da_obra(i))
    return artigos + [dict(pdf=None, titulo=i["titulo"], doi=i["doi"], da_busca=i, **({"outros_dois": i["outros_dois"]} if i.get("outros_dois") else {})) for i in incluidos if com_pdf.isdisjoint(chaves_da_obra(i)) or publicado(i)]


def une_versoes(artigos, fontes):
    """So depois da coleta ha autores e ano para comparar."""
    dados = [a | {c: v for c, v in metadados(*(fontes[b].get(a["doi"]) or {} for b in ("openalex", "semantic", "crossref")), a.get("da_busca") or {}).items() if c in ("autores", "ano")} for a in artigos]
    unidos, trocas = versoes.une(dados)
    for de, para in trocas.items():
        print("versions of the same work:", de, "->", para)
    versoes.leva_o_que_ja_foi_feito(trocas)
    return unidos


def coleta():
    """Devolve o aviso do que faltou baixar, ou vazio. As faltas ficam gravadas, para a pagina mostrar ate a proxima coleta."""
    artigos = json.loads(ARTIGOS.read_text()) if ARTIGOS.exists() else []  # sem PDFs, so ha os aceitos na busca
    completa_sem_doi(artigos)
    artigos = junta_incluidos(artigos, le_incluidos())
    artigos = versoes.solta_diferentes(artigos)
    fontes = coleta_fontes([d for a in artigos if a["doi"] for d in (a["doi"], *a.get("outros_dois", []))])
    artigos = une_versoes(artigos, fontes)
    grafo = monta_grafo(artigos, fontes)
    poe_latex(grafo["nos"], fontes["crossref"], chaves_dos_bibs(textos_dos_bibs()))
    grava(GRAFO, para_json(grafo))
    grava(FALTAS, para_json(fontes["faltas"]))
    grava_js(GERADOS / "dados.js", DADOS=grafo)
    confere_versoes()
    mostra_resumo(grafo)
    return fontes["faltas"]["aviso"]
