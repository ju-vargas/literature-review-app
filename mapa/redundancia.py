"""Aponta artigos que podem ser extensao de outro ja lido. A suspeita e um calculo; so o Claude descreve a diferenca."""
import json, re
from pathlib import Path
from mapa import leitura
from mapa.citacoes import separa_referencias
from mapa.classificacao import achatar, chama_skill, chave_artigo, le_nos, resumo_do_texto, texto_do_resumo
from mapa.config import COMPARACOES, GERADOS, GRAFO, MODELO_PERGUNTAR
from mapa.marcas import FICHADO, LIDO, em_uso, le_marcas
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto
from mapa.versoes import sobrenomes

MINIMO, AUTORES_EM_COMUM, ESPERA = 0.3, 2, 300
COMECO, FIM = 9000, 3000  # caracteres enviados de cada artigo: introducao com contribuicoes, e conclusao
VAZIAS = set("the and for with from that this which are was were has have been can not our its their these those than then into onto over under between based using used use via per paper propose proposed show shows results also such both more most each other".split())
ESQUEMA = objeto(relacao={"enum": ["extensao", "parcial", "independente"]}, metodo={"type": "string"}, resultados={"type": "string"},
                 ler={"type": "array", "items": {"type": "string"}}, trecho={"type": "string"})


def palavras(no):
    return {p for p in re.findall(r"[a-z]{3,}", texto_do_resumo(no).lower()) if p not in VAZIAS}


def parte_comum(a, b):
    return len(a & b) / min(len(a), len(b)) if a and b else 0


def semelhanca(a, b, comuns):
    """Media entre a parte das palavras do resumo e a parte das referencias que os dois dividem."""
    referencias = comuns / min(a["nrefs"], b["nrefs"]) if a["nrefs"] and b["nrefs"] else 0
    return (parte_comum(palavras(a), palavras(b)) + min(referencias, 1)) / 2


def suspeitos(nos, comuns, conhecidos):
    """Pares (lido, novo) com autores em comum e texto e referencias parecidos, do mais ao menos parecido."""
    peso, pares = {frozenset((c["de"], c["para"])): c["peso"] for c in comuns}, []
    for novo in nos:
        for lido in nos:
            if lido is novo or chave_artigo(lido) not in conhecidos or chave_artigo(novo) in conhecidos or (novo["ano"] or 0) < (lido["ano"] or 0):
                continue
            if len(sobrenomes(novo) & sobrenomes(lido)) < AUTORES_EM_COMUM:
                continue
            nota = semelhanca(novo, lido, peso.get(frozenset((novo["id"], lido["id"])), 0))
            if nota >= MINIMO:
                pares.append(dict(lido=chave_artigo(lido), novo=chave_artigo(novo), nota=round(nota, 2)))
    return sorted(pares, key=lambda p: -p["nota"])


def do_projeto():
    if not GRAFO.exists():
        return []
    marcas, leituras, grafo = le_marcas(), leitura.le_leituras(), json.loads(GRAFO.read_text())
    conhecidos = {*marcas[LIDO], *marcas[FICHADO], *(c for c, a in leituras.items() if a["fichamento"])}
    return suspeitos(em_uso(grafo["nos"]), grafo["comuns"], conhecidos)


def le_comparacoes():
    return json.loads(COMPARACOES.read_text()) if COMPARACOES.exists() else {}


def nome(par):
    return f"{par['lido']} -> {par['novo']}"


def sem_comparacao():
    feitas = le_comparacoes()
    return [p for p in do_projeto() if nome(p) not in feitas]


def texto_para_comparar(no):
    arquivo = leitura.le_leituras().get(chave_artigo(no), {}).get("arquivo")
    if not arquivo:
        return texto_do_resumo(no)
    corpo = separa_referencias(Path(arquivo).read_text(errors="ignore"))[0].strip()
    secoes = "\n".join(re.findall(r"^#+ .+$", corpo, re.M))
    return corpo if len(corpo) <= COMECO + FIM else f"{corpo[:COMECO]}\n\n(...)\n\nSeções:\n{secoes}\n\n(...)\n\n{corpo[-FIM:]}"


def compara():
    """Uma chamada por par. O que falhar nao impede os outros."""
    fila, falhas = sem_comparacao(), 0
    if not fila:
        raise SystemExit("Nenhum artigo novo parece extensao de um que voce ja leu. Nada foi enviado ao Claude.")
    por_chave = {chave_artigo(n): n for n in le_nos()}
    for p in fila:
        lido, novo = (texto_para_comparar(por_chave[p[lado]]) for lado in ("lido", "novo"))
        print(f"Claude ({MODELO_PERGUNTAR}): comparando {por_chave[p['novo']]['curto']} com {por_chave[p['lido']]['curto']}")
        try:
            r = chama_skill("comparar-artigos", f"<lido>\n{lido}\n</lido>\n<novo>\n{novo}\n</novo>", MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
        except Exception as e:
            print("ERRO", nome(p), e)
            falhas += 1
            continue
        if achatar(r["trecho"]) not in achatar(novo):
            r["trecho"] = ""  # copia que nao existe no texto nao aparece
        grava(COMPARACOES, para_json(le_comparacoes() | {nome(p): r | dict(lido=p["lido"], novo=p["novo"], nota=p["nota"], texto=resumo_do_texto(novo))}))
        publica()
    if falhas:
        raise SystemExit(f"{falhas} de {len(fila)} comparacoes falharam; as outras foram salvas.")


def publica():
    grava_js(GERADOS / "comparacoes.js", COMPARACOES=list(le_comparacoes().values()))
