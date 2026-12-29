"""Acha o texto de cada artigo no acervo: o .md, senao o PDF, senao so o resumo. Nada sai do computador."""
import json, re, subprocess
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import url2pathname
from mapa.classificacao import chave_artigo, le_nos
from mapa.config import ACERVO, GERADOS, GRAFO, LEITURAS, TEXTOS
from mapa.saida import grava, grava_js, para_json
from mapa.textos import limpa_doi, norm

MD, PDF, RESUMO, NADA = "md", "pdf", "resumo", "nada"
SEM_ARTIGOS = {"_duplicatas", "docs"}  # em docs/ ficam os fichamentos e as anotacoes
COMECO, MENOR_NOME, MENOR_TEXTO = 1500, 40, 1000  # em caracteres
ESPERA = 60


def comeco(arquivo):
    with arquivo.open(errors="ignore") as f:
        return f.read(COMECO)


def le_fichamento(texto):
    """(doi, titulo) de um .md com a linha 'Title:' ou 'Título:' preenchida; None se nao for um fichamento."""
    titulo = re.search(r"^\W*(?:title|t[ií]tulo)\W*:[ \t*]*(\S.*)$", texto, re.I | re.M)
    doi = re.search(r"^\W*doi\W*:.*?(10\.\d{4,}/[^\s*]+)", texto, re.I | re.M)
    return (limpa_doi(doi[1]) if doi else None, norm(titulo[1])) if titulo else None


def nome_combina(arquivo, titulo):
    """O nome do arquivo, ou da pasta dele, pode ser o titulo cortado."""
    nomes = (norm(re.sub(r"(\.pd)?\.md$", "", nome)) for nome in (arquivo.name, arquivo.parent.name))
    return any(len(nome) >= MENOR_NOME and titulo.startswith(nome) for nome in nomes)


def caminho_do_pdf(no):
    arquivo = Path(url2pathname(urlsplit(no["pdf"]).path)) if no["pdf"] else None
    return arquivo if arquivo and arquivo.is_file() else None


def texto_do_pdf(pdf, chave):
    """Extrai uma vez e guarda. PDF so de imagens devolve quase nada e nao conta como texto."""
    destino = TEXTOS / (re.sub(r"[^A-Za-z0-9.]+", "_", chave)[:120] + ".txt")
    if not destino.exists() or destino.stat().st_mtime < pdf.stat().st_mtime:
        try:
            r = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, errors="ignore", timeout=ESPERA)
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return None
        TEXTOS.mkdir(parents=True, exist_ok=True)
        grava(destino, r.stdout)
    return destino if len(destino.read_text().split()) * 5 >= MENOR_TEXTO else None


def acha(nos, acervo):
    """Devolve {chave: dict(origem, arquivo, fichamento)}."""
    artigos, fichamentos = [], []
    for arquivo in sorted(acervo.rglob("*.md")) if acervo.is_dir() else []:
        pasta = arquivo.relative_to(acervo).parts[0]
        if not arquivo.is_file() or pasta == "_duplicatas":
            continue
        texto = comeco(arquivo)
        if ficha := le_fichamento(texto):
            fichamentos.append((ficha, arquivo))
        elif pasta not in SEM_ARTIGOS:
            artigos.append((norm(texto), arquivo))
    achados = {}
    for n in nos:
        titulo, pdf = norm(n["titulo"]), caminho_do_pdf(n)
        mds = [a for texto, a in artigos if titulo and titulo in texto] or [a for _, a in artigos if nome_combina(a, titulo)]
        arquivo = max(mds, key=lambda a: a.stat().st_size, default=None)
        origem = MD if arquivo else PDF if pdf else RESUMO if n["resumo"] else NADA
        if origem == PDF:
            arquivo = texto_do_pdf(pdf, chave_artigo(n))
        ficha = next((a for (doi, t), a in fichamentos if (doi and doi == n["doi"]) or t == titulo), None)
        achados[chave_artigo(n)] = dict(origem=origem, arquivo=str(arquivo) if arquivo else None, fichamento=str(ficha) if ficha else None)
    return achados


def atualiza():
    achados = acha(le_nos() if GRAFO.exists() else [], ACERVO)
    grava(LEITURAS, para_json(achados))
    nome = lambda caminho: caminho and Path(caminho).name
    grava_js(GERADOS / "leituras.js", LEITURAS={c: dict(origem=a["origem"], extraido=bool(a["arquivo"]), fichamento=nome(a["fichamento"])) for c, a in achados.items()})
    return achados


def le_leituras():
    return json.loads(LEITURAS.read_text()) if LEITURAS.exists() else {}


def mostra(achados):
    total = lambda *origens: sum(a["origem"] in origens for a in achados.values())
    print(f"article texts: {total(MD)} in .md, {total(PDF)} only in PDF, {total(RESUMO, NADA)} missing; {sum(bool(a['fichamento']) for a in achados.values())} with reading notes")
