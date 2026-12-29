"""Divide o acervo em temas pelo titulo e resumo, sem olhar as pastas dos PDFs.

A divisao fica em dados/temas.json. Artigo novo entra em um tema existente, e os antigos nao mudam de lugar;
so refazer cria outra divisao.
"""
import json
from collections import Counter
from mapa.classificacao import chama_skill, chave_artigo, le_nos, texto_do_resumo
from mapa.config import MODELO_TEMAS, GERADOS, TEMAS
from mapa.marcas import em_uso
from mapa.saida import grava, grava_js, para_json

NENHUM = "nenhum"
ESPERA = 600


def objeto(**propriedades):
    return {"type": "object", "additionalProperties": False, "required": list(propriedades), "properties": propriedades}


def esquema(temas):
    """Sem temas, a resposta tambem traz a lista deles."""
    tema = {"enum": [t["nome"] for t in temas] + [NENHUM]} if temas else {"type": "string"}
    artigos = {"type": "array", "items": objeto(numero={"type": "integer"}, tema=tema)}
    if temas:
        return objeto(artigos=artigos)
    return objeto(temas={"type": "array", "items": objeto(nome={"type": "string"}, descricao={"type": "string"})}, artigos=artigos)


def pedido(nos, temas):
    artigos = "\n\n".join(f"[{i}] {texto_do_resumo(n).strip()}" for i, n in enumerate(nos, 1))
    existentes = f"<temas>\n{para_json(temas)}\n</temas>\n" if temas else ""
    return f"pedido: {'encaixar' if temas else 'criar'}\n{existentes}<artigos>\n{artigos}\n</artigos>"


def confere(resposta, temas, quantos):
    nomes = [t["nome"] for t in temas]
    if not nomes or len(set(nomes)) < len(nomes) or NENHUM in nomes:
        raise RuntimeError(f"Invalid list of topics: {nomes}. Nothing was saved; run it again.")
    if sorted(a["numero"] for a in resposta["artigos"]) != list(range(1, quantos + 1)):
        raise RuntimeError("The topics repeated or missed articles. Nothing was saved; run it again.")
    estranhos = {a["tema"] for a in resposta["artigos"]} - {*nomes, NENHUM}
    if estranhos:
        raise RuntimeError(f"Topics not in the list: {sorted(estranhos)}. Nothing was saved; run it again.")


def agrupa(nos, divisao):
    """Devolve a divisao com os artigos que faltam. O tema e guardado pela posicao, para o nome poder ser editado."""
    novos = [n for n in nos if chave_artigo(n) not in divisao["artigos"]]
    if not novos:
        return divisao
    print(f"Claude ({MODELO_TEMAS}): sorting {len(novos)} articles into topics")
    resposta = chama_skill("agrupar-artigos", pedido(novos, divisao["temas"]), MODELO_TEMAS, esquema(divisao["temas"]), ESPERA)["structured_output"]
    temas = divisao["temas"] or resposta["temas"]
    confere(resposta, temas, len(novos))
    posicao = {t["nome"]: i for i, t in enumerate(temas)} | {NENHUM: None}
    return dict(temas=temas, artigos=divisao["artigos"] | {chave_artigo(novos[a["numero"] - 1]): posicao[a["tema"]] for a in resposta["artigos"]})


def le_divisao():
    return json.loads(TEMAS.read_text()) if TEMAS.exists() else dict(temas=[], artigos={})


def grava_temas(nos, divisao):
    """Passa a divisao salva para a pagina; nunca chama o Claude."""
    grava_js(GERADOS / "temas.js", DIVISAO=divisao)
    total = Counter(divisao["artigos"].get(chave_artigo(n)) for n in nos)
    for i, t in enumerate(divisao["temas"]):
        print(f"topic: {t['nome']} ({total[i]})")
    if total[None]:
        print(f"WARNING: {total[None]} articles still without a topic; use agrupar for the new ones or agrupar --refazer to create a new set")


def gera_temas(refazer=False):
    nos = le_nos()
    usados = em_uso(nos)
    if not usados:
        raise SystemExit("No articles in use. Nothing was sent to Claude.")
    divisao = agrupa(usados, dict(temas=[], artigos={}) if refazer else le_divisao())
    grava(TEMAS, para_json(divisao))
    grava_temas(nos, divisao)
