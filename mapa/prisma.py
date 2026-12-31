"""Numeros do diagrama PRISMA 2020, contados a partir das buscas e das decisoes. Nada e digitado a mao."""
import json
from collections import Counter
from mapa import busca, leitura, marcas
from mapa.classificacao import chave_artigo
from mapa.config import BUSCAS

SEM_MOTIVO = "No reason given"


def le_buscas():
    return json.loads(BUSCAS.read_text()) if BUSCAS.exists() else []


def por_motivo(motivos):
    return [dict(motivo=m, quantos=n) for m, n in Counter(m or SEM_MOTIVO for m in motivos).most_common()]


def avalia(nos, leituras, marcado):
    """Do texto procurado ao estudo incluido, para um conjunto de artigos do mapa."""
    com_texto = [n for n in nos if leituras.get(chave_artigo(n), {}).get("origem") in (leitura.MD, leitura.PDF) or n["pdf"]]
    fora = [chave_artigo(n) for n in com_texto if chave_artigo(n) in marcado[marcas.FORA]]
    return dict(procurados=len(nos), sem_texto=len(nos) - len(com_texto), avaliados=len(com_texto),
                excluidos=por_motivo(marcado["motivos"].get(c) for c in fora), incluidos=len(com_texto) - len(fora),
                por_ler=sum(chave_artigo(n) not in marcado[marcas.LIDO] and chave_artigo(n) not in fora for n in com_texto))


def conta(nos):
    buscas, candidatos, leituras, marcado = le_buscas(), busca.le_candidatos(), leitura.le_leituras(), marcas.le_marcas()
    motivos = {r["doi"]: r["motivo"] for r in busca.le_recusados()}
    pendentes, escondidos = {a["doi"] for a in busca.pendentes()}, busca.versoes_repetidas()
    visiveis = [a for a in candidatos if a["doi"] not in escondidos]
    aceitos = [a for a in visiveis if a["doi"] not in motivos and a["doi"] not in pendentes]
    dono = {c: n["id"] for n in nos for c in busca.chaves(n)}
    achou = [next((dono[c] for c in busca.chaves(a) if c in dono), None) for a in aceitos]
    da_busca = {i for i in achou if i is not None}
    sem_aceite = {c for a in visiveis if a["doi"] in pendentes or a["doi"] in motivos for c in busca.chaves(a)}
    de_saida = {n["id"] for n in busca.de_saida(nos) if not sem_aceite.isdisjoint(busca.chaves(n))}  # ja contam como pendentes ou recusados
    fora_do_mapa = achou.count(None)
    unidos = len(achou) - fora_do_mapa - len(da_busca)  # dois candidatos que viraram um artigo so
    bases, soma = Counter(), lambda campo: sum(b[campo] for b in buscas)
    for b in buscas:
        bases.update(b["bases"])
    da_base = avalia([n for n in nos if n["id"] in da_busca], leituras, marcado)
    da_base["procurados"] += fora_do_mapa
    da_base["sem_texto"] += fora_do_mapa
    outras = avalia([n for n in nos if n["id"] not in da_busca | de_saida], leituras, marcado)
    return dict(bases=bases, registros=sum(bases.values()), duplicados=soma("duplicados") + len(escondidos) + unidos, limitadas=sum("criterio" in b for b in buscas), sem_doi=soma("sem_doi"), ja_na_base=soma("ja_na_base"),
                triados=len(visiveis) - unidos, pendentes=len(pendentes), recusados=por_motivo(motivos[a["doi"]] for a in visiveis if a["doi"] in motivos),
                da_busca=da_base, outras=outras, fora_do_mapa=fora_do_mapa, incluidos=da_base["incluidos"] + outras["incluidos"],
                primeira=min((b["quando"] for b in buscas), default=None), ultima=max((b["quando"] for b in buscas), default=None))
