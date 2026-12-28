"""Evolucao do acervo: caminho principal (main path) das citacoes, com peso SPC.

SPC (search path count, Batagelj 2003): em quantos caminhos, dos artigos que nao citam ninguem do acervo
ate os que ninguem do acervo cita, a ligacao aparece. O caminho principal e o de maior soma de SPC.
As ligacoes vao do artigo citado para o que cita, no sentido em que a ideia avanca.
"""
from collections import defaultdict


def vizinhos(ligacoes):
    entram, saem = defaultdict(list), defaultdict(list)
    for a, b in ligacoes:
        saem[a].append(b)
        entram[b].append(a)
    return entram, saem


def acha_ciclo(ligacoes):
    """Ligacoes de um ciclo, ou lista vazia."""
    _, saem = vizinhos(ligacoes)
    prontos = set()

    def visita(x, trilha):
        if x in trilha:
            ciclo = trilha[trilha.index(x):] + [x]
            return list(zip(ciclo, ciclo[1:]))
        if x in prontos:
            return []
        for y in saem.get(x, []):
            ciclo = visita(y, trilha + [x])
            if ciclo:
                return ciclo
        prontos.add(x)
        return []

    return next((c for c in (visita(x, []) for x in sorted(saem)) if c), [])


def sem_ciclos(ligacoes, anos):
    """Tira de cada ciclo a ligacao que mais volta no tempo. Devolve (mantidas, retiradas)."""
    mantidas, retiradas = list(ligacoes), []
    while ciclo := acha_ciclo(mantidas):
        pior = max(ciclo, key=lambda l: ((anos[l[0]] or 0) - (anos[l[1]] or 0), l))
        mantidas.remove(pior)
        retiradas.append(pior)
    return mantidas, retiradas


def ordem_topologica(ligacoes):
    entram, saem = vizinhos(ligacoes)
    faltam = {x: len(entram.get(x, [])) for l in ligacoes for x in l}
    fila, ordem = sorted(x for x, n in faltam.items() if not n), []
    while fila:
        x = fila.pop(0)
        ordem.append(x)
        for y in saem.get(x, []):
            faltam[y] -= 1
            if not faltam[y]:
                fila.append(y)
    return ordem


def pesos_spc(ligacoes, ordem):
    entram, saem = vizinhos(ligacoes)
    antes, depois = {}, {}
    for x in ordem:
        antes[x] = sum(antes[y] for y in entram.get(x, [])) or 1
    for x in reversed(ordem):
        depois[x] = sum(depois[y] for y in saem.get(x, [])) or 1
    return {(a, b): antes[a] * depois[b] for a, b in ligacoes}


def caminho_principal(spc, ordem):
    """Ligacoes de todos os caminhos com a maior soma de SPC; empates ficam."""
    entram, saem = vizinhos(spc)
    ate, desde = {}, {}
    for x in ordem:
        ate[x] = max((ate[y] + spc[y, x] for y in entram.get(x, [])), default=0)
    for x in reversed(ordem):
        desde[x] = max((spc[x, y] + desde[y] for y in saem.get(x, [])), default=0)
    maior = max(ate.values(), default=0)
    return {(a, b) for (a, b), peso in spc.items() if ate[a] + peso + desde[b] == maior}


def ligacoes_diretas(ligacoes, ordem):
    """Tira a ligacao A -> C quando ja existe um percurso A -> B -> C (reducao transitiva)."""
    _, saem = vizinhos(ligacoes)
    alcanca = {}
    for x in reversed(ordem):
        alcanca[x] = set(saem.get(x, [])).union(*(alcanca[y] for y in saem.get(x, [])))
    return {(a, b) for a, b in ligacoes if not any(b in alcanca[y] for y in saem[a])}


def monta_evolucao(citacoes, anos):
    ligacoes, retiradas = sem_ciclos([(c["para"], c["de"]) for c in citacoes], anos)
    if retiradas:
        print(f"AVISO: citacoes em circulo; {len(retiradas)} ficaram fora da linha do tempo: {retiradas}")
    ordem = ordem_topologica(ligacoes)
    spc = pesos_spc(ligacoes, ordem)
    principal, diretas = caminho_principal(spc, ordem), ligacoes_diretas(ligacoes, ordem)
    no_caminho = {x for l in principal for x in l}
    return dict(principal=[x for x in ordem if x in no_caminho], retiradas=[dict(de=a, para=b) for a, b in retiradas],
                ligacoes=[dict(de=a, para=b, spc=spc[a, b], principal=(a, b) in principal, direta=(a, b) in diretas) for a, b in ligacoes])
