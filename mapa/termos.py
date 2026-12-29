"""Termos de pesquisa. So os aprovados vao as bases; os recusados ficam guardados para nao serem sugeridos de novo."""
import json
from mapa import consulta
from mapa.bases import BASES
from mapa.config import TERMOS
from mapa.saida import grava, para_json

SUGERIDO, APROVADO, RECUSADO = "sugerido", "aprovado", "recusado"
DIGITADO, CLAUDE = "digitado", "claude"
MAIOR_TERMO = 200


def le_termos():
    return json.loads(TERMOS.read_text()) if TERMOS.exists() else []


def grava_termos(termos):
    grava(TERMOS, para_json(termos))


def arruma(texto):
    return " ".join(texto.translate(str.maketrans("“”", '""')).split())


def confere(termo):
    if len(termo) > MAIOR_TERMO:
        raise ValueError(f"tem mais de {MAIOR_TERMO} caracteres")
    consulta.le(termo)


def novo(termo, estado, origem, motivo="", duvida=""):
    return dict(termo=termo, estado=estado, origem=origem, motivo=motivo, duvida=duvida, faltam=list(BASES), buscado="", achados=0)


def cadastra(texto):
    """Um termo por linha, ja aprovado. Se uma linha tiver erro, nada e gravado."""
    linhas = [t for t in map(arruma, texto.splitlines()) if t]
    if not linhas:
        raise ValueError("Escreva pelo menos um termo.")
    termos = {t["termo"].lower(): t for t in le_termos()}
    for termo in linhas:
        try:
            confere(termo)
        except ValueError as e:
            raise ValueError(f"Nada foi cadastrado. Em \"{termo[:80]}\": {e}.")
        termos.setdefault(termo.lower(), novo(termo, APROVADO, DIGITADO))["estado"] = APROVADO
    grava_termos(list(termos.values()))


def sugere(sugestoes, duvida):
    """Guarda as sugestoes que servem e ainda nao existem. Devolve quantas."""
    termos = {t["termo"].lower(): t for t in le_termos()}
    antes = len(termos)
    for s in sugestoes:
        termo = arruma(s["termo"])
        try:
            confere(termo)
        except ValueError as e:
            print(f"AVISO: sugestao descartada, {e}: {termo[:80]}")
            continue
        termos.setdefault(termo.lower(), novo(termo, SUGERIDO, CLAUDE, s["motivo"], duvida))
    grava_termos(list(termos.values()))
    return len(termos) - antes


def decide(escolhidos, estado):
    termos = le_termos()
    if not escolhidos or not set(escolhidos) <= {t["termo"] for t in termos}:
        raise ValueError("Termo desconhecido. Recarregue a página.")
    grava_termos([t | dict(estado=estado) if t["termo"] in escolhidos else t for t in termos])


def aprovados():
    return [t for t in le_termos() if t["estado"] == APROVADO]


def por_buscar():
    return [t for t in aprovados() if t["faltam"]]


def atualiza(termo, **campos):
    grava_termos([t | campos if t["termo"] == termo else t for t in le_termos()])
