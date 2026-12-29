"""Quantos trabalhos a OpenAlex tem por ano para cada termo aprovado: a tendencia da area, e nao so da pesquisa."""
import json, os
from datetime import date
import requests
from mapa import termos
from mapa.bases import CHAVE_OPENALEX, Limite, consulta
from mapa.config import GERADOS, TENDENCIAS
from mapa.fontes import OPENALEX
from mapa.saida import grava, grava_js, para_json

ANOS = 20


def le_tendencias():
    return json.loads(TENDENCIAS.read_text()) if TENDENCIAS.exists() else {}


def por_ano(termo):
    params = {"search": termo, "group_by": "publication_year"}
    if os.environ.get(CHAVE_OPENALEX):
        params["api_key"] = os.environ[CHAVE_OPENALEX]
    grupos, hoje = consulta(OPENALEX, params).json()["group_by"], date.today().year
    achados = {int(g["key"]): g["count"] for g in grupos if str(g["key"]).isdigit()}
    return {str(ano): achados.get(ano, 0) for ano in range(hoje - ANOS + 1, hoje + 1)}


def coleta():
    fila, salvas, falhas = [t["termo"] for t in termos.aprovados()], le_tendencias(), 0
    if not fila:
        raise SystemExit("Cadastre e aprove termos de pesquisa em Buscar artigos: cada termo vira uma linha de tendência.")
    for termo in fila:
        try:
            salvas[termo] = dict(quando=str(date.today()), anos=por_ano(termo))
            print(termo, sum(salvas[termo]["anos"].values()))
        except (requests.RequestException, RuntimeError, ValueError, KeyError) as e:
            print(f"AVISO: {termo}: {e}")
            falhas += 1
            if isinstance(e, Limite):
                falhas = sum(t not in salvas for t in fila) or 1
                break
    grava(TENDENCIAS, para_json({t: v for t, v in salvas.items() if t in fila}))
    grava_js(GERADOS / "tendencias.js", TENDENCIAS=le_tendencias())
    if falhas:
        raise SystemExit(f"{falhas} de {len(fila)} termos ficaram sem contagem; o resto foi salvo. Tente de novo mais tarde.")
