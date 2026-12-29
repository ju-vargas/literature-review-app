"""As perguntas da matriz. Cada coluna e uma pergunta, que a pessoa pode adicionar ou tirar pela pagina.

A sugerida pelo Claude fica fora da matriz ate a pessoa aceitar; recusada, vira uma retirada.

Coluna retirada fica guardada com as respostas, para voltar sem gastar de novo.
"""
import json, re, unicodedata
from pathlib import Path
from mapa.config import COLUNAS
from mapa.saida import grava, para_json

NOME, TEXTO = 40, 500  # em caracteres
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


def sugere(sugestoes):
    """Guarda as que ainda nao existem, em qualquer estado, e devolve quantas foram."""
    colunas = le_colunas()
    antes = len(colunas)
    for s in sugestoes:
        nome, texto, motivo = (" ".join(s[c].split()) for c in ("nome", "texto", "motivo"))
        repetida = any(c["nome"].lower() == nome.lower() or c["texto"].lower() == texto.lower() for c in colunas)
        if nome and texto and len(nome) <= NOME and len(texto) <= TEXTO and not repetida:
            colunas.append(dict(id=novo_id(nome, {c["id"] for c in colunas}), nome=nome, texto=texto, ativa=False, sugerida=True, motivo=motivo))
    if len(colunas) > antes:
        grava(COLUNAS, para_json(colunas))
    return len(colunas) - antes


def muda(id, ativa):
    colunas = le_colunas()
    coluna = next((c for c in colunas if c["id"] == id), None)
    if not coluna:
        raise ValueError("That column no longer exists. Reload the page.")
    if ativa and coluna.get("sugerida") and any(c["ativa"] and c["nome"].lower() == coluna["nome"].lower() for c in colunas):
        raise ValueError("There is already a column with that name.")
    decidida = {k: v for k, v in coluna.items() if k not in ("sugerida", "motivo")} | dict(ativa=ativa)
    grava(COLUNAS, para_json([decidida if c["id"] == id else c for c in colunas]))
