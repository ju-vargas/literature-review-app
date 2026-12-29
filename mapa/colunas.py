"""As perguntas da matriz. Cada coluna e uma pergunta, que a pessoa pode adicionar ou tirar pela pagina.

Coluna retirada fica guardada com as respostas, para voltar sem gastar de novo.
"""
import json, re, unicodedata
from pathlib import Path
from mapa.config import COLUNAS
from mapa.saida import grava, para_json

INICIAIS = json.loads((Path(__file__).parent / "perguntas.json").read_text())


def le_colunas():
    return json.loads(COLUNAS.read_text()) if COLUNAS.exists() else [p | dict(ativa=True) for p in INICIAIS]


def ativas():
    return [c for c in le_colunas() if c["ativa"]]


def novo_id(nome, usados):
    base = re.sub(r"[^a-z0-9]+", "_", unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower()).strip("_")[:40] or "coluna"
    n = 1
    while (candidato := base if n == 1 else f"{base}_{n}") in usados:
        n += 1
    return candidato


def adiciona(nome, texto):
    nome, texto = " ".join(nome.split()), " ".join(texto.split())
    if not nome or not texto:
        raise ValueError("Write the column name and the question.")
    colunas = le_colunas()
    if any(c["ativa"] and c["nome"].lower() == nome.lower() for c in colunas):
        raise ValueError("There is already a column with that name.")
    grava(COLUNAS, para_json([*colunas, dict(id=novo_id(nome, {c["id"] for c in colunas}), nome=nome, texto=texto, ativa=True)]))


def muda(id, ativa):
    colunas = le_colunas()
    if id not in {c["id"] for c in colunas}:
        raise ValueError("That column no longer exists. Reload the page.")
    grava(COLUNAS, para_json([c | dict(ativa=ativa) if c["id"] == id else c for c in colunas]))
