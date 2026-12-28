"""Da duvida aos artigos novos: o Claude cria os termos e o programa busca cada um nas bases."""
import json
from datetime import datetime
from mapa.bases import busca_artigos
from mapa.busca import SUGERIDO, le_buscas, na_pesquisa, registra
from mapa.classificacao import chama_skill, le_nos
from mapa.config import GRAFO, MODELO_PERGUNTAR, PAGINA, PESQUISAS
from mapa.marcas import em_uso
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto

ESPERA = 300
MAIS_TERMOS = 6
MAIOR_TERMO = 200
ESQUEMA = objeto(termos={"type": "array", "items": objeto(termo={"type": "string"}, motivo={"type": "string"})})


def le_pesquisas():
    return json.loads(PESQUISAS.read_text()) if PESQUISAS.exists() else []


def guarda(pesquisa):
    pesquisas = [pesquisa, *(p for p in le_pesquisas() if p["quando"] != pesquisa["quando"])]
    grava(PESQUISAS, para_json(pesquisas))
    grava_js(PAGINA / "pesquisas.js", PESQUISAS=pesquisas)


def pedido(duvida, nos, usados):
    titulos, termos = "\n".join(n["titulo"] for n in nos), "\n".join(usados)
    return f"<duvida>\n{duvida}\n</duvida>\n<artigos>\n{titulos}\n</artigos>\n<termos_usados>\n{termos}\n</termos_usados>"


def confere(termos):
    unicos = {}
    for t in termos:
        termo = " ".join(t["termo"].split())[:MAIOR_TERMO]
        if termo:
            unicos.setdefault(termo.lower(), dict(termo=termo, motivo=t["motivo"]))
    if not unicos:
        raise RuntimeError("O Claude nao sugeriu nenhum termo. Tente escrever a duvida com mais detalhes.")
    return list(unicos.values())[:MAIS_TERMOS]


def busca_termos(termos):
    """Devolve (termos com a contagem, artigos novos, avisos). Primeiro os artigos que mais termos acharam."""
    tem, artigos, feitos, avisos = na_pesquisa(), {}, [], []
    for t in termos:
        print("Buscando:", t["termo"])
        try:
            achados, faltas = busca_artigos(t["termo"])
        except RuntimeError as e:
            achados, faltas = [], [str(e)]
        avisos += [f"{t['termo']}: {f}" for f in faltas]
        registra(t["termo"], achados, SUGERIDO)
        feitos.append(t | dict(achados=len(achados), na_pesquisa=sum(a["doi"] in tem for a in achados)))
        for a in achados:
            if a["doi"] and a["doi"] not in tem:
                artigos.setdefault(a["doi"], a | dict(termos=[]))["termos"].append(t["termo"])
    return feitos, sorted(artigos.values(), key=lambda a: -len(a["termos"])), avisos


def pesquisa(duvida):
    duvida = duvida.strip()
    if not duvida:
        raise SystemExit("Escreva a duvida. Nada foi enviado ao Claude.")
    nos = em_uso(le_nos()) if GRAFO.exists() else []
    print(f"Claude ({MODELO_PERGUNTAR}): criando termos de pesquisa")
    r = chama_skill("sugerir-termos", pedido(duvida, nos, [t["termo"] for t in le_buscas()["termos"]]), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    nova = dict(duvida=duvida, quando=f"{datetime.now():%Y-%m-%d %H:%M:%S}", modelo=MODELO_PERGUNTAR, termos=confere(r["termos"]), artigos=[], avisos=["A busca nas bases nao terminou."])
    guarda(nova)  # se a busca parar no meio, os termos ja pagos ficam
    termos, artigos, avisos = busca_termos(nova["termos"])
    nova |= dict(termos=termos, artigos=artigos, avisos=avisos)
    guarda(nova)
    print(len(artigos), "artigos fora da sua pesquisa")
    return nova
