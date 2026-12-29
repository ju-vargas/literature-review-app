"""Responde a uma pergunta livre com os titulos e resumos da pesquisa. Cada parte da resposta aponta os artigos usados."""
import json
from datetime import datetime
from mapa.classificacao import chama_skill, chave_artigo, le_nos, texto_do_resumo
from mapa.config import MODELO_PERGUNTAR, GERADOS, RESPOSTAS
from mapa.marcas import em_uso
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto

ESPERA = 300
ESQUEMA = objeto(partes={"type": "array", "items": objeto(texto={"type": "string"}, artigos={"type": "array", "items": {"type": "integer"}})},
                 leituras={"type": "array", "items": objeto(artigo={"type": "integer"}, motivo={"type": "string"})}, limites={"type": "string"})


def pedido(pergunta, nos):
    artigos = "\n\n".join(f"[{i}] ({n['ano']}) {texto_do_resumo(n).strip()}" for i, n in enumerate(nos, 1))
    return f"<pergunta>\n{pergunta}\n</pergunta>\n<artigos>\n{artigos}\n</artigos>"


def confere(resposta, quantos):
    citados = [a for p in resposta["partes"] for a in p["artigos"]] + [l["artigo"] for l in resposta["leituras"]]
    if any(not 1 <= a <= quantos for a in citados):
        raise RuntimeError("The answer cited an article that is not in the project. Nothing was saved; ask again.")
    if any(not p["artigos"] for p in resposta["partes"]):
        raise RuntimeError("Part of the answer came without an article. Nothing was saved; ask again.")


def le_respostas():
    return json.loads(RESPOSTAS.read_text()) if RESPOSTAS.exists() else []


def responde(pergunta):
    pergunta = pergunta.strip()
    if not pergunta:
        raise SystemExit("Write a question. Nothing was sent to Claude.")
    nos = em_uso(le_nos())
    if not nos:
        raise SystemExit("No articles in use. Nothing was sent to Claude.")
    print(f"Claude ({MODELO_PERGUNTAR}): answering from {len(nos)} articles")
    r = chama_skill("perguntar-acervo", pedido(pergunta, nos), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    confere(r, len(nos))
    partes = [dict(texto=p["texto"], artigos=[chave_artigo(nos[a - 1]) for a in dict.fromkeys(p["artigos"])]) for p in r["partes"]]
    nova = dict(pergunta=pergunta, quando=f"{datetime.now():%Y-%m-%d %H:%M}", modelo=MODELO_PERGUNTAR, lidos=len(nos), partes=partes,
                leituras=[dict(artigo=chave_artigo(nos[l["artigo"] - 1]), motivo=l["motivo"]) for l in r["leituras"]], limites=r["limites"])
    respostas = [nova, *le_respostas()]
    grava(RESPOSTAS, para_json(respostas))
    grava_js(GERADOS / "respostas.js", RESPOSTAS=respostas)
    return nova
