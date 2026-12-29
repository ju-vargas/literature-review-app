"""Linhas de pesquisa: grupos de artigos que citam as mesmas fontes (Louvain sobre referencias em comum).

Mostram quem segue quem, nao assunto. Para saber quem pertence mesmo a um grupo, a divisao e refeita varias
vezes com parte das referencias; quem troca muito de companhia fica na fronteira.
"""
import math, random
from collections import Counter, defaultdict
from itertools import combinations
from mapa.textos import norm

MINIMO_EM_COMUM = 2
MINIMO_NO_GRUPO = 3
FIRMEZA_MINIMA = 0.6
AMOSTRAS, PARTE_DA_AMOSTRA = 100, 0.8
SEMENTE = 1


def pesos(refs, usadas, quem_cita):
    """Semelhanca entre artigos: referencias em comum, em que as raras no acervo valem mais."""
    rede = defaultdict(dict)
    for i, j in combinations(range(len(refs)), 2):
        comuns = refs[i] & refs[j] & usadas
        if len(comuns) < MINIMO_EM_COMUM:
            continue
        # fsum: o resultado nao depende da ordem do conjunto
        peso = math.fsum(math.log(len(refs) / len(quem_cita[r])) for r in comuns) / math.sqrt(len(refs[i]) * len(refs[j]))
        if peso > 0:
            rede[i][j] = rede[j][i] = peso
    return rede


def move_nos(rede, total, sorteio):
    """Fase local do Louvain: cada no vai para o grupo vizinho que mais aumenta a modularidade."""
    grupo = {i: i for i in rede}
    grau = {i: sum(rede[i].values()) for i in rede}
    soma, mudou = dict(grau), True
    while mudou:
        mudou = False
        ordem = list(rede)
        sorteio.shuffle(ordem)
        for i in ordem:
            atual = grupo[i]
            soma[atual] -= grau[i]
            ligacao = defaultdict(float)
            for j, peso in rede[i].items():
                if j != i:
                    ligacao[grupo[j]] += peso
            ganho = {g: ligacao[g] - soma[g] * grau[i] / total for g in [atual, *sorted(ligacao)]}
            melhor = max(ganho, key=ganho.get)
            if ganho[melhor] <= ganho[atual] + 1e-12:
                melhor = atual
            grupo[i] = melhor
            soma[melhor] += grau[i]
            mudou |= melhor != atual
    return grupo


def louvain(rede, sorteio):
    membros, atual = {i: {i} for i in rede}, rede
    total = sum(sum(v.values()) for v in rede.values())
    while True:
        grupo = move_nos(atual, total, sorteio)
        if len(set(grupo.values())) == len(atual):
            return sorted(map(sorted, membros.values()))
        juntos, menor = defaultdict(set), defaultdict(lambda: defaultdict(float))
        for i in atual:
            juntos[grupo[i]] |= membros[i]
            for j, peso in atual[i].items():
                menor[grupo[i]][grupo[j]] += peso
        membros, atual = juntos, {i: dict(v) for i, v in menor.items()}


def modularidade(rede, grupos):
    grau = {i: sum(rede[i].values()) for i in rede}
    total = sum(grau.values())
    return sum(math.fsum(rede[i].get(j, 0) for i in g for j in g) / total - (math.fsum(grau[i] for i in g) / total) ** 2 for g in grupos)


def melhor_divisao(rede, sorteio, tentativas):
    if not rede:
        return []
    return max((louvain(rede, sorteio) for _ in range(tentativas)), key=lambda g: modularidade(rede, g))


def divide(refs):
    """Devolve (grupos firmes, fronteira, sem grupo) como listas de indices."""
    quem_cita = defaultdict(set)
    for i, rs in enumerate(refs):
        for r in rs:
            quem_cita[r].add(i)
    repetidas = sorted(r for r, quem in quem_cita.items() if len(quem) > 1)
    sorteio = random.Random(SEMENTE)
    grupos = melhor_divisao(pesos(refs, set(repetidas), quem_cita), sorteio, tentativas=20)

    juntos = Counter()
    for _ in range(AMOSTRAS):
        amostra = {r for r in repetidas if sorteio.random() < PARTE_DA_AMOSTRA}
        for g in melhor_divisao(pesos(refs, amostra, quem_cita), sorteio, tentativas=3):
            juntos.update(combinations(g, 2))

    firmes, fronteira = [], []
    for g in grupos:
        firmeza = {i: sum(juntos[min(i, j), max(i, j)] for j in g if j != i) / AMOSTRAS / max(len(g) - 1, 1) for i in g}
        firme = [i for i in g if firmeza[i] >= FIRMEZA_MINIMA]
        if len(firme) < MINIMO_NO_GRUPO:
            firme = []
        else:
            firmes.append(firme)
        fronteira += [i for i in g if i not in firme]
    agrupados = {i for g in grupos for i in g}
    return firmes, sorted(fronteira), [i for i in range(len(refs)) if i not in agrupados]


def autores_frequentes(nos):
    """Autores em pelo menos metade dos artigos. Junta 'C. Studer' e 'Christoph Studer'."""
    nomes = defaultdict(list)
    for n in nos:
        for chave, nome in {(norm(a.split()[-1]), norm(a)[:1]): a for a in n["autores"] if a.split()}.items():
            nomes[chave].append(nome)
    frequentes = sorted((v for v in nomes.values() if len(v) >= 2 and 2 * len(v) >= len(nos)), key=lambda v: (-len(v), max(v, key=len)))
    return [dict(nome=max(v, key=len), artigos=len(v)) for v in frequentes]


def referencias_tipicas(grupo, refs, titulos, quantas=3):
    """As mais citadas dentro do grupo e menos citadas fora dele."""
    dentro = Counter(r for i in grupo for r in refs[i])
    fora = Counter(r for i in range(len(refs)) if i not in grupo for r in refs[i])
    outros = max(len(refs) - len(grupo), 1)
    ordem = sorted(dentro, key=lambda r: (fora[r] / outros - dentro[r] / len(grupo), r))
    return [dict(titulo=titulos.get(r, r), artigos=dentro[r]) for r in ordem[:quantas]]


def da_nomes(grupos, nos, nomes):
    """O nome segue o artigo de referencia. Devolve [(nome, grupo)], na ordem dos nomes, para a cor nao mudar."""
    com_nome, restantes = [], list(grupos)
    for item in nomes:
        grupo = next((g for g in restantes if any(nos[i]["doi"] == item["artigo"] for i in g)), None)
        if grupo:
            com_nome.append((item["nome"], grupo))
            restantes.remove(grupo)
        else:
            print(f"WARNING: the line '{item['nome']}' has no group of its own; review nomes_linhas.json, in the project folder")
    for g in restantes:
        central = max(g, key=lambda i: (nos[i]["citado"], -i))
        com_nome.append((f"Line of {nos[central]['curto']}", g))
    return com_nome


def monta_linhas(refs, titulos, nos, nomes):
    firmes, fronteira, sem_grupo = divide(refs)
    grupos = [dict(nome=nome, artigos=g, autores=autores_frequentes([nos[i] for i in g]), referencias=referencias_tipicas(g, refs, titulos))
              for nome, g in da_nomes(firmes, nos, nomes)]
    return dict(grupos=grupos, fronteira=fronteira, sem_grupo=sem_grupo)
