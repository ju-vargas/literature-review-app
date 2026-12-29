"""Tira uma duvida pontual sobre o artigo aberto no leitor. A resposta volta para a pagina e nao fica salva."""
import json
from pathlib import Path
from mapa import leitura
from mapa.citacoes import separa_referencias
from mapa.classificacao import chama_skill, chave_artigo, le_nos, texto_do_resumo
from mapa.config import MODELO_PERGUNTAR
from mapa.tarefas import RESULTADO
from mapa.temas import objeto

ESPERA = 300
PERGUNTA, TRECHO, ENTORNO, ARTIGO = 2000, 10_000, 4000, 60_000  # em caracteres
ESQUEMA = objeto(resposta={"type": "string"}, limites={"type": "string"})


def le_pedido(entrada, nos):
    """(artigo, pergunta, trecho, entorno). O trecho e o entorno podem ser vazios."""
    try:
        pedido = json.loads(entrada)
    except ValueError:
        pedido = None
    if not isinstance(pedido, dict) or not all(isinstance(v, str) for v in pedido.values()):
        raise ValueError("Pedido inválido.")
    no = next((n for n in nos if chave_artigo(n) == pedido.get("artigo")), None)
    pergunta, trecho, entorno = (pedido.get(c, "").strip() for c in ("pergunta", "trecho", "entorno"))
    if not no:
        raise ValueError("Artigo fora da pesquisa.")
    if not pergunta:
        raise ValueError("Escreva uma pergunta.")
    for texto, limite, nome in ((pergunta, PERGUNTA, "A pergunta"), (trecho, TRECHO, "O trecho"), (entorno, ENTORNO, "O texto em volta")):
        if len(texto) > limite:
            raise ValueError(f"{nome} passou do limite de {limite} caracteres.")
    return no, pergunta, trecho, entorno


def texto_do_artigo(no):
    """(texto sem as referencias, se foi cortado)."""
    arquivo = leitura.le_leituras().get(chave_artigo(no), {}).get("arquivo")
    if not arquivo or not Path(arquivo).is_file():
        raise ValueError("Este artigo não tem texto extraído. Selecione um trecho no PDF.")
    texto = separa_referencias(Path(arquivo).read_text(errors="ignore"))[0].strip()
    return texto[:ARTIGO], len(texto) > ARTIGO


def explica(entrada):
    try:
        no, pergunta, trecho, entorno = le_pedido(entrada, le_nos())
        texto, cortado = ("", False) if trecho else texto_do_artigo(no)
    except ValueError as e:
        raise SystemExit(f"{e} Nada foi enviado ao Claude.")
    material = f"<trecho>\n{trecho}\n</trecho>\n<entorno>\n{entorno}\n</entorno>" if trecho else f"<texto>\n{texto}\n</texto>"
    print(f"Claude ({MODELO_PERGUNTAR}): lendo {'o trecho selecionado' if trecho else 'o texto do artigo'}")
    r = chama_skill("explicar-trecho", f"<pergunta>\n{pergunta}\n</pergunta>\n<artigo>\n{texto_do_resumo(no)}\n</artigo>\n{material}", MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    if not r["resposta"].strip():
        raise SystemExit("O Claude não respondeu. Tente escrever a pergunta de outro jeito.")
    print(RESULTADO + json.dumps(dict(resposta=r["resposta"].strip(), limites=r["limites"].strip(), modelo=MODELO_PERGUNTAR, cortado=cortado), ensure_ascii=False))
