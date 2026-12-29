"""Responde as perguntas que faltam e gera pagina/matriz.js. O que ja foi respondido nao gasta de novo."""
from collections import Counter
from mapa.classificacao import Leitura, chave_artigo, classifica_varios, le_nos, le_salvo, texto_do_resumo, tokens, versao
from mapa.colunas import ativas, le_colunas
from mapa.config import MODELO, GERADOS
from mapa.marcas import em_uso
from mapa.saida import grava_js


def classifica_resumos(nos, refazer):
    """Devolve quantos artigos falharam."""
    com_resumo = [n for n in nos if n["resumo"]]
    print("no abstract:", [n["curto"] for n in nos if not n["resumo"]])
    leituras = [Leitura(chave_artigo(n), "resumo", texto_do_resumo(n), MODELO) for n in com_resumo]
    falhas = total = 0
    for n, r in zip(com_resumo, classifica_varios(leituras, em_paralelo=2, refazer=refazer)):
        if isinstance(r, Exception):
            print("ERROR", n["curto"], r)
            falhas += 1
            continue
        if r["problemas"]:
            print("CHECK", n["curto"], r["problemas"])
        total += tokens(r)
    print(total, "tokens for the abstracts (including the ones already done)")
    return falhas


def junta(resumo, completo, perguntas):
    """Resposta do texto completo vale mais que a do resumo. Cada uma diz de onde veio."""
    lidos, respostas, problemas = [r for r in (resumo, completo) if r], {}, {}
    for r in lidos:
        for p in perguntas:
            if p["id"] in r["respostas"]:
                respostas[p["id"]] = r["respostas"][p["id"]] | dict(tipo=r["tipo"], antiga=r["versoes"].get(p["id"]) != versao(p))
                problemas[p["id"]] = [e for e in r["problemas"] if e.startswith(p["id"] + ":")]
    return dict(tipo=lidos[-1]["tipo"], modelo=lidos[-1]["modelo"], respostas=respostas, problemas=sum(problemas.values(), [])) if lidos else None


def publica_matriz():
    """Monta a matriz so com o que ja foi respondido; nunca chama o Claude."""
    perguntas, matriz = ativas(), {}
    for n in le_nos():
        chave = chave_artigo(n)
        linha = junta(le_salvo(chave, "resumo", MODELO) if n["resumo"] else None, le_salvo(chave, "completo", MODELO), perguntas)
        if linha:
            matriz[chave] = linha
    grava_js(GERADOS / "matriz.js", MATRIZ=matriz, PERGUNTAS=perguntas, COLUNAS=le_colunas())
    return matriz, perguntas


def grava_matriz():
    matriz, perguntas = publica_matriz()
    antigas = sum(r["antiga"] for linha in matriz.values() for r in linha["respostas"].values())
    if antigas:
        print(f"WARNING: {antigas} answers came from another version of the skill; use classificar --refazer to repeat the ones from abstracts")
    print(len(matriz), "articles in the matrix")
    for p in perguntas:
        print(f"{p['nome'][:24]:24}", dict(Counter(linha["respostas"].get(p["id"], {}).get("resposta", "falta") for linha in matriz.values())))


def gera_matriz(refazer=False):
    falhas = classifica_resumos(em_uso(le_nos()), refazer)
    grava_matriz()
    if falhas:
        raise SystemExit(f"{falhas} articles failed; the others were saved. Run it again to complete them.")
