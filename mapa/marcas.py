"""O que a pessoa marcou em cada artigo: fora de uso e ja lido. Tirar de uso nao apaga nada."""
import json
from mapa.classificacao import chave_artigo
from mapa.config import MARCAS, PAGINA
from mapa.saida import grava, grava_js, para_json

FORA, LIDO = "fora", "lido"


def le_marcas():
    return dict(fora=[], lido=[]) | (json.loads(MARCAS.read_text()) if MARCAS.exists() else {})


def marca(chave, qual, ligada):
    marcas = le_marcas()
    marcas[qual] = [c for c in marcas[qual] if c != chave] + ([chave] if ligada else [])
    grava(MARCAS, para_json(marcas))
    grava_js(PAGINA / "marcas.js", MARCAS=marcas)


def em_uso(nos):
    """So estes vao ao Claude nas acoes que leem varios artigos."""
    fora = set(le_marcas()[FORA])
    return [n for n in nos if chave_artigo(n) not in fora]
