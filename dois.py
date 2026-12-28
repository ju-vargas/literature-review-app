"""Acha o DOI de cada PDF do acervo e confere o titulo na Crossref."""
import json, re, time
from pathlib import Path
import requests
from norma import norm, parecido

ACERVO = Path("/home/juliana/GitHub/TCC/referencias")
BIBS = [ACERVO.parent / "TG2_-__ECP_UFRGS/biblio.bib", *ACERVO.glob("*.bib")]
SAIDA = Path(__file__).parent / "dados/artigos.json"
# PDFs cujo nome de arquivo nao e o titulo
TITULOS = {"ole1a.pdf": "A well-conditioned estimator for large-dimensional covariance matrices"}
TEMAS = {"ole1a.pdf": "noise covariance estimation"}


def dois_dos_bibs():
    achados = {}
    for arq in BIBS:
        texto = arq.read_text(errors="ignore")
        for entrada in re.split(r"(?=@[A-Za-z]+\s*\{)", texto):
            t = re.search(r"\btitle\s*=\s*\{(.+?)\}\s*,\s*\n", entrada, re.S)
            d = re.search(r"\bdoi\s*=\s*\{(.+?)\}", entrada, re.I)
            if t and d:
                achados[norm(t[1])] = d[1].lower().strip()
    return achados


def crossref(caminho="", **params):
    r = requests.get("https://api.crossref.org/works" + caminho, params=params, timeout=40)
    time.sleep(0.3)
    return r.json()["message"] if r.ok else None


def main():
    bibs, artigos = dois_dos_bibs(), []
    print("titulos com DOI nos .bib:", len(bibs))
    for pdf in sorted(ACERVO.rglob("*.pdf")):
        rel = pdf.relative_to(ACERVO)
        if rel.parts[0] == "_duplicatas":
            continue
        titulo = TITULOS.get(pdf.name, pdf.stem.replace("_", " "))
        doi, origem, nota, achado = bibs.get(norm(titulo)), "bib", 0, ""
        if doi:
            m = crossref("/" + doi)
            achado = (m or {}).get("title", [""])[0]
            nota = parecido(titulo, achado)
        if nota < 0.9:
            itens = (crossref(**{"query.bibliographic": titulo, "rows": 5}) or {}).get("items", [])
            for i in itens:
                n = parecido(titulo, (i.get("title") or [""])[0])
                if n > nota:
                    nota, doi, achado, origem = n, i["DOI"].lower(), i["title"][0], "crossref"
        ok = nota >= 0.9
        artigos.append(dict(pdf=str(pdf), tema=TEMAS.get(pdf.name, rel.parts[0]), titulo=achado if ok else titulo,
                            doi=doi if ok else None, origem=origem))
        print("ok " if ok else "FALHA", f"{nota:.2f}", origem, doi, "|", titulo[:70], "" if nota > .99 else "=> " + achado)
    SAIDA.write_text(json.dumps(artigos, ensure_ascii=False, indent=1))
    print(len(artigos), "artigos,", sum(bool(a["doi"]) for a in artigos), "com DOI")


main()
