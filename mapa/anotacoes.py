"""Trechos grifados nos PDFs e respostas do Claude salvas, em grupos criados pela pessoa.

Assunto, cor e simbolo do artigo nao ficam aqui: a pagina os le do proprio artigo, e eles acompanham as mudancas.
"""
import json, math, secrets
from datetime import datetime
from mapa.config import ANOTACOES, GERADOS
from mapa.saida import grava, grava_js, para_json

CITACAO, NOTA = "citation", "claude_note"
CORES = ("amarelo", "laranja", "rosa", "lilas", "azul")
SEM_GRUPO = ""
CONTINUA = "continua"
TEXTO, PERGUNTA, TITULO, ROTULO, ENTORNO = 10_000, 2000, 80, 60, 200  # em caracteres
PAGINAS, RETANGULOS = 5, 400


def le_anotacoes():
    return dict(itens=[], grupos=[], ligacoes=[]) | (json.loads(ANOTACOES.read_text()) if ANOTACOES.exists() else {})


def citacao_da_resposta(nota, itens):
    """O grifo sobre o qual a pergunta foi feita, salvo antes ou depois dela. O texto antes desempata trechos repetidos na pagina."""
    def mesma(item):
        a, b = item["ancora"], nota["ancora"]
        return a["arquivo"] == b["arquivo"] and (a["retangulos"] == b["retangulos"] or (item["texto"], a["antes"]) == (nota["citado"], b["antes"]))
    if nota["tipo"] != NOTA or not nota["ancora"]:
        return None
    return next((i for i in itens if i["tipo"] == CITACAO and (i["artigo"], i["pagina"]) == (nota["artigo"], nota["pagina"]) and mesma(i)), None)


def publica(anotacoes):
    """A resposta acompanha o grupo da citacao dela. A ordem segue a posicao na lista e recomeca em cada grupo."""
    contagem = {}
    for item in anotacoes["itens"]:
        citacao = citacao_da_resposta(item, anotacoes["itens"])
        item["resposta_de"] = citacao and citacao["id"]
        if citacao:
            item["grupo"] = citacao["grupo"]
    for item in anotacoes["itens"]:
        item["ordem"] = contagem[item["grupo"]] = contagem.get(item["grupo"], -1) + 1
    for i, grupo in enumerate(anotacoes["grupos"]):
        grupo["ordem"] = i
    grava(ANOTACOES, para_json(anotacoes))
    grava_js(GERADOS / "anotacoes.js", ANOTACOES=anotacoes)


def atualiza():
    if ANOTACOES.exists():
        publica(le_anotacoes())


def texto_limpo(texto, limite, nome, obrigatorio=True):
    if not isinstance(texto, str) or (obrigatorio and not texto.strip()):
        raise ValueError(f"Missing: {nome}.")
    if len(texto) > limite:
        raise ValueError(f"Over the limit of {limite} characters: {nome}.")
    return texto.strip()


def numero(valor):
    return isinstance(valor, (int, float)) and not isinstance(valor, bool) and math.isfinite(valor)


def le_trecho(trecho):
    """Um pedaco de uma pagina. Os retangulos estao em coordenadas do PDF, que nao mudam com o zoom."""
    if not isinstance(trecho, dict):
        raise ValueError("Invalid excerpt.")
    pagina, retangulos = trecho.get("pagina"), trecho.get("retangulos")
    if type(pagina) is not int or pagina < 1:
        raise ValueError("Invalid page.")
    if not isinstance(retangulos, list) or not 1 <= len(retangulos) <= RETANGULOS or not all(isinstance(r, list) and len(r) == 4 and all(map(numero, r)) for r in retangulos):
        raise ValueError("Invalid position in the PDF.")
    entorno = {lado: texto_limpo(trecho.get(lado, ""), ENTORNO, "the surrounding text", False) for lado in ("antes", "depois")}
    ancora = dict(retangulos=retangulos, **entorno, arquivo=texto_limpo(trecho.get("arquivo"), ENTORNO, "the PDF identifier"))
    return dict(texto=texto_limpo(trecho.get("texto"), TEXTO, "the excerpt text"), pagina=pagina, ancora=ancora)


def acha(lista, id, nome):
    achado = next((x for x in lista if x["id"] == id), None)
    if not achado:
        raise ValueError(f"{nome} no longer exists. Reload the page.")
    return achado


def confere_grupo(anotacoes, grupo):
    if grupo != SEM_GRUPO:
        acha(anotacoes["grupos"], grupo, "The group")
    return grupo


def novo(**campos):
    return dict(id=secrets.token_hex(6), quando=f"{datetime.now():%Y-%m-%d %H:%M}", **campos)


def grifa(anotacoes, artigo, cor, grupo, trechos):
    """Um item por pagina. Os pedacos da mesma selecao ficam ligados."""
    if cor not in CORES:
        raise ValueError("Unknown color.")
    if not isinstance(trechos, list) or not 1 <= len(trechos) <= PAGINAS:
        raise ValueError(f"Select an excerpt of up to {PAGINAS} pages.")
    confere_grupo(anotacoes, grupo)
    itens = [novo(tipo=CITACAO, artigo=artigo, grupo=grupo, cor=cor, **le_trecho(t)) for t in trechos]
    anotacoes["itens"] += itens
    anotacoes["ligacoes"] += [dict(origem=a["id"], destino=b["id"], rotulo=CONTINUA) for a, b in zip(itens, itens[1:])]


def anota(anotacoes, artigo, grupo, texto, pergunta, trecho=None):
    """Guarda uma resposta do Claude. Com trecho, ela tambem leva de volta ao PDF."""
    consultado = le_trecho(trecho) if trecho else None
    anotacoes["itens"].append(novo(tipo=NOTA, artigo=artigo, grupo=confere_grupo(anotacoes, grupo), texto=texto_limpo(texto, TEXTO, "the answer"),
                                   pergunta=texto_limpo(pergunta, PERGUNTA, "the question"), citado=consultado and consultado["texto"],
                                   pagina=consultado and consultado["pagina"], ancora=consultado and consultado["ancora"]))


def pinta(anotacoes, id, cor):
    item = acha(anotacoes["itens"], id, "The excerpt")
    if cor not in CORES or item["tipo"] != CITACAO:
        raise ValueError("Unknown color.")
    item["cor"] = cor


def comenta(anotacoes, id, texto):
    """A anotacao da propria pessoa no cartao. Vazia, sai do cartao."""
    acha(anotacoes["itens"], id, "The excerpt")["anotacao"] = texto_limpo(texto, TEXTO, "the note", False)


def poe_antes(lista, elemento, antes, nome):
    """Sem antes, vai para o fim."""
    if elemento["id"] == antes:
        return
    posicao = lista.index(acha(lista, antes, nome)) if antes else None
    era = lista.index(elemento)
    lista.pop(era)
    lista.insert(len(lista) if posicao is None else posicao - (era < posicao), elemento)


def move(anotacoes, id, grupo, antes=""):
    item = acha(anotacoes["itens"], id, "The excerpt")
    confere_grupo(anotacoes, grupo)
    if antes and acha(anotacoes["itens"], antes, "The excerpt")["grupo"] != grupo:
        raise ValueError("The excerpt moved to another group. Reload the page.")
    poe_antes(anotacoes["itens"], item, antes, "The excerpt")
    item["grupo"] = grupo


def exclui(anotacoes, id):
    anotacoes["itens"].remove(acha(anotacoes["itens"], id, "The excerpt"))
    anotacoes["ligacoes"] = [l for l in anotacoes["ligacoes"] if id not in (l["origem"], l["destino"])]


def cria_grupo(anotacoes, titulo):
    anotacoes["grupos"].append(dict(id=secrets.token_hex(6), titulo=texto_limpo(titulo, TITULO, "the group title")))


def renomeia_grupo(anotacoes, id, titulo):
    acha(anotacoes["grupos"], id, "The group")["titulo"] = texto_limpo(titulo, TITULO, "the group title")


def move_grupo(anotacoes, id, antes=""):
    poe_antes(anotacoes["grupos"], acha(anotacoes["grupos"], id, "The group"), antes, "The group")


def exclui_grupo(anotacoes, id):
    """Os itens vao para o fim de Sem grupo, na mesma ordem."""
    anotacoes["grupos"].remove(acha(anotacoes["grupos"], id, "The group"))
    ficam, saem = ([i for i in anotacoes["itens"] if (i["grupo"] == id) == sai] for sai in (False, True))
    anotacoes["itens"] = ficam + [i | dict(grupo=SEM_GRUPO) for i in saem]


def liga(anotacoes, origem, destino, rotulo=""):
    for id in (origem, destino):
        acha(anotacoes["itens"], id, "The excerpt")
    if origem == destino:
        raise ValueError("Choose another excerpt to link to.")
    if any({l["origem"], l["destino"]} == {origem, destino} for l in anotacoes["ligacoes"]):
        raise ValueError("These excerpts are already linked.")
    anotacoes["ligacoes"].append(dict(origem=origem, destino=destino, rotulo=texto_limpo(rotulo, ROTULO, "the label", False)))


def desliga(anotacoes, origem, destino):
    anotacoes["ligacoes"] = [l for l in anotacoes["ligacoes"] if {l["origem"], l["destino"]} != {origem, destino}]


ACOES = {
    "grifar": (grifa, ("artigo", "cor", "grupo", "trechos")),
    "anotar": (anota, ("artigo", "grupo", "texto", "pergunta", "trecho")),
    "pintar": (pinta, ("id", "cor")),
    "comentar": (comenta, ("id", "texto")),
    "mover": (move, ("id", "grupo", "antes")),
    "excluir": (exclui, ("id",)),
    "criar_grupo": (cria_grupo, ("titulo",)),
    "renomear_grupo": (renomeia_grupo, ("id", "titulo")),
    "mover_grupo": (move_grupo, ("id", "antes")),
    "excluir_grupo": (exclui_grupo, ("id",)),
    "ligar": (liga, ("origem", "destino", "rotulo")),
    "desligar": (desliga, ("origem", "destino")),
}
COMPOSTOS = ("trechos", "trecho")


def muda(acao, pedido):
    """Faz uma mudanca e devolve tudo. Se algo estiver errado, nada e gravado."""
    if acao not in ACOES:
        raise ValueError("Unknown action.")
    funcao, campos = ACOES[acao]
    if any(not isinstance(pedido.get(c, ""), str) for c in campos if c not in COMPOSTOS):
        raise ValueError("Invalid request.")
    anotacoes = le_anotacoes()
    funcao(anotacoes, **{c: pedido.get(c, None if c in COMPOSTOS else "") for c in campos})
    publica(anotacoes)
    return anotacoes
