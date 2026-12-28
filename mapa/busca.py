"""Guarda os termos pesquisados, os artigos novos de cada dia e os que a pessoa incluir, mesmo sem PDF."""
import json
from datetime import date, timedelta
from mapa.bases import busca_artigos
from mapa.classificacao import le_nos
from mapa.config import BUSCAS, GRAFO, INCLUIDOS
from mapa.saida import grava, para_json

JANELA_DAS_NOVIDADES = timedelta(days=365)
DIGITADO, SUGERIDO = "digitado", "claude"


def le_incluidos():
    return json.loads(INCLUIDOS.read_text()) if INCLUIDOS.exists() else []


def na_pesquisa():
    nos = le_nos() if GRAFO.exists() else []
    return {n["doi"] for n in nos} | {i["doi"] for i in le_incluidos()}


def le_buscas():
    """Termos pesquisados, DOIs que ja apareceram e os que apareceram pela primeira vez no ultimo dia de busca."""
    buscas = json.loads(BUSCAS.read_text()) if BUSCAS.exists() else dict(dia="", termos=[], vistos=[], novos=[])
    return buscas | dict(hoje=buscas["dia"] == str(date.today()))


def grava_buscas(buscas):
    grava(BUSCAS, para_json({k: v for k, v in buscas.items() if k != "hoje"}))


def registra(termo, achados, origem=DIGITADO):
    buscas, tem = le_buscas(), na_pesquisa()
    novos = {a["doi"]: a for a in buscas["novos"]} if buscas["hoje"] else {}
    vistos = dict.fromkeys(buscas["vistos"])
    for a in achados:
        doi = a["doi"]
        if doi in novos:
            novos[doi]["termos"] = list(dict.fromkeys([*novos[doi]["termos"], termo]))
        elif doi and doi not in tem and doi not in vistos:
            novos[doi] = a | dict(termos=[termo])
            vistos[doi] = None
    termos = buscas["termos"]
    if achados and termo.lower() not in {t["termo"].lower() for t in termos}:
        termos = [*termos, dict(termo=termo, origem=origem)]
    grava_buscas(dict(dia=str(date.today()), termos=termos, vistos=list(vistos), novos=list(novos.values())))


def esquece(termo):
    buscas = le_buscas()
    grava_buscas(buscas | dict(termos=[t for t in buscas["termos"] if t["termo"] != termo]))


def busca_novidades():
    termos, desde, falhas = le_buscas()["termos"], date.today() - JANELA_DAS_NOVIDADES, 0
    for i, t in enumerate(termos, 1):
        print(f"{i} de {len(termos)}: {t['termo']}")
        try:
            achados, avisos = busca_artigos(t["termo"], desde)
        except RuntimeError as e:
            print("ERRO", e)
            falhas += 1
            continue
        registra(t["termo"], achados)
        if avisos:
            print("AVISO:", "; ".join(avisos))
    if falhas:
        raise SystemExit(f"{falhas} de {len(termos)} buscas falharam; o resto foi salvo.")


def inclui(artigo):
    incluidos = le_incluidos()
    if artigo["doi"] not in {i["doi"] for i in incluidos}:
        grava(INCLUIDOS, para_json([*incluidos, {k: artigo[k] for k in ("doi", "titulo", "ano")}]))


def retira(doi):
    grava(INCLUIDOS, para_json([i for i in le_incluidos() if i["doi"] != doi]))
