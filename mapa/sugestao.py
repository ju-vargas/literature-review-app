"""O Claude sugere termos de busca e colunas da matriz. Nada e buscado nem perguntado aos artigos antes da aprovacao."""
from mapa import colunas, termos
from mapa.classificacao import chama_skill, le_nos, texto_do_resumo
from mapa.config import GRAFO, MODELO_PERGUNTAR, RESUMO
from mapa.marcas import em_uso
from mapa.matriz import publica_matriz
from mapa.temas import objeto

ESPERA = 300
ESQUEMA = objeto(termos={"type": "array", "items": objeto(termo={"type": "string"}, motivo={"type": "string"})})
ESQUEMA_DAS_COLUNAS = objeto(colunas={"type": "array", "items": objeto(nome={"type": "string"}, texto={"type": "string"}, motivo={"type": "string"})})


def pedido(duvida, resumo, nos, conhecidos):
    titulos, lista = "\n".join(n["titulo"] for n in nos), "\n".join(f"{t['termo']} ({t['estado']})" for t in conhecidos)
    return f"<duvida>\n{duvida}\n</duvida>\n<resumo>\n{resumo}\n</resumo>\n<artigos>\n{titulos}\n</artigos>\n<termos_conhecidos>\n{lista}\n</termos_conhecidos>"


def le_resumo():
    return RESUMO.read_text().strip() if RESUMO.exists() else ""


def sugere(duvida=""):
    duvida, resumo = duvida.strip(), le_resumo()
    if not duvida and not resumo:
        raise SystemExit(f"Write a question or create the research summary in {RESUMO}. Nothing was sent to Claude.")
    nos = em_uso(le_nos()) if GRAFO.exists() else []
    print(f"Claude ({MODELO_PERGUNTAR}): suggesting search terms")
    r = chama_skill("sugerir-termos", pedido(duvida, resumo, nos, termos.le_termos()), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    quantos = termos.sugere(r["termos"], duvida)
    if not quantos:
        raise SystemExit("Claude did not suggest any new term. Try writing the question in more detail.")
    print(quantos, "terms are waiting for your approval")


def estado_da_coluna(coluna):
    return "in the matrix" if coluna["ativa"] else "waiting for approval" if coluna.get("sugerida") else "removed"


def pedido_de_colunas(resumo, nos, conhecidas):
    lista = "\n".join(f"- {c['nome']} ({estado_da_coluna(c)}): {c['texto']}" for c in conhecidas)
    artigos = "\n\n".join(f"[{i}] {texto_do_resumo(n).strip()}" for i, n in enumerate(nos, 1))
    return f"<resumo>\n{resumo}\n</resumo>\n<colunas>\n{lista}\n</colunas>\n<artigos>\n{artigos}\n</artigos>"


def sugere_colunas():
    nos = em_uso(le_nos()) if GRAFO.exists() else []
    if not nos:
        raise SystemExit("The project has no articles in use to compare. Nothing was sent to Claude.")
    print(f"Claude ({MODELO_PERGUNTAR}): suggesting matrix columns from {len(nos)} articles")
    r = chama_skill("sugerir-colunas", pedido_de_colunas(le_resumo(), nos, colunas.le_colunas()), MODELO_PERGUNTAR, ESQUEMA_DAS_COLUNAS, ESPERA)["structured_output"]
    quantas = colunas.sugere(r["colunas"])
    if not quantas:
        raise SystemExit("Claude did not suggest any new column.")
    publica_matriz()
    print(quantas, "columns are waiting for your approval, in Edit columns")
