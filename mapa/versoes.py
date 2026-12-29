"""Une o preprint e a versao publicada do mesmo trabalho. Na duvida, quem decide e a pessoa.

Conferencia e periodico estendido sao trabalhos diferentes: so ha uniao quando um dos lados e preprint.
"""
import json, unicodedata
from mapa.config import CLASSIFICACOES, MARCAS, RESPOSTAS, TEMAS, VERSOES
from mapa.saida import grava, para_json
from mapa.textos import parecido

PREPRINTS = ("10.48550/arxiv.", "10.36227/techrxiv.", "10.1101/", "10.21203/rs.", "10.20944/preprints", "10.2139/ssrn.")
MESMO, TALVEZ = 0.95, 0.72
ANTES, DEPOIS = 1, 5  # anos entre o preprint e a publicacao
MESMA, DIFERENTES, REVER = "mesma", "diferentes", "rever"


def e_preprint(doi):
    return bool(doi) and doi.startswith(PREPRINTS)


def le_versoes():
    return dict(mesma=[], diferentes=[], duvidas=[]) | (json.loads(VERSOES.read_text()) if VERSOES.exists() else {})


def junta_dois(igual, outro):
    """O DOI da publicacao vira o principal, e o do preprint fica guardado. Devolve o DOI que deixou de ser o principal."""
    antigo, novo = igual["doi"], outro["doi"]
    if not antigo or not novo or antigo == novo or e_preprint(antigo) == e_preprint(novo):
        igual["doi"] = antigo or novo
        return None
    troca = e_preprint(antigo)
    igual["outros_dois"] = sorted({*igual.get("outros_dois", []), *outro.get("outros_dois", []), antigo if troca else novo})
    if troca:
        igual.update(doi=novo, veiculo=outro["veiculo"] or igual["veiculo"], ano=outro["ano"] or igual["ano"])
        return antigo
    return None


def sobrenomes(artigo):
    limpo = lambda nome: unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower()
    return {limpo(nome).split()[-1] for nome in artigo.get("autores") or [] if limpo(nome).split()}


def compara(a, b):
    """'mesma', 'duvida' ou None."""
    if not a["doi"] or not b["doi"] or e_preprint(a["doi"]) == e_preprint(b["doi"]):
        return None
    preprint, publicado = (a, b) if e_preprint(a["doi"]) else (b, a)
    if preprint.get("ano") and publicado.get("ano") and not -ANTES <= publicado["ano"] - preprint["ano"] <= DEPOIS:
        return None
    autores = sobrenomes(a), sobrenomes(b)
    if all(autores) and not autores[0] & autores[1]:
        return None
    nota = parecido(a["titulo"], b["titulo"])
    if nota >= MESMO and all(autores):
        return MESMA
    return "duvida" if nota >= TALVEZ else None


def pares(artigos):
    """(preprint, publicado, resultado), ja com as decisoes da pessoa."""
    decididas = le_versoes()
    mesma, diferentes = ({tuple(p) for p in decididas[qual]} for qual in (MESMA, DIFERENTES))
    publicados = [a for a in artigos if a["doi"] and not e_preprint(a["doi"])]
    for preprint in (a for a in artigos if e_preprint(a["doi"])):
        for publicado in publicados:
            par = preprint["doi"], publicado["doi"]
            resultado = MESMA if par in mesma else None if par in diferentes else compara(preprint, publicado)
            if resultado:
                yield preprint, publicado, resultado


def une(artigos):
    """Devolve (artigos sem os preprints ja publicados, {doi do preprint: doi da publicacao}). O publicado herda o PDF."""
    trocas = {}
    for preprint, publicado, resultado in pares(artigos):
        if resultado == MESMA:
            trocas.setdefault(preprint["doi"], publicado["doi"])
    por_doi = {a["doi"]: dict(a) for a in artigos if a["doi"]}
    for de, para in trocas.items():
        antigo, novo = por_doi[de], por_doi[para]
        novo["outros_dois"] = sorted({*novo.get("outros_dois", []), *antigo.get("outros_dois", []), de})
        novo["pdf"] = novo.get("pdf") or antigo.get("pdf")
    return [por_doi.get(a["doi"], a) for a in artigos if a["doi"] not in trocas], trocas


def solta_diferentes(artigos):
    """Tira o DOI do preprint que veio junto na busca, se a pessoa disse que e outro trabalho."""
    diferentes = le_versoes()[DIFERENTES]
    return [a | dict(outros_dois=[d for d in a["outros_dois"] if [d, a["doi"]] not in diferentes]) if a.get("outros_dois") else a for a in artigos]


def guarda_duvidas(artigos):
    unicos = {a["doi"]: a for a in artigos if a["doi"]}
    resumo = lambda a: {c: a.get(c) for c in ("doi", "titulo", "ano", "veiculo", "autores")}
    duvidas = [dict(preprint=resumo(a), publicado=resumo(b)) for a, b, resultado in pares(list(unicos.values())) if resultado == "duvida"]
    grava(VERSOES, para_json(le_versoes() | dict(duvidas=duvidas)))
    return duvidas


def decide(preprint, publicado, decisao):
    if not e_preprint(preprint) or not publicado or e_preprint(publicado) or decisao not in (MESMA, DIFERENTES, REVER):
        raise ValueError("Unknown version or decision. Reload the page.")
    versoes, par = le_versoes(), [preprint, publicado]
    for qual in (MESMA, DIFERENTES):
        versoes[qual] = [p for p in versoes[qual] if p != par] + ([par] if qual == decisao else [])
    versoes["duvidas"] = [d for d in versoes["duvidas"] if [d["preprint"]["doi"], d["publicado"]["doi"]] != par]
    grava(VERSOES, para_json(versoes))


def leva_o_que_ja_foi_feito(trocas):
    """Marcas, assunto, respostas e matriz do preprint passam para a publicacao. Os originais ficam, para poder separar de novo."""
    for de, para in trocas.items():
        if MARCAS.exists():
            marcas = json.loads(MARCAS.read_text())
            for lista in [*(v for v in marcas.values() if isinstance(v, list)), *(e["artigos"] for e in marcas.get("etiquetas", []))]:
                if de in lista and para not in lista:
                    lista.append(para)
            motivos = marcas.get("motivos", {})
            if de in motivos:
                motivos.setdefault(para, motivos[de])
            grava(MARCAS, para_json(marcas))
        if TEMAS.exists():
            temas = json.loads(TEMAS.read_text())
            if de in temas["artigos"]:
                temas["artigos"].setdefault(para, temas["artigos"][de])
                grava(TEMAS, para_json(temas))
        if RESPOSTAS.exists():
            grava(RESPOSTAS, RESPOSTAS.read_text().replace(json.dumps(de), json.dumps(para)))
        nome = lambda chave: "".join(c if c.isascii() and (c.isalnum() or c == ".") else "_" for c in chave)
        for arquivo in CLASSIFICACOES.glob("*.json"):
            salvo = json.loads(arquivo.read_text())
            if salvo["chave"] == de:
                destino = CLASSIFICACOES / f"{nome(para)}__{salvo['tipo']}__{salvo['modelo']}.json"
                if not destino.exists():
                    grava(destino, para_json(salvo | dict(chave=para)))
