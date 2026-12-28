"""Classifica os resumos que faltam e gera pagina/matriz.js. O que ja foi classificado nao gasta de novo."""
import json
from collections import Counter
from mapa.classificacao import arquivo, chave_artigo, classifica_varios, le_nos, texto_do_resumo, tokens, versao_skill
from mapa.config import CLASSIFICACOES, IDS_PERGUNTAS, MODELO, PAGINA, PERGUNTAS
from mapa.saida import grava_js


def classifica_resumos(nos, refazer):
    """Devolve quantos artigos falharam."""
    com_resumo = [n for n in nos if n["resumo"]]
    print("sem resumo:", [n["curto"] for n in nos if not n["resumo"]])
    pedidos = [(chave_artigo(n), "resumo", texto_do_resumo(n), MODELO) for n in com_resumo]
    falhas = total = 0
    for n, r in zip(com_resumo, classifica_varios(pedidos, em_paralelo=2, refazer=refazer)):
        if isinstance(r, Exception):
            print("ERRO", n["curto"], r)
            falhas += 1
            continue
        if r["problemas"]:
            print("CONFERIR", n["curto"], r["problemas"])
        total += tokens(r)
    print(total, "tokens nos resumos (inclui os ja feitos)")
    return falhas


def resumos_salvos(nos):
    arquivos = {chave_artigo(n): arquivo(chave_artigo(n), "resumo", MODELO) for n in nos if n["resumo"]}
    return {chave: json.loads(a.read_text()) for chave, a in arquivos.items() if a.exists()}


def textos_completos(chaves):
    salvos = (json.loads(a.read_text()) for a in CLASSIFICACOES.glob(f"*__completo__{MODELO}.json"))
    return {r["chave"]: r for r in salvos if r["chave"] in chaves}


def grava_matriz():
    """Monta a matriz so com o que ja foi classificado; nunca chama o Claude."""
    nos = le_nos()
    matriz = resumos_salvos(nos) | textos_completos({chave_artigo(n) for n in nos})  # texto completo vale mais que resumo
    antigas = sum(r["skill"] != versao_skill() for r in matriz.values())
    if antigas:
        print(f"AVISO: {antigas} classificacoes vieram de outra versao da skill; use classificar --refazer para repetir as de resumo")
    limpa = {c: {k: r[k] for k in ("tipo", "modelo", "respostas", "problemas")} for c, r in matriz.items()}
    grava_js(PAGINA / "matriz.js", MATRIZ=limpa, PERGUNTAS=PERGUNTAS)
    print(len(limpa), "classificados de", len(nos))
    for p in IDS_PERGUNTAS:
        print(f"{p:20}", dict(Counter(r["respostas"][p]["resposta"] for r in limpa.values())))


def gera_matriz(refazer=False):
    falhas = classifica_resumos(le_nos(), refazer)
    grava_matriz()
    if falhas:
        raise SystemExit(f"{falhas} artigos falharam; os outros foram salvos. Rode de novo para completar.")
