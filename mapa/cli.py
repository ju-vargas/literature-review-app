"""Command line of the literature review app."""
import argparse, json, socket, sys
from pathlib import Path

PORTA = 8765
ESPERA_DOS_ALERTAS = 1800  # segundos


def cria_leitor():
    p = argparse.ArgumentParser(prog="python3 -m mapa", description=__doc__)
    comandos = p.add_subparsers(dest="comando", required=True)
    c = comandos.add_parser("abrir", help="opens the page in the browser, with the action buttons enabled")
    c.add_argument("--porta", type=int, default=PORTA)
    c.add_argument("--sem-navegador", action="store_true", help="only shows the address")
    comandos.add_parser("identificar", help="finds the DOI of each PDF in the collection")
    comandos.add_parser("coletar", help="downloads abstracts and references and builds the graph")
    c = comandos.add_parser("classificar", help="classifies the remaining abstracts (uses your Claude plan)")
    c.add_argument("--refazer", action="store_true", help="repeats the abstracts classified with another version of the skill")
    c = comandos.add_parser("agrupar", help="sorts new articles into topics (uses your Claude plan)")
    c.add_argument("--refazer", action="store_true", help="creates a new set of topics for the whole collection")
    c = comandos.add_parser("classificar-texto", help="classifies the full text of an article (uses your Claude plan)")
    c.add_argument("doi")
    c.add_argument("arquivo", help="article text as .txt, or - to read from standard input")
    c = comandos.add_parser("perguntar", help="answers a question using the abstracts in the collection (uses your Claude plan)")
    c.add_argument("pergunta", help="the question in quotes, or - to read from standard input")
    c = comandos.add_parser("consultar", help="answers a question using excerpts from the full texts (uses your Claude plan)")
    c.add_argument("pergunta", help="the question in quotes, or - to read from standard input")
    c.add_argument("--lidos", action="store_true", help="only in the articles read or with notes")
    comandos.add_parser("intencoes", help="tells why each article cites the others (uses your Claude plan)")
    comandos.add_parser("comparar", help="tells what changes in articles similar to the ones you have read (uses your Claude plan)")
    comandos.add_parser("benchmarks", help="lists what each article was evaluated on (uses your Claude plan)")
    comandos.add_parser("tendencias", help="counts the works per year for each approved term, on OpenAlex")
    comandos.add_parser("metricas", help="updates the citations per year and the venue scores, on OpenAlex")
    c = comandos.add_parser("vigiar", help="searches for new works by the approved terms and followed authors")
    c.add_argument("--todos", action="store_true", help="in all the projects with alerts on; this is what the scheduler uses")
    c.add_argument("--avisar", action="store_true", help="shows a desktop notification")
    c = comandos.add_parser("sugerir", help="suggests search terms, which wait for your approval (uses your Claude plan)")
    c.add_argument("duvida", nargs="?", default="", help="a question in quotes, or - to read from standard input; without it, uses only the research summary")
    comandos.add_parser("sugerir-colunas", help="suggests matrix columns, which wait for your approval (uses your Claude plan)")
    c = comandos.add_parser("buscar", help="searches the databases for the approved terms still missing")
    c.add_argument("--quantos", default="", help="keeps only this many articles for each term, from 1 to 100, counting the databases together")
    c.add_argument("--ordem", default="", choices=("", "proximos", "citados", "por_ano"), help="how to choose them: proximos (closest to the term), citados (most cited among the closest) or por_ano (most cited per year among the closest)")
    c.add_argument("--minimo", default="", help="leaves out the articles with fewer citations than this")
    c = c.add_mutually_exclusive_group()
    c.add_argument("--pedido", help="JSON with periodo, quantos, ordem and minimo, or - to read from standard input")
    c.add_argument("--periodo", default="", help="repeats all the approved terms, only among articles from these years: 2018-2022, 2018- or, with an equals sign, --periodo=-2022; - reads from standard input, and an empty one searches all years")
    c.add_argument("--novidades", action="store_true", help="repeats all the approved terms, only among recent articles")
    c = comandos.add_parser("separar", help="sorts the articles waiting to be screened into groups (uses your Claude plan)")
    c.add_argument("--refazer", action="store_true", help="creates a new set of groups")
    c = comandos.add_parser("confrontar", help="compares a group of articles waiting to be screened with the research summary (uses your Claude plan)")
    c.add_argument("grupo", help="the position of the group, starting at 0, nenhum (no group fits) or novos (no group yet); - to read from standard input, which also accepts one DOI per line")
    c = comandos.add_parser("explicar", help="answers a question about an article open in the reader (uses your Claude plan)")
    c.add_argument("pedido", help="JSON with artigo, pergunta, trecho and entorno, or - to read from standard input")
    comandos.add_parser("avaliar", help="compares the skill with the answer key (uses your Claude plan)")
    comandos.add_parser("copiar", help="makes a private copy of the projects, without the PDFs, in another folder")
    return p


def porta_livre(porta):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", porta))
        except OSError:
            return False
    return True


def main():
    a = cria_leitor().parse_args()
    from mapa import projetos
    if a.comando == "abrir":
        if porta_livre(a.porta):  # se nao, a pagina antiga ainda pode estar usando os dados
            projetos.migra()
    elif projetos.atual() == projetos.SEM_PROJETO:
        raise SystemExit("No projects yet. Run python3 -m mapa abrir. Nothing was sent to Claude.")
    if a.comando == "abrir":
        from mapa.servidor import abre
        abre(a.porta, not a.sem_navegador)
    elif a.comando == "vigiar" and a.todos:
        from mapa.alertas import vigia_todos
        vigia_todos()
    else:
        from mapa.trava import EmUso, travado
        try:
            with travado(ESPERA_DOS_ALERTAS if a.comando == "vigiar" else 0):
                roda(a)
        except EmUso as e:
            raise SystemExit(str(e))


def roda(a):
    if a.comando == "identificar":
        from mapa.acervo import identifica_acervo
        identifica_acervo()
    elif a.comando == "coletar":
        from mapa import citacoes, comunidades, leitura, metricas
        from mapa.classificacao import le_nos
        from mapa.config import GRAFO
        from mapa.grafo import coleta
        from mapa.matriz import grava_matriz
        from mapa.temas import grava_temas, le_divisao
        aviso = coleta()
        grava_matriz()
        grava_temas(le_nos(), le_divisao())
        leitura.mostra(leitura.atualiza())
        citacoes.atualiza()
        metricas.publica()
        comunidades.publica(json.loads(GRAFO.read_text()), le_divisao())
        if aviso:
            raise SystemExit(f"The articles are in the bibliography, but some cited references are missing. To complete them later, use Download the missing data, in Search articles, Decisions. {aviso}")
    elif a.comando == "classificar":
        from mapa.matriz import gera_matriz
        gera_matriz(a.refazer)
    elif a.comando == "agrupar":
        from mapa import comunidades
        from mapa.config import GRAFO
        from mapa.temas import gera_temas, le_divisao
        gera_temas(a.refazer)
        comunidades.publica(json.loads(GRAFO.read_text()), le_divisao())
    elif a.comando == "classificar-texto":
        from mapa.classificacao import classifica_texto_completo
        from mapa.config import MODELO
        from mapa.matriz import grava_matriz
        from mapa.saida import para_json
        texto = sys.stdin.read() if a.arquivo == "-" else Path(a.arquivo).read_text()
        print(para_json(classifica_texto_completo(a.doi, texto, MODELO)["respostas"]))
        grava_matriz()
    elif a.comando == "perguntar":
        from mapa.pergunta import responde
        from mapa.saida import para_json
        print(para_json(responde(sys.stdin.read() if a.pergunta == "-" else a.pergunta)))
    elif a.comando == "consultar":
        from mapa.saida import para_json
        from mapa.trechos import consulta
        print(para_json(consulta(sys.stdin.read() if a.pergunta == "-" else a.pergunta, a.lidos)))
    elif a.comando == "intencoes":
        from mapa.citacoes import classifica
        classifica()
    elif a.comando == "benchmarks":
        from mapa.benchmarks import extrai
        extrai()
    elif a.comando == "tendencias":
        from mapa.tendencias import coleta
        coleta()
    elif a.comando == "metricas":
        from mapa.metricas import atualiza
        atualiza()
    elif a.comando == "vigiar":
        from mapa.alertas import avisa, vigia
        novos = vigia()
        if a.avisar:
            avisa(novos)
    elif a.comando == "comparar":
        from mapa.redundancia import compara
        compara()
    elif a.comando == "sugerir":
        from mapa.sugestao import sugere
        sugere(sys.stdin.read() if a.duvida == "-" else a.duvida)
    elif a.comando == "sugerir-colunas":
        from mapa.sugestao import sugere_colunas
        sugere_colunas()
    elif a.comando == "buscar":
        from mapa.busca import busca_no_periodo, busca_novidades, le_criterio, le_pedido
        try:
            if a.novidades and (a.quantos or a.ordem or a.minimo):
                raise ValueError("--novidades does not accept --quantos, --ordem or --minimo.")
            if a.novidades:
                busca_novidades()
            elif a.pedido is not None:
                busca_no_periodo(*le_pedido(sys.stdin.read() if a.pedido == "-" else a.pedido))
            else:
                busca_no_periodo(sys.stdin.read() if a.periodo == "-" else a.periodo, le_criterio(a.quantos, a.ordem, a.minimo))
        except ValueError as e:
            raise SystemExit(str(e))
    elif a.comando == "separar":
        from mapa.grupos import separa
        separa(a.refazer)
    elif a.comando == "confrontar":
        from mapa.confronto import confronta
        confronta(sys.stdin.read() if a.grupo == "-" else a.grupo)
    elif a.comando == "explicar":
        from mapa.explicacao import explica
        explica(sys.stdin.read() if a.pedido == "-" else a.pedido)
    elif a.comando == "avaliar":
        from mapa.avaliacao import avalia
        avalia()
    elif a.comando == "copiar":
        from mapa.copia import copia_dados
        copia_dados()
