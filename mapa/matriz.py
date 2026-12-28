"""Classifica os resumos que faltam e gera pagina/matriz.js. O que ja foi classificado nao gasta de novo."""
import json
from collections import Counter
from mapa.classificacao import chave_artigo, classifica_varios, le_nos, texto_do_resumo, tokens, versao_skill
from mapa.config import CLASSIFICACOES, IDS_PERGUNTAS, MODELO, PAGINA, PERGUNTAS
from mapa.saida import grava_js


def classifica_resumos(nos, refazer):
    com_resumo = [n for n in nos if n["resumo"]]
    print("sem resumo:", [n["curto"] for n in nos if not n["resumo"]])
    pedidos = [(chave_artigo(n), "resumo", texto_do_resumo(n), MODELO) for n in com_resumo]
    feitos = {}
    for n, r in zip(com_resumo, classifica_varios(pedidos, em_paralelo=2, refazer=refazer)):
        if isinstance(r, Exception):
            print("ERRO", n["curto"], r)
            continue
        if r["problemas"]:
            print("CONFERIR", n["curto"], r["problemas"])
        feitos[r["chave"]] = r
    return feitos


def textos_completos(chaves):
    salvos = (json.loads(a.read_text()) for a in CLASSIFICACOES.glob(f"*__completo__{MODELO}.json"))
    return {r["chave"]: r for r in salvos if r["chave"] in chaves}


def gera_matriz(refazer=False):
    nos = le_nos()
    resumos = classifica_resumos(nos, refazer)
    matriz = resumos | textos_completos({chave_artigo(n) for n in nos})  # texto completo vale mais que resumo
    antigas = sum(r["skill"] != versao_skill() for r in matriz.values())
    if antigas:
        print(f"AVISO: {antigas} classificacoes vieram de outra versao da skill; use --refazer para repetir as de resumo")
    limpa = {c: {k: r[k] for k in ("tipo", "modelo", "respostas", "problemas")} for c, r in matriz.items()}
    grava_js(PAGINA / "matriz.js", MATRIZ=limpa, PERGUNTAS=PERGUNTAS)
    print(len(limpa), "classificados;", sum(map(tokens, resumos.values())), "tokens nos resumos (inclui os ja feitos)")
    for p in IDS_PERGUNTAS:
        print(f"{p:20}", dict(Counter(r["respostas"][p]["resposta"] for r in limpa.values())))
