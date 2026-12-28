"""Acha o DOI de cada PDF do acervo e confere o titulo na Crossref."""
import re
from mapa.config import ACERVO, ARTIGOS, BIB_DO_TCC, TITULOS
from mapa.fontes import consulta_crossref
from mapa.saida import grava, para_json
from mapa.textos import MESMO_TITULO, entradas_do_bib, norm, parecido


def dois_do_bib(texto):
    achados = {}
    for entrada in entradas_do_bib(texto):
        t = re.search(r"\btitle\s*=\s*\{(.+?)\}\s*,\s*\n", entrada, re.S)
        d = re.search(r"\bdoi\s*=\s*\{(.+?)\}", entrada, re.I)
        if t and d:
            achados[norm(t[1])] = d[1].lower().strip()
    return achados


def textos_dos_bibs():
    return [arq.read_text(errors="ignore") for arq in [BIB_DO_TCC, *sorted(ACERVO.glob("*.bib"))] if arq.exists()]


def primeiro_titulo(obra):
    return ((obra or {}).get("title") or [""])[0]


def identifica(titulo, doi_do_bib):
    """Devolve (nota, doi, titulo achado, origem) do melhor candidato."""
    melhor = (0, doi_do_bib, "", "bib")
    if doi_do_bib:
        achado = primeiro_titulo(consulta_crossref("/" + doi_do_bib))
        melhor = (parecido(titulo, achado), doi_do_bib, achado, "bib")
    if melhor[0] >= MESMO_TITULO:
        return melhor
    busca = consulta_crossref(**{"query.bibliographic": titulo, "rows": 5}) or {}
    for obra in busca.get("items", []):
        achado = primeiro_titulo(obra)
        nota = parecido(titulo, achado)
        if nota > melhor[0]:
            melhor = (nota, obra["DOI"].lower(), achado, "crossref")
    return melhor


def identifica_acervo():
    if not ACERVO.is_dir():
        raise SystemExit(f"Acervo nao encontrado: {ACERVO}. Informe a pasta em MAPA_ACERVO.")
    bibs, artigos = {}, []
    for texto in textos_dos_bibs():
        bibs |= dois_do_bib(texto)
    print("titulos com DOI nos .bib:", len(bibs))
    for pdf in sorted(ACERVO.rglob("*.pdf")):
        if pdf.relative_to(ACERVO).parts[0] == "_duplicatas":
            continue
        titulo = TITULOS.get(pdf.name, pdf.stem.replace("_", " "))
        nota, doi, achado, origem = identifica(titulo, bibs.get(norm(titulo)))
        ok = nota >= MESMO_TITULO
        artigos.append(dict(pdf=str(pdf), titulo=achado if ok else titulo, doi=doi if ok else None, origem=origem))
        print("ok " if ok else "FALHA", f"{nota:.2f}", origem, doi, "|", titulo[:70], "" if nota > .99 else "=> " + achado)
    grava(ARTIGOS, para_json(artigos))
    print(len(artigos), "artigos,", sum(bool(a["doi"]) for a in artigos), "com DOI")
