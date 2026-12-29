"""Acha o DOI de cada PDF do acervo e confere o titulo na Crossref."""
import json, re, subprocess
from pathlib import Path
from mapa.busca import TITULO_CURTO_DEMAIS, le_incluidos
from mapa.config import ACERVO, ARTIGOS, BIB, TITULOS
from mapa.fontes import consulta_crossref
from mapa.saida import grava, para_json
from mapa.textos import MESMO_TITULO, entradas_do_bib, norm, parecido

COMECO, ESPERA = 1500, 60  # em caracteres e em segundos


def dois_do_bib(texto):
    achados = {}
    for entrada in entradas_do_bib(texto):
        t = re.search(r"\btitle\s*=\s*\{(.+?)\}\s*,\s*\n", entrada, re.S)
        d = re.search(r"\bdoi\s*=\s*\{(.+?)\}", entrada, re.I)
        if t and d:
            achados[norm(t[1])] = d[1].lower().strip()
    return achados


def textos_dos_bibs():
    return [arq.read_text(errors="ignore") for arq in [*([Path(BIB)] if BIB else []), *sorted(ACERVO.glob("*.bib"))] if arq.exists()]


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


def pdfs_do_acervo():
    return [p for p in sorted(ACERVO.rglob("*.pdf")) if p.relative_to(ACERVO).parts[0] != "_duplicatas"] if ACERVO.is_dir() else []


def pdfs_novos():
    """Os que estao na pasta e ainda nao foram identificados."""
    conhecidos = {a["pdf"] for a in json.loads(ARTIGOS.read_text())} if ARTIGOS.exists() else set()
    return [p for p in pdfs_do_acervo() if str(p) not in conhecidos]


def comeco_do_pdf(pdf):
    try:
        r = subprocess.run(["pdftotext", "-l", "1", str(pdf), "-"], capture_output=True, text=True, errors="ignore", timeout=ESPERA)
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return ""
    return norm(r.stdout[:COMECO])


def aceito_do_pdf(pdf, incluidos):
    """O PDF baixado costuma ter um nome qualquer: vale o numero do arXiv no nome ou o titulo na primeira pagina."""
    numero = re.match(r"\d{4}\.\d{4,5}", pdf.name)
    if numero:
        do_arxiv = lambda i: any(d.endswith("arxiv." + numero[0]) for d in (i["doi"], *i.get("outros_dois", []))) or (i.get("pdf_aberto") or "").endswith("/" + numero[0])
        if achado := next(filter(do_arxiv, incluidos), None):
            return achado
    longos = [i for i in incluidos if len(norm(i["titulo"])) >= TITULO_CURTO_DEMAIS]
    texto = comeco_do_pdf(pdf) if longos else ""
    return max((i for i in longos if norm(i["titulo"]) in texto), key=lambda i: len(norm(i["titulo"])), default=None)  # um titulo pode conter outro


def identifica_acervo():
    if not ACERVO.is_dir():
        raise SystemExit(f"Article folder not found: {ACERVO}. Change it in Edit project, on the Project screen.")
    bibs, artigos, incluidos = {}, [], le_incluidos()
    ja_na_base = {a["pdf"] for a in json.loads(ARTIGOS.read_text()) if a["doi"] and a["origem"] != "busca"} if ARTIGOS.exists() else set()
    for texto in textos_dos_bibs():
        bibs |= dois_do_bib(texto)
    print("titles with a DOI in the .bib files:", len(bibs))
    for pdf in pdfs_do_acervo():
        titulo = TITULOS.get(pdf.name, pdf.stem.replace("_", " "))
        do_bib = bibs.get(norm(titulo))
        if not do_bib and str(pdf) not in ja_na_base and (aceito := aceito_do_pdf(pdf, incluidos)):
            artigos.append(dict(pdf=str(pdf), titulo=aceito["titulo"], doi=aceito["doi"], origem="busca", da_busca=aceito, **({"outros_dois": aceito["outros_dois"]} if aceito.get("outros_dois") else {})))
            print("ok  accepted in the search", aceito["doi"], "|", aceito["titulo"][:70])
            continue
        nota, doi, achado, origem = identifica(titulo, do_bib)
        ok = nota >= MESMO_TITULO
        artigos.append(dict(pdf=str(pdf), titulo=achado if ok else titulo, doi=doi if ok else None, origem=origem))
        print("ok " if ok else "FAILED", f"{nota:.2f}", origem, doi, "|", titulo[:70], "" if nota > .99 else "=> " + achado)
    grava(ARTIGOS, para_json(artigos))
    print(len(artigos), "articles,", sum(bool(a["doi"]) for a in artigos), "with DOI")
