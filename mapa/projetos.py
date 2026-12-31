"""Cada pesquisa fica em projetos/<id>/, com dados, resumo e pasta de PDFs proprios.

Um processo trabalha em um projeto so: config.py le daqui os caminhos ao iniciar. Trocar de projeto reinicia o servidor.
"""
import json, os, re, shutil, subprocess, unicodedata
from datetime import date
from pathlib import Path
from mapa.saida import grava, grava_js, para_json

RAIZ = Path(__file__).resolve().parent.parent
PROJETOS = RAIZ / "projetos"
ATALHO = RAIZ / "pagina/projeto"  # a pagina aberta do disco le por aqui os dados do ultimo projeto usado
VARIAVEL = "MAPA_PROJETO"
SEM_PROJETO = "_nenhum"
PASTA_DOS_PDFS = "referencias"
MAIOR_ID = 40
GRAFO_VAZIO = dict(nos=[], citacoes=[], comuns=[], evolucao=dict(ligacoes=[], principal=[], retiradas=[]), linhas=dict(grupos=[], fronteira=[], sem_grupo=[]))

ANTIGOS = RAIZ / "dados"
RESUMO_ANTIGO = RAIZ / "resumo_tcc.txt"
NOMES_ANTIGOS = Path(__file__).parent / "nomes_linhas.json"
ACERVO_ANTIGO = RAIZ.parent / "TCC/referencias"


def lista():
    return sorted(p.parent.name for p in PROJETOS.glob("*/projeto.json"))


def pasta(id):
    return PROJETOS / id


def atual():
    """O projeto deste processo: o da variavel, o ultimo aberto ou o primeiro que existir."""
    ids, pedido = lista(), os.environ.get(VARIAVEL)
    if pedido:
        if pedido not in ids:
            raise SystemExit(f"Unknown project in {VARIAVEL}: {pedido}. Available: {', '.join(ids) or 'none'}.")
        return pedido
    ultimo = PROJETOS / "atual.txt"
    if ultimo.exists() and ultimo.read_text().strip() in ids:
        return ultimo.read_text().strip()
    return ids[0] if ids else SEM_PROJETO


def le(id):
    arquivo = pasta(id) / "projeto.json"
    return dict(nome="", acervo="", bib="", titulos={}) | (json.loads(arquivo.read_text()) if arquivo.exists() else {})


def le_resumo(id):
    arquivo = pasta(id) / "resumo.txt"
    return arquivo.read_text() if arquivo.exists() else ""


def acervo(id):
    escolhida = le(id)["acervo"]
    return Path(escolhida) if escolhida else pasta(id) / PASTA_DOS_PDFS


def marca_atual(id):
    grava(PROJETOS / "atual.txt", id)
    provisorio = ATALHO.with_name(ATALHO.name + ".tmp")
    provisorio.unlink(missing_ok=True)
    provisorio.symlink_to(os.path.relpath(pasta(id) / "pagina", ATALHO.parent))
    os.replace(provisorio, ATALHO)


def publica(id):
    projeto = le(id)
    grava_js(pasta(id) / "pagina/projeto.js", PROJETO=dict(id=id, nome=projeto["nome"], resumo=le_resumo(id), acervo=projeto["acervo"], bib=projeto["bib"], pasta=str(acervo(id))))


def novo_id(nome):
    base = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower()).strip("-")[:MAIOR_ID].strip("-") or "projeto"
    n = 1
    while pasta(candidato := base if n == 1 else f"{base}-{n}").exists():
        n += 1
    return candidato


def confere(nome, pdfs, bib, menos=None):
    """Devolve os campos limpos. As pastas ja precisam existir: um erro de digitacao deixaria o projeto vazio."""
    nome, pdfs, bib = " ".join(nome.split()), pdfs.strip(), bib.strip()
    if not nome:
        raise ValueError("Write the project name.")
    if any(le(id)["nome"].lower() == nome.lower() for id in lista() if id != menos):
        raise ValueError("There is already a project with that name.")
    pdfs, bib = (str(Path(c).expanduser()) if c else "" for c in (pdfs, bib))
    if pdfs and not (Path(pdfs).is_absolute() and Path(pdfs).is_dir()):
        raise ValueError(f"The PDF folder does not exist: {pdfs}. Write the full path.")
    if bib and not (Path(bib).is_absolute() and Path(bib).is_file()):
        raise ValueError(f"The .bib file does not exist: {bib}. Write the full path.")
    return dict(nome=nome, acervo=pdfs, bib=bib)


def guarda(id, campos, resumo):
    grava(pasta(id) / "projeto.json", para_json(le(id) | campos))
    grava(pasta(id) / "resumo.txt", resumo.strip() + "\n" if resumo.strip() else "")
    publica(id)


def anota(id, **campos):
    grava(pasta(id) / "projeto.json", para_json(le(id) | campos))


def cria(nome, resumo="", pdfs="", bib=""):
    campos = confere(nome, pdfs, bib)
    id = novo_id(campos["nome"])
    (pasta(id) / "dados").mkdir(parents=True)
    (pasta(id) / "pagina").mkdir()
    if not campos["acervo"]:
        (pasta(id) / PASTA_DOS_PDFS).mkdir()
    grava(pasta(id) / "dados/perguntas.json", "[]")  # as colunas iniciais da matriz sao do TCC
    grava_js(pasta(id) / "pagina/dados.js", DADOS=GRAFO_VAZIO)
    grava_js(pasta(id) / "pagina/matriz.js", MATRIZ={}, PERGUNTAS=[], COLUNAS=[])
    guarda(id, campos | dict(criado=str(date.today())), resumo)  # por ultimo: so com projeto.json ele aparece na lista
    return id


def edita(id, nome, resumo, pdfs, bib):
    guarda(id, confere(nome, pdfs, bib, menos=id), resumo)


def renomeia(id, nome):
    """O id e a pasta ficam, para nada que aponta para eles quebrar."""
    anota(id, nome=confere(nome, "", "", menos=id)["nome"])
    publica(id)


def poe_na_lixeira(caminho):
    """A lixeira do sistema, de onde a pessoa pode restaurar. Se ela falhar, nada e apagado."""
    try:
        r = subprocess.run(["gio", "trash", "--", str(caminho)], capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        raise ValueError("The system trash did not respond. Check the project folder before trying again.")
    if r.returncode or caminho.exists():
        raise ValueError(f"The system trash refused the project, which was not deleted: {r.stderr.strip()[:300]}")


def exclui(id):
    """So a pasta do projeto: PDFs e .bib guardados fora dela ficam."""
    poe_na_lixeira(pasta(id))
    if ATALHO.is_symlink() and not ATALHO.exists():
        ATALHO.unlink()


def conta(id):
    le_dado = lambda nome, vazio: json.loads(a.read_text()) if (a := pasta(id) / "dados" / nome).exists() else vazio
    return dict(id=id, nome=le(id)["nome"], resumo=le_resumo(id), artigos=len(le_dado("grafo.json", GRAFO_VAZIO)["nos"]), lidos=len(le_dado("marcas.json", {}).get("lido", [])))


def migra():
    """Leva a pesquisa unica de antes para projetos/tcc. Copia e confere; os arquivos antigos ficam onde estavam."""
    ja_usou = (PROJETOS / "atual.txt").exists()  # sem projetos porque a pessoa apagou todos
    if lista() or ja_usou or not (ANTIGOS / "grafo.json").exists():
        return
    provisoria = PROJETOS / "tcc.tmp"
    shutil.rmtree(provisoria, ignore_errors=True)
    (provisoria / "pagina").mkdir(parents=True)
    shutil.copytree(ANTIGOS, provisoria / "dados")
    conteudo = lambda raiz: {a.relative_to(raiz): a.read_bytes() for a in raiz.rglob("*") if a.is_file()}
    if conteudo(ANTIGOS) != conteudo(provisoria / "dados"):
        raise SystemExit("The data copied to projetos/tcc does not match. Nothing changed; try again.")
    for nome in ("dados", "matriz", "temas", "respostas", "marcas", "candidatos"):
        if (antigo := RAIZ / f"pagina/{nome}.js").exists():
            shutil.copy2(antigo, provisoria / "pagina")
    if RESUMO_ANTIGO.exists():
        shutil.copy2(RESUMO_ANTIGO, provisoria / "resumo.txt")
    if NOMES_ANTIGOS.exists():
        shutil.copy2(NOMES_ANTIGOS, provisoria / "nomes_linhas.json")
    pdfs = Path(os.environ.get("MAPA_ACERVO", ACERVO_ANTIGO))
    bib = pdfs.parent / "TG2_-__ECP_UFRGS/biblio.bib"
    grava(provisoria / "projeto.json", para_json(dict(nome="TCC", acervo=str(pdfs), bib=str(bib) if bib.exists() else "", criado=str(date.today()),
                                                      titulos={"ole1a.pdf": "A well-conditioned estimator for large-dimensional covariance matrices"})))
    os.replace(provisoria, pasta("tcc"))
    publica("tcc")
    marca_atual("tcc")
    print(f"Your research is now the TCC project, in {pasta('tcc')}. The old dados/ folder is no longer used; check the project before deleting it.")
