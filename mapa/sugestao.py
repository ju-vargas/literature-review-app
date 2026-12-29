"""O Claude sugere termos a partir do resumo da pesquisa e de uma duvida. Nada e buscado antes da aprovacao."""
from mapa import termos
from mapa.classificacao import chama_skill, le_nos
from mapa.config import GRAFO, MODELO_PERGUNTAR, RESUMO
from mapa.marcas import em_uso
from mapa.temas import objeto

ESPERA = 300
ESQUEMA = objeto(termos={"type": "array", "items": objeto(termo={"type": "string"}, motivo={"type": "string"})})


def pedido(duvida, resumo, nos, conhecidos):
    titulos, lista = "\n".join(n["titulo"] for n in nos), "\n".join(f"{t['termo']} ({t['estado']})" for t in conhecidos)
    return f"<duvida>\n{duvida}\n</duvida>\n<resumo>\n{resumo}\n</resumo>\n<artigos>\n{titulos}\n</artigos>\n<termos_conhecidos>\n{lista}\n</termos_conhecidos>"


def sugere(duvida=""):
    duvida, resumo = duvida.strip(), RESUMO.read_text().strip() if RESUMO.exists() else ""
    if not duvida and not resumo:
        raise SystemExit(f"Escreva uma duvida ou crie o resumo da pesquisa em {RESUMO}. Nada foi enviado ao Claude.")
    nos = em_uso(le_nos()) if GRAFO.exists() else []
    print(f"Claude ({MODELO_PERGUNTAR}): sugerindo termos de pesquisa")
    r = chama_skill("sugerir-termos", pedido(duvida, resumo, nos, termos.le_termos()), MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    quantos = termos.sugere(r["termos"], duvida)
    if not quantos:
        raise SystemExit("O Claude nao trouxe nenhum termo novo. Tente escrever a duvida com mais detalhes.")
    print(quantos, "termos esperam a sua aprovacao")
