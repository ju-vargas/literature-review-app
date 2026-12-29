"""As etiquetas que a pessoa cria e poe nos artigos. Ficam no mesmo arquivo das marcas."""
import secrets
from mapa.anotacoes import CORES
from mapa.marcas import le_marcas, publica

NOME = 40  # em caracteres


def acha(marcas, id):
    for etiqueta in marcas["etiquetas"]:
        if etiqueta["id"] == id:
            return etiqueta
    raise ValueError("The label no longer exists. Reload the page.")


def confere(marcas, nome, cor, menos=None):
    nome = " ".join(nome.split())
    if not nome:
        raise ValueError("Write the label name.")
    if len(nome) > NOME:
        raise ValueError(f"The label name is over the limit of {NOME} characters.")
    if any(e["id"] != menos and e["nome"].casefold() == nome.casefold() for e in marcas["etiquetas"]):
        raise ValueError("There is already a label with that name.")
    if cor not in CORES:
        raise ValueError("Unknown color.")
    return dict(nome=nome, cor=cor)


def cria(nome, cor, chave):
    """Ja nasce no artigo em que foi criada."""
    marcas = le_marcas()
    marcas["etiquetas"].append(dict(id=secrets.token_hex(6), **confere(marcas, nome, cor), artigos=[chave]))
    publica(marcas)


def edita(id, nome, cor):
    marcas = le_marcas()
    acha(marcas, id).update(confere(marcas, nome, cor, menos=id))
    publica(marcas)


def exclui(id):
    marcas = le_marcas()
    marcas["etiquetas"].remove(acha(marcas, id))
    publica(marcas)


def poe(id, chave, ligada):
    marcas = le_marcas()
    etiqueta = acha(marcas, id)
    etiqueta["artigos"] = [c for c in etiqueta["artigos"] if c != chave] + ([chave] if ligada else [])
    publica(marcas)
