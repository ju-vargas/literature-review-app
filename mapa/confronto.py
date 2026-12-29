"""Compara artigos de um grupo que espera decisao com o resumo da pesquisa. A decisao continua sendo da pessoa."""
from datetime import datetime
from mapa.busca import le_grupos, le_json, pendentes
from mapa.classificacao import achatar, chama_skill
from mapa.config import CONFRONTOS, GERADOS, MODELO_PERGUNTAR, RESUMO
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto

ESPERA = 600
MINIMO_DA_TENDENCIA = 3
SEM_GRUPO, NOVOS = "nenhum", "novos"  # os mesmos nomes que a pagina usa
COM_PONTO = ("proximos", "pressiona", "ideias")
LISTAS = (*COM_PONTO, "tendencias")
TEXTO, NUMEROS = {"type": "string"}, {"type": "array", "items": {"type": "integer"}}


def lista_de(**campos):
    return {"type": "array", "items": objeto(texto=TEXTO, artigos=NUMEROS, **campos)}


ESQUEMA = objeto(visao=TEXTO, proximos=lista_de(ponto=TEXTO), pressiona=lista_de(tipo={"enum": ["contradiz", "outro_caminho"]}, ponto=TEXTO), ideias=lista_de(ponto=TEXTO),
                 tendencias=lista_de(), olhar={"type": "array", "items": objeto(artigo={"type": "integer"}, motivo=TEXTO)}, limites=TEXTO)


def le_resumo():
    return RESUMO.read_text().strip() if RESUMO.exists() else ""


def le_confrontos():
    """Por grupo, da mais nova a mais antiga. Um grupo pode ter uma comparacao solta, fora de lista."""
    return {nome: c if isinstance(c, list) else [c] for nome, c in le_json(CONFRONTOS, {}).items()}


def do_grupo(grupo):
    """(nome, artigos que esperam decisao) do grupo: a posicao dele, "nenhum" ou "novos"."""
    divisao = le_grupos()
    feitos, nomes = divisao["artigos"], {str(i): t["nome"] for i, t in enumerate(divisao["temas"])}
    artigos = [a for a in pendentes() if (NOVOS if a["doi"] not in feitos else SEM_GRUPO if feitos[a["doi"]] is None else str(feitos[a["doi"]])) == grupo]
    return nomes.get(grupo, grupo), artigos


def pedido(resumo, artigos):
    lista = "\n\n".join(f"[{i}] ({a['ano']}) {a['titulo']}\n\n{a['resumo'] or '(no abstract)'}" for i, a in enumerate(artigos, 1))
    return f"<pesquisa>\n{resumo}\n</pesquisa>\n<artigos>\n{lista}\n</artigos>"


def confere(resposta, quantos):
    itens = [i for lista in LISTAS for i in resposta[lista]]
    if any(not 1 <= a <= quantos for a in [*(a for i in itens for a in i["artigos"]), *(o["artigo"] for o in resposta["olhar"])]):
        raise RuntimeError("The comparison cited an article that is not in the group. Nothing was saved; compare again.")
    if any(not i["artigos"] for i in itens):
        raise RuntimeError("Part of the comparison came without an article. Nothing was saved; compare again.")


def com_dois(resposta, artigos, resumo):
    """Troca os numeros por DOIs. O ponto que nao e copia do resumo da pesquisa fica vazio, e a pagina avisa."""
    doi, base = lambda n: artigos[n - 1]["doi"], achatar(resumo)
    partes = {lista: [i | dict(artigos=[doi(n) for n in dict.fromkeys(i["artigos"])]) for i in resposta[lista]] for lista in LISTAS}
    for i in (i for lista in COM_PONTO for i in partes[lista]):
        if achatar(i["ponto"]) not in base:
            i["ponto"] = ""
    partes["tendencias"] = [t for t in partes["tendencias"] if len(t["artigos"]) >= MINIMO_DA_TENDENCIA]
    motivos = {}
    for o in resposta["olhar"]:
        motivos.setdefault(doi(o["artigo"]), o["motivo"])
    return partes | dict(visao=resposta["visao"], limites=resposta["limites"], olhar=[dict(artigo=d, motivo=m) for d, m in motivos.items()])


def escolhidos(entrada):
    """(nome do grupo, artigos a comparar, os que ficaram de fora). A entrada tem o grupo e, se nao for ele todo, um DOI por linha."""
    grupo, *dois = [linha.strip() for linha in entrada.strip().splitlines() if linha.strip()] or [""]
    nome, artigos = do_grupo(grupo)
    if not set(dois) <= {a["doi"] for a in artigos}:
        raise ValueError("Article not in the group or already screened.")
    return nome, [a for a in artigos if not dois or a["doi"] in dois], [a["doi"] for a in artigos if dois and a["doi"] not in dois]


def confronta(entrada):
    resumo = le_resumo()
    if not resumo:
        raise SystemExit("Write your research summary, on the Project screen. Nothing was sent to Claude.")
    try:
        nome, artigos, fora = escolhidos(entrada)
    except ValueError as e:
        raise SystemExit(f"{e} Nothing was sent to Claude.")
    if not artigos:
        raise SystemExit("No article in this group is waiting to be screened. Nothing was sent to Claude.")
    print(f"Claude ({MODELO_PERGUNTAR}): comparing {len(artigos)} articles with your research")
    r = chama_skill("comparar-com-pesquisa", pedido(resumo, artigos), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    confere(r, len(artigos))
    nova = dict(quando=f"{datetime.now():%Y-%m-%d %H:%M}", modelo=MODELO_PERGUNTAR, pesquisa=resumo, lidos=[a["doi"] for a in artigos], fora=fora,
                sem_resumo=[a["doi"] for a in artigos if not a["resumo"]], **com_dois(r, artigos, resumo))
    confrontos = le_confrontos()
    confrontos[nome] = [nova, *confrontos.get(nome, [])]  # pelo nome: a posicao muda quando os grupos sao refeitos
    grava(CONFRONTOS, para_json(confrontos))
    grava_js(GERADOS / "confrontos.js", CONFRONTOS=confrontos)
    print("Comparison saved")
    return nova
