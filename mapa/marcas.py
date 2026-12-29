"""O que a pessoa marcou em cada artigo: fora de uso, ja lido, essencial e fichado. Tirar de uso nao apaga nada."""
import json
from mapa.classificacao import chave_artigo
from mapa.config import MARCAS, GERADOS
from mapa.saida import grava, grava_js, para_json

FORA, LIDO, ESSENCIAL, FICHADO = TODAS = "fora", "lido", "essencial", "fichado"


def le_marcas():
    return dict({m: [] for m in TODAS}, motivos={}, etiquetas=[]) | (json.loads(MARCAS.read_text()) if MARCAS.exists() else {})


def marca(chave, qual, ligada):
    marcas = le_marcas()
    marcas[qual] = [c for c in marcas[qual] if c != chave] + ([chave] if ligada else [])
    publica(marcas)


def anota_motivo(chave, motivo):
    """Por que o artigo saiu de uso; aparece no PRISMA."""
    marcas = le_marcas()
    marcas["motivos"].pop(chave, None)
    if motivo.strip():
        marcas["motivos"][chave] = motivo.strip()
    publica(marcas)


def publica(marcas):
    grava(MARCAS, para_json(marcas))
    grava_js(GERADOS / "marcas.js", MARCAS=marcas)


def em_uso(nos):
    """So estes vao ao Claude nas acoes que leem varios artigos."""
    fora = set(le_marcas()[FORA])
    return [n for n in nos if chave_artigo(n) not in fora]
