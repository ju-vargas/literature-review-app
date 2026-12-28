"""Chave de citacao e entrada BibTeX de cada artigo."""
import html, re
from mapa.textos import entradas_do_bib, limpa_doi, norm

TIPOS = {"journal-article": ("article", "journal"), "proceedings-article": ("inproceedings", "booktitle"), "book-chapter": ("incollection", "booktitle")}
OUTRO_TIPO = ("misc", "howpublished")
ESCAPES = str.maketrans({c: "\\" + c for c in "&%$#_{}"} | {"\\": r"\textbackslash{}"})
LETRAS_DA_PALAVRA = 4


def chaves_dos_bibs(textos):
    """{doi: chave} do que ja esta nos .bib; o primeiro arquivo vale mais."""
    chaves = {}
    for texto in textos:
        for entrada in entradas_do_bib(texto):
            chave = re.match(r"@[A-Za-z]+\s*\{\s*([^,\s{}]+)\s*,", entrada)
            doi = re.search(r"\bdoi\s*=\s*[{\"](.+?)[}\"]", entrada, re.I)
            if chave and doi:
                chaves.setdefault(limpa_doi(doi[1]), chave[1])
    return chaves


def texto_latex(texto):
    return html.unescape(re.sub(r"<[^>]+>", "", texto)).translate(ESCAPES)


def nomes(no, obra):
    autores = [", ".join(p for p in (a.get("family") or a.get("name"), a.get("given")) if p) for a in obra.get("author", [])]
    return autores or no["autores"]


def chave_nova(no, obra, usadas):
    autores = nomes(no, obra)
    sobrenome = (autores[0].split(",")[0] if "," in autores[0] else autores[0].split()[-1]) if autores else "anonimo"
    palavra = next((p for p in re.findall(r"\w+", no["titulo"]) if len(p) >= LETRAS_DA_PALAVRA), "")
    base = f"{norm(sobrenome)}{no['ano'] or ''}{norm(palavra)}"
    n, chave = 1, base
    while chave in usadas:
        n += 1
        chave = f"{base}-{n}"
    return chave


def bibtex(chave, no, obra):
    """Em uma linha so, para caber em uma celula de planilha."""
    tipo, veiculo = TIPOS.get(obra.get("type"), OUTRO_TIPO)
    campos = {"author": " and ".join(texto_latex(a) for a in nomes(no, obra)), "title": "{" + texto_latex(no["titulo"]) + "}", veiculo: texto_latex(no["veiculo"]), "year": no["ano"],
              "volume": obra.get("volume"), "number": obra.get("issue"), "pages": re.sub("-+", "--", obra.get("page") or ""), "doi": no["doi"]}
    return f"@{tipo}{{{chave}, " + ", ".join(f"{campo} = {{{valor}}}" for campo, valor in campos.items() if valor) + "}"


def poe_latex(nos, crossref, chaves):
    """Usa a chave que o artigo ja tem nos .bib; quem nao tem ganha uma nova."""
    usadas = set(chaves.values())
    for no in nos:
        obra = crossref.get(no["doi"]) or {}
        chave = chaves.get(no["doi"]) or chave_nova(no, obra, usadas)
        usadas.add(chave)
        no["latex"] = dict(chave=chave, bibtex=bibtex(chave, no, obra))
