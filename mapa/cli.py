"""Comandos do mapa de artigos."""
import argparse, json, socket, sys
from pathlib import Path

PORTA = 8765
ESPERA_DOS_ALERTAS = 1800  # segundos


def cria_leitor():
    p = argparse.ArgumentParser(prog="python3 -m mapa", description=__doc__)
    comandos = p.add_subparsers(dest="comando", required=True)
    c = comandos.add_parser("abrir", help="abre a pagina no navegador, com os botoes de acao ligados")
    c.add_argument("--porta", type=int, default=PORTA)
    c.add_argument("--sem-navegador", action="store_true", help="so mostra o endereco")
    comandos.add_parser("identificar", help="acha o DOI de cada PDF do acervo")
    comandos.add_parser("coletar", help="baixa resumos e referencias e monta o grafo")
    c = comandos.add_parser("classificar", help="classifica os resumos que faltam (usa o plano do Claude)")
    c.add_argument("--refazer", action="store_true", help="repete os resumos classificados com outra versao da skill")
    c = comandos.add_parser("agrupar", help="poe os artigos novos em temas (usa o plano do Claude)")
    c.add_argument("--refazer", action="store_true", help="cria outra divisao em temas para o acervo inteiro")
    c = comandos.add_parser("classificar-texto", help="classifica o texto completo de um artigo (usa o plano do Claude)")
    c.add_argument("doi")
    c.add_argument("arquivo", help="texto do artigo em .txt, ou - para ler da entrada")
    c = comandos.add_parser("perguntar", help="responde a uma pergunta com os resumos do acervo (usa o plano do Claude)")
    c.add_argument("pergunta", help="a pergunta entre aspas, ou - para ler da entrada")
    c = comandos.add_parser("consultar", help="responde a uma pergunta com trechos dos textos completos (usa o plano do Claude)")
    c.add_argument("pergunta", help="a pergunta entre aspas, ou - para ler da entrada")
    c.add_argument("--lidos", action="store_true", help="so nos artigos lidos ou fichados")
    comandos.add_parser("intencoes", help="diz com que intencao cada artigo cita os outros (usa o plano do Claude)")
    comandos.add_parser("comparar", help="diz o que muda nos artigos parecidos com os que voce ja leu (usa o plano do Claude)")
    comandos.add_parser("benchmarks", help="lista em que cada artigo foi avaliado (usa o plano do Claude)")
    comandos.add_parser("tendencias", help="conta os trabalhos por ano de cada termo aprovado, na OpenAlex")
    c = comandos.add_parser("vigiar", help="busca trabalhos novos pelos termos aprovados e autores seguidos")
    c.add_argument("--todos", action="store_true", help="em todos os projetos com alertas ligados; e o que o agendador usa")
    c.add_argument("--avisar", action="store_true", help="mostra um aviso na area de trabalho")
    c = comandos.add_parser("sugerir", help="sugere termos de pesquisa, que esperam a sua aprovacao (usa o plano do Claude)")
    c.add_argument("duvida", nargs="?", default="", help="uma duvida entre aspas, ou - para ler da entrada; sem ela, usa so o resumo da pesquisa")
    c = comandos.add_parser("buscar", help="busca nas bases os termos aprovados que ainda faltam")
    c.add_argument("--novidades", action="store_true", help="repete todos os termos aprovados, so entre os artigos recentes")
    c = comandos.add_parser("separar", help="separa em grupos os artigos que esperam decisao (usa o plano do Claude)")
    c.add_argument("--refazer", action="store_true", help="cria outra divisao em grupos")
    c = comandos.add_parser("confrontar", help="compara um grupo de artigos que esperam decisao com o resumo da pesquisa (usa o plano do Claude)")
    c.add_argument("grupo", help="a posicao do grupo, a partir de 0, nenhum ou novos; - para ler da entrada, que aceita tambem um DOI por linha")
    c = comandos.add_parser("explicar", help="tira uma duvida sobre um artigo aberto no leitor (usa o plano do Claude)")
    c.add_argument("pedido", help="JSON com artigo, pergunta, trecho e entorno, ou - para ler da entrada")
    comandos.add_parser("avaliar", help="compara a skill com o gabarito (usa o plano do Claude)")
    comandos.add_parser("copiar", help="faz uma copia privada dos projetos, sem os PDFs, em outra pasta")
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
        raise SystemExit("Nenhum projeto ainda. Rode python3 -m mapa abrir. Nada foi enviado ao Claude.")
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
        from mapa import citacoes, comunidades, leitura
        from mapa.classificacao import le_nos
        from mapa.config import GRAFO
        from mapa.grafo import coleta
        from mapa.matriz import grava_matriz
        from mapa.temas import grava_temas, le_divisao
        coleta()
        grava_matriz()
        grava_temas(le_nos(), le_divisao())
        leitura.mostra(leitura.atualiza())
        citacoes.atualiza()
        comunidades.publica(json.loads(GRAFO.read_text()), le_divisao())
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
    elif a.comando == "buscar":
        from mapa.busca import busca_novidades, busca_pendentes
        busca_novidades() if a.novidades else busca_pendentes()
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
