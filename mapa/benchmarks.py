"""Em que plataforma, cenario e contra quais algoritmos cada artigo foi avaliado. O Claude le so os trechos sobre avaliacao."""
import json
from contextlib import closing
from mapa import leitura
from mapa.classificacao import achatar, chama_skill, chave_artigo, le_nos, resumo_do_texto
from mapa.config import BENCHMARKS, GERADOS, MODELO_PERGUNTAR
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto
from mapa.trechos import abre_indice, com_texto

TIPOS = ["plataforma", "cenario", "comparado"]
SINAIS = ["simulation results", "numerical results", "experimental results", "implementation results", "synthesis results", "simulation setup", "experimental setup", "evaluated on", "implemented on",
          "compared with", "comparison", "baseline", "benchmark", "outperforms", "dataset", "channel model", "platform", "testbed", "FPGA", "GPU", "ASIC", "CMOS"]
POR_ARTIGO, POR_CHAMADA, ESPERA = 6, 3, 300
ESQUEMA = objeto(artigos={"type": "array", "items": objeto(numero={"type": "integer"}, itens={"type": "array", "items": objeto(
    tipo={"enum": TIPOS}, nome={"type": "string"}, copia={"type": "string"})})})


def le_benchmarks():
    return json.loads(BENCHMARKS.read_text()) if BENCHMARKS.exists() else {}


def chamadas(quantos):
    return -(-quantos // POR_CHAMADA)


def por_ler(nos):
    feitos = le_benchmarks()
    return [n for n in com_texto(nos) if chave_artigo(n) not in feitos]


def trechos_do_artigo(con, chave):
    consulta = " OR ".join(f'"{s}"' for s in SINAIS)
    return [t for t, in con.execute("SELECT texto FROM trechos WHERE trechos MATCH ? AND chave = ? ORDER BY bm25(trechos) LIMIT ?", (consulta, chave, POR_ARTIGO))]


def confere(resposta, textos, conhecidos):
    """Devolve os itens de cada artigo, so com copias que existem, e com um nome so para cada coisa."""
    if sorted(a["numero"] for a in resposta["artigos"]) != list(range(1, len(textos) + 1)):
        raise RuntimeError("The answer repeated or missed articles. The earlier ones were saved; run it again.")
    limpos = [None] * len(textos)
    for a in resposta["artigos"]:
        itens, base = {}, achatar(textos[a["numero"] - 1])
        for i in a["itens"]:
            nome, copia = " ".join(i["nome"].split()), achatar(i["copia"])
            if nome and copia and copia in base:
                nome = conhecidos.setdefault((i["tipo"], achatar(nome)), nome)
                itens.setdefault((i["tipo"], nome), dict(tipo=i["tipo"], nome=nome, copia=i["copia"]))
        limpos[a["numero"] - 1] = list(itens.values())
    return limpos


def extrai():
    leitura.atualiza()
    fila, salvos = por_ler(le_nos()), le_benchmarks()
    if not fila:
        raise SystemExit("All the articles with text have already been read. Nothing was sent to Claude.")
    conhecidos = {(i["tipo"], achatar(i["nome"])): i["nome"] for a in salvos.values() for i in a["itens"]}
    with closing(abre_indice(leitura.le_leituras())) as con:
        textos = {chave_artigo(n): "\n\n".join(trechos_do_artigo(con, chave_artigo(n))) for n in fila}
    for i in range(0, len(fila), POR_CHAMADA):
        chaves = [chave_artigo(n) for n in fila[i:i + POR_CHAMADA]]
        print(f"Claude ({MODELO_PERGUNTAR}): reading the evaluation in {', '.join(n['curto'] for n in fila[i:i + POR_CHAMADA])}")
        nomes = "\n".join(f"{tipo}: {nome}" for (tipo, _), nome in conhecidos.items())
        artigos = "\n\n".join(f"[{j}]\n{textos[c] or '(no excerpts about evaluation)'}" for j, c in enumerate(chaves, 1))
        r = chama_skill("extrair-benchmarks", f"<nomes>\n{nomes}\n</nomes>\n<artigos>\n{artigos}\n</artigos>", MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
        for chave, itens in zip(chaves, confere(r, [textos[c] for c in chaves], conhecidos)):
            salvos[chave] = dict(texto=resumo_do_texto(textos[chave]), itens=itens)
        grava(BENCHMARKS, para_json(salvos))  # cada chamada ja paga fica salva
        publica()


def publica():
    grava_js(GERADOS / "benchmarks.js", BENCHMARKS={c: a["itens"] for c, a in le_benchmarks().items()})
