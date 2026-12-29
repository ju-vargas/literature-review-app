"""Acha a frase em que um artigo da pesquisa cita outro e pede ao Claude a intencao dela."""
import json, re
from pathlib import Path
from mapa import leitura
from mapa.classificacao import chama_skill, chave_artigo, le_nos
from mapa.config import CONTEXTOS, GERADOS, GRAFO, INTENCOES, MODELO_PERGUNTAR
from mapa.fontes import contextos_semantic
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto
from mapa.textos import limpa_doi, norm, parecido

TITULO_DAS_REFERENCIAS = re.compile(r"^\W*(?:references|bibliography|refer[eê]ncias)\W*$", re.I | re.M)
ENTRADA = re.compile(r"^\W{0,4}\[(\d+)\]\s*(.+?)(?=^\W{0,4}\[\d+\]|\Z)", re.S | re.M)
GRUPO = re.compile(r"\[\s*\d+(?:\s*[,;–—-]\s*\d+)*\s*\]")
FAIXA = re.compile(r"\[(\d+)\]\s*[–—-]+\s*\[(\d+)\]")
FIM_DE_FRASE = re.compile(r"(?<=[.!?])\s+(?=[A-Z\[$])|\n\s*\n|^#+ .*$", re.M)
ABREVIADO = re.compile(r"(?:\b(?:al|e\.g|i\.e|Fig|Figs|Eq|Eqs|Ref|Refs|Sec|vs|cf|resp|Dr|No|Tab|Alg|Thm|approx)|\b[A-Z])\.$")
MESMO_TITULO_NA_LISTA, MAIOR_FRASE, FRASES, POR_CHAMADA, ESPERA = 0.9, 700, 5, 25, 300
INTENCAO = ["apoio", "extensao", "critica", "contexto"]
ESQUEMA = objeto(citacoes={"type": "array", "items": objeto(numero={"type": "integer"}, intencao={"enum": INTENCAO}, frase={"type": "integer"}, motivo={"type": "string"})})


def separa_referencias(texto):
    titulos = list(TITULO_DAS_REFERENCIAS.finditer(texto))
    if titulos:
        return texto[:titulos[-1].start()], texto[titulos[-1].end():]
    primeira = [m.start() for m in re.finditer(r"^\W{0,4}\[1\]\s", texto, re.M)]
    return (texto[:primeira[-1]], texto[primeira[-1]:]) if primeira else (texto, "")


def numero_na_lista(referencias, artigo):
    titulo, dois = norm(artigo["titulo"]), {artigo["doi"], *artigo.get("outros_dois", [])} - {None}
    for numero, entrada in ENTRADA.findall(referencias):
        entre_aspas = re.search(r"[\"“](.+?)[,.]?[\"”]", entrada, re.S)
        if titulo in norm(entrada) or any(d in entrada.lower() for d in dois) or (entre_aspas and parecido(entre_aspas[1], artigo["titulo"]) >= MESMO_TITULO_NA_LISTA):
            return int(numero)
    return None


def numeros_citados(frase):
    achados = set()
    for grupo in GRUPO.findall(frase):
        for parte in re.split(r"[,;]", grupo.strip("[] ")):
            pontas = [int(n) for n in re.findall(r"\d+", parte)]
            achados |= set(range(pontas[0], pontas[-1] + 1)) if pontas else set()
    for de, ate in FAIXA.findall(frase):
        achados |= set(range(int(de), int(ate) + 1))
    return achados


def frases(texto):
    juntas = []
    for parte in FIM_DE_FRASE.split(texto):
        parte = " ".join(parte.split())
        if juntas and ABREVIADO.search(juntas[-1]):
            juntas[-1] += " " + parte
        elif parte:
            juntas.append(parte)
    return juntas


def recorta(frase, numero):
    """Tabela ou formula vira uma frase enorme: fica o pedaco em volta da citacao."""
    if len(frase) <= MAIOR_FRASE:
        return frase
    onde = next((m.start() for m in GRUPO.finditer(frase) if numero in numeros_citados(m[0])), 0)
    inicio = max(0, onde - MAIOR_FRASE // 2)
    return frase[inicio:inicio + MAIOR_FRASE]


def no_texto(texto, artigo):
    corpo, referencias = separa_referencias(texto)
    numero = numero_na_lista(referencias, artigo)
    return [recorta(f, numero) for f in frases(corpo) if numero in numeros_citados(f)][:FRASES] if numero else []


def par(de, para):
    return f"{chave_artigo(de)} -> {chave_artigo(para)}"


def acha_contextos(nos, citacoes, leituras):
    """{par: dict(fonte, frases)}. O texto local vem primeiro; o Semantic Scholar cobre o que faltar."""
    achados, textos, faltam = {}, {}, {}
    for c in citacoes:
        de, para = nos[c["de"]], nos[c["para"]]
        arquivo = leituras.get(chave_artigo(de), {}).get("arquivo")
        if arquivo and arquivo not in textos:
            textos[arquivo] = Path(arquivo).read_text(errors="ignore")
        if achou := no_texto(textos[arquivo], para) if arquivo else []:
            achados[par(de, para)] = dict(fonte="texto", frases=achou)
        elif de["doi"]:
            faltam.setdefault(de["doi"], []).append((de, para))
    for doi, pares in faltam.items():
        por_doi, por_titulo = {}, {}
        for r in contextos_semantic(doi):
            citado = r.get("citedPaper") or {}
            por_doi[limpa_doi((citado.get("externalIds") or {}).get("DOI"))] = por_titulo[norm(citado.get("title") or "")] = r.get("contexts") or []
        for de, para in pares:
            if achou := por_doi.get(para["doi"] or "") or por_titulo.get(norm(para["titulo"])):
                achados[par(de, para)] = dict(fonte="Semantic Scholar", frases=achou[:FRASES])
    return achados


def le(arquivo):
    return json.loads(arquivo.read_text()) if arquivo.exists() else {}


def validas(contextos, intencoes):
    """Se as frases mudaram, a intencao antiga nao vale mais."""
    return {p: i for p, i in intencoes.items() if p in contextos and i["frases"] == contextos[p]["frases"]}


def publica():
    contextos = le(CONTEXTOS)
    intencoes = validas(contextos, le(INTENCOES))
    grava_js(GERADOS / "contextos.js", CONTEXTOS={p: c | {k: intencoes[p][k] for k in ("intencao", "frase", "motivo") if p in intencoes} for p, c in contextos.items()})


def atualiza():
    grafo = json.loads(GRAFO.read_text())
    contextos = acha_contextos(grafo["nos"], grafo["citacoes"], leitura.le_leituras())
    grava(CONTEXTOS, para_json(contextos))
    publica()
    locais = sum(c["fonte"] == "texto" for c in contextos.values())
    print(f"citation sentences: {len(contextos)} of {len(grafo['citacoes'])} found, {locais} in the texts and {len(contextos) - locais} on Semantic Scholar")


def sem_intencao():
    contextos = le(CONTEXTOS)
    feitas = validas(contextos, le(INTENCOES))
    return [p for p in contextos if p not in feitas]


def pedido(pares, contextos, titulos):
    blocos = []
    for i, p in enumerate(pares, 1):
        de, para = p.split(" -> ")
        lista = "\n".join(f"({j}) {f}" for j, f in enumerate(contextos[p]["frases"], 1))
        blocos.append(f"[{i}] Citing: {titulos.get(de, de)}\nCited: {titulos.get(para, para)}\n{lista}")
    return "<citacoes>\n" + "\n\n".join(blocos) + "\n</citacoes>"


def confere(resposta, pares, contextos):
    if sorted(c["numero"] for c in resposta["citacoes"]) != list(range(1, len(pares) + 1)):
        raise RuntimeError("The answer repeated or missed citations. The earlier ones were saved; run it again.")
    for c in resposta["citacoes"]:
        if not 1 <= c["frase"] <= len(contextos[pares[c["numero"] - 1]]["frases"]):
            raise RuntimeError("The answer pointed to a sentence that does not exist. The earlier ones were saved; run it again.")


def classifica():
    fila, contextos = sem_intencao(), le(CONTEXTOS)
    if not fila:
        raise SystemExit("No citation is waiting to be classified. Nothing was sent to Claude.")
    titulos, intencoes = {chave_artigo(n): n["titulo"] for n in le_nos()}, validas(contextos, le(INTENCOES))
    for i in range(0, len(fila), POR_CHAMADA):
        pares = fila[i:i + POR_CHAMADA]
        print(f"Claude ({MODELO_PERGUNTAR}): reading {len(pares)} citations")
        r = chama_skill("classificar-citacoes", pedido(pares, contextos, titulos), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
        confere(r, pares, contextos)
        intencoes |= {pares[c["numero"] - 1]: dict(intencao=c["intencao"], frase=c["frase"], motivo=c["motivo"], frases=contextos[pares[c["numero"] - 1]]["frases"]) for c in r["citacoes"]}
        grava(INTENCOES, para_json(intencoes))  # cada chamada ja paga fica salva
        publica()
