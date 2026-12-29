"""Busca periodica por termos aprovados e autores-chave. Nunca usa o Claude; o que achar espera a decisao da pessoa."""
import json, os, shutil, subprocess, sys
from datetime import date, timedelta
import requests
from mapa import busca, projetos, termos
from mapa.bases import BASES, CAMPOS_DA_BUSCA, CHAVE_OPENALEX, Limite, consulta, de_openalex, junta
from mapa.classificacao import SEM_CLAUDE, chave_artigo
from mapa.config import ALERTAS, BRUTO, PROJETO
from mapa.fontes import OPENALEX
from mapa.saida import grava, para_json

FOLGA = timedelta(days=30)  # as bases demoram a registrar os trabalhos
ANOTA = "autor: "


def le_alertas():
    return dict(autores=[], ultima=None, tentada=None, novos=[], falhas=[]) | (json.loads(ALERTAS.read_text()) if ALERTAS.exists() else {})


def muda(**campos):
    grava(ALERTAS, para_json(le_alertas() | campos))


def autores_da_base(nos, essenciais=()):
    """Autores dos artigos do mapa com o codigo da OpenAlex, que separa pessoas de mesmo nome. Le so o que ja foi baixado."""
    dono, autores = {n["doi"]: chave_artigo(n) for n in nos if n["doi"]}, {}
    for arquivo in BRUTO.glob("oa_artigos_*.json"):
        for obra in json.loads(arquivo.read_text())["results"]:
            chave = dono.get((obra.get("doi") or "").removeprefix("https://doi.org/").lower())
            for a in obra.get("authorships", []) if chave else []:
                if a["author"].get("id"):
                    id = a["author"]["id"].rsplit("/", 1)[-1]
                    autores.setdefault(id, dict(id=id, nome=a["author"]["display_name"], artigos=set()))["artigos"].add(chave)
    lista = [a | dict(artigos=len(a["artigos"]), essenciais=len(a["artigos"] & set(essenciais))) for a in autores.values()]
    return sorted(lista, key=lambda a: (-a["essenciais"], -a["artigos"], a["nome"]))


def segue(id, nos, sim=True):
    escolhido, seguidos = next((a for a in autores_da_base(nos) if a["id"] == id), None), le_alertas()["autores"]
    if sim and not escolhido:
        raise ValueError("Unknown author. Reload the page.")
    muda(autores=[a for a in seguidos if a["id"] != id] + ([dict(id=id, nome=escolhido["nome"])] if sim else []))


def busca_autor(id, desde):
    params = {"filter": f"authorships.author.id:{id},from_publication_date:{desde}", "per-page": 50, "sort": "publication_date:desc", "select": CAMPOS_DA_BUSCA}
    if os.environ.get(CHAVE_OPENALEX):
        params["api_key"] = os.environ[CHAVE_OPENALEX]
    return junta({"OpenAlex": [de_openalex(o) for o in consulta(OPENALEX, params).json()["results"]]})


def vigia():
    """Se alguma base falhar, a proxima busca recomeca da mesma data, para nada ficar de fora."""
    antes, salvos, hoje = {a["doi"] for a in busca.pendentes()}, le_alertas(), date.today()
    fila, rodada, falhas = termos.aprovados(), busca.Rodada(), []
    if not fila and not salvos["autores"]:
        raise SystemExit("No approved terms or followed authors. Nothing was searched.")
    desde = date.fromisoformat(salvos["ultima"]) - FOLGA if salvos["ultima"] else hoje - busca.JANELA_DAS_NOVIDADES
    for t in fila:
        print("term:", t["termo"])
        faltam = rodada.busca(t["termo"], list(BASES), desde)[1]
        falhas += [f"{t['termo']} ({', '.join(faltam)})"] if faltam else []
    for a in salvos["autores"]:
        print("author:", a["nome"])
        try:
            if "OpenAlex" in rodada.paradas:
                raise Limite("search limit reached")
            busca.registra(ANOTA + a["nome"], busca_autor(a["id"], desde))
        except (requests.RequestException, RuntimeError, ValueError, KeyError) as e:
            print(f"WARNING: {a['nome']}: {e}")
            falhas.append(ANOTA + a["nome"])
            rodada.paradas |= {"OpenAlex"} if isinstance(e, Limite) else set()
    busca.confere_versoes()
    agora = [a["doi"] for a in busca.pendentes()]
    novos = [d for d in agora if d not in antes]
    muda(novos=[d for d in agora if d in {*salvos["novos"], *novos}], tentada=str(hoje), falhas=falhas, **({} if falhas else dict(ultima=str(hoje))))
    print(len(novos), "new articles are waiting to be screened")
    if falhas:
        print("Incomplete:", "; ".join(f.replace(ANOTA, "author: ") for f in falhas), "- the next search repeats the period.")
    return novos


def avisa(novos):
    """Aviso na area de trabalho, se houver. A falta dele nao impede nada."""
    if novos and shutil.which("notify-send"):
        nome = projetos.le(PROJETO)["nome"]
        try:
            subprocess.run(["notify-send", "Literature Review", f"{nome}: {len(novos)} {'new article is' if len(novos) == 1 else 'new articles are'} waiting to be screened."], timeout=10, check=False)
        except (OSError, subprocess.TimeoutExpired):
            pass


def vigia_todos():
    """O agendador chama isto. Um processo por projeto, porque cada um trabalha em um so."""
    ligados = [id for id in projetos.lista() if projetos.le(id).get("alertas")]
    codigos = []
    for id in ligados:
        print("project:", projetos.le(id)["nome"], flush=True)
        ambiente = dict(os.environ) | {projetos.VARIAVEL: id, SEM_CLAUDE: "1"}
        codigos.append(subprocess.run([sys.executable, "-m", "mapa", "vigiar", "--avisar"], cwd=projetos.RAIZ, env=ambiente).returncode)
    if any(codigos):
        raise SystemExit("The search did not finish for some project; see the messages above.")
