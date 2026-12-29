"""Equipes de autores, as que se citam entre si e as que tratam do mesmo assunto sem se citar. E um calculo, sem IA."""
import re, unicodedata
from collections import Counter
from itertools import combinations
from mapa.classificacao import chave_artigo
from mapa.config import GERADOS
from mapa.saida import grava_js

MINIMO_POSSIVEIS = 3


def partes(nome):
    limpo = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower().replace("-", "")
    return re.findall(r"[a-z]+", limpo)


def mesma_pessoa(a, b):
    """'H. Prabhu' e 'Hemanth Prabhu' sim; 'Yuan-Hao Huang' e 'Yongming Huang' nao."""
    a, b = partes(a), partes(b)
    if not a or not b or a[-1] != b[-1]:
        return False
    return a[0] == b[0] or (min(len(a[0]), len(b[0])) == 1 and a[0][0] == b[0][0])


def componentes(itens, ligados):
    pai = {i: i for i in itens}

    def raiz(i):
        while pai[i] != i:
            i = pai[i]
        return i

    for a, b in combinations(itens, 2):
        if ligados(a, b):
            pai[raiz(b)] = raiz(a)
    grupos = {}
    for i in itens:
        grupos.setdefault(raiz(i), []).append(i)
    return sorted(grupos.values(), key=lambda g: (-len(g), g[0]))


def calcula(nos, citacoes, assuntos):
    equipes = componentes(range(len(nos)), lambda a, b: any(mesma_pessoa(x, y) for x in nos[a]["autores"] for y in nos[b]["autores"]))
    dona = {i: e for e, artigos in enumerate(equipes) for i in artigos}
    peso = Counter((dona[c["de"]], dona[c["para"]]) for c in citacoes if dona[c["de"]] != dona[c["para"]])
    bolhas = [g for g in componentes(range(len(equipes)), lambda a, b: peso[a, b] and peso[b, a]) if len(g) > 1]
    existe = {(c["de"], c["para"]) for c in citacoes}
    ignoram = []
    for a, b in combinations(range(len(equipes)), 2):
        if peso[a, b] or peso[b, a]:
            continue
        assunto = lambda i: assuntos.get(chave_artigo(nos[i]))
        # so conta quando o mais novo podia citar o mais velho
        possiveis = [(i, j) for x, y in ((a, b), (b, a)) for i in equipes[x] for j in equipes[y]
                     if (nos[i]["ano"] or 0) > (nos[j]["ano"] or 9999) and assunto(i) is not None and assunto(i) == assunto(j) and (i, j) not in existe]
        if len(possiveis) >= MINIMO_POSSIVEIS:
            ignoram.append(dict(a=a, b=b, possiveis=len(possiveis), assuntos=sorted({assunto(i) for i, _ in possiveis})))
    nomes = lambda artigos: [n for n, _ in Counter(autor for i in artigos for autor in nos[i]["autores"]).most_common(3)]
    return dict(equipes=[dict(nomes=nomes(e), artigos=[chave_artigo(nos[i]) for i in e]) for e in equipes], bolhas=bolhas,
                citam=[dict(de=a, para=b, peso=p) for (a, b), p in sorted(peso.items())], ignoram=sorted(ignoram, key=lambda p: -p["possiveis"]))


def publica(grafo, divisao):
    grava_js(GERADOS / "comunidades.js", COMUNIDADES=calcula(grafo["nos"], grafo["citacoes"], divisao["artigos"]))
