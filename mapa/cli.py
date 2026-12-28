"""Comandos do mapa de artigos."""
import argparse, sys
from pathlib import Path

PORTA = 8765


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
    c = comandos.add_parser("pesquisar", help="cria termos para uma duvida (usa o plano do Claude) e busca artigos novos nas bases")
    c.add_argument("duvida", help="a duvida entre aspas, ou - para ler da entrada")
    comandos.add_parser("novidades", help="repete as buscas ja feitas entre os artigos recentes")
    comandos.add_parser("avaliar", help="compara a skill com o gabarito (usa o plano do Claude)")
    comandos.add_parser("copiar", help="faz uma copia privada de dados/ fora do projeto")
    return p


def main():
    a = cria_leitor().parse_args()
    if a.comando == "abrir":
        from mapa.servidor import abre
        abre(a.porta, not a.sem_navegador)
    elif a.comando == "identificar":
        from mapa.acervo import identifica_acervo
        identifica_acervo()
    elif a.comando == "coletar":
        from mapa.classificacao import le_nos
        from mapa.grafo import coleta
        from mapa.matriz import grava_matriz
        from mapa.temas import grava_temas, le_divisao
        coleta()
        grava_matriz()
        grava_temas(le_nos(), le_divisao())
    elif a.comando == "classificar":
        from mapa.matriz import gera_matriz
        gera_matriz(a.refazer)
    elif a.comando == "agrupar":
        from mapa.temas import gera_temas
        gera_temas(a.refazer)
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
    elif a.comando == "pesquisar":
        from mapa.pesquisa import pesquisa
        pesquisa(sys.stdin.read() if a.duvida == "-" else a.duvida)
    elif a.comando == "novidades":
        from mapa.busca import busca_novidades
        busca_novidades()
    elif a.comando == "avaliar":
        from mapa.avaliacao import avalia
        avalia()
    elif a.comando == "copiar":
        from mapa.copia import copia_dados
        copia_dados()
