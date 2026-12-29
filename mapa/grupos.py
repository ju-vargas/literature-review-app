"""Separa em grupos, pelos resumos, os artigos achados que esperam decisao. Nao mexe nos assuntos da base."""
from mapa.busca import le_grupos, pendentes, publica_candidatos
from mapa.classificacao import chave_artigo
from mapa.config import GRUPOS
from mapa.saida import grava, para_json
from mapa.temas import agrupa

POR_CHAMADA = 60


def sem_grupo(divisao=None):
    """Primeiro os achados por mais termos: sao eles que definem os grupos na primeira chamada."""
    feitos = (divisao or le_grupos())["artigos"]
    return sorted((a for a in pendentes() if chave_artigo(a) not in feitos), key=lambda a: -len(a["termos"]))


def chamadas(quantos):
    return -(-quantos // POR_CHAMADA)


def separa(refazer=False):
    divisao = dict(temas=[], artigos={}) if refazer else le_grupos()
    fila = sem_grupo(divisao)
    if not fila:
        raise SystemExit("No article is waiting for a group. Nothing was sent to Claude.")
    for i in range(0, len(fila), POR_CHAMADA):
        divisao = agrupa(fila[i:i + POR_CHAMADA], divisao)
        grava(GRUPOS, para_json(divisao))  # cada chamada ja paga fica salva
        publica_candidatos()
    print(len(fila), "articles sorted into", len(divisao["temas"]), "groups")
