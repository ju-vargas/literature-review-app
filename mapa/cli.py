"""Comandos do mapa de artigos."""
import argparse
from pathlib import Path


def main():
    p = argparse.ArgumentParser(prog="python3 -m mapa", description=__doc__)
    comandos = p.add_subparsers(dest="comando", required=True)
    comandos.add_parser("identificar", help="acha o DOI de cada PDF do acervo")
    comandos.add_parser("coletar", help="baixa resumos e referencias e monta o grafo")
    c = comandos.add_parser("classificar", help="classifica os resumos que faltam, gera a matriz e poe os artigos novos em temas (usa o plano do Claude)")
    c.add_argument("--refazer", action="store_true", help="repete os resumos classificados com outra versao da skill")
    c.add_argument("--refazer-temas", action="store_true", help="cria outra divisao em temas para o acervo inteiro")
    c = comandos.add_parser("classificar-texto", help="classifica o texto completo de um artigo (usa o plano do Claude)")
    c.add_argument("doi")
    c.add_argument("arquivo", type=Path, help="texto do artigo em .txt")
    comandos.add_parser("avaliar", help="compara a skill com o gabarito (usa o plano do Claude)")
    comandos.add_parser("copiar", help="faz uma copia privada de dados/ fora do projeto")
    a = p.parse_args()

    if a.comando == "identificar":
        from mapa.acervo import identifica_acervo
        identifica_acervo()
    elif a.comando == "coletar":
        from mapa.grafo import coleta
        coleta()
    elif a.comando == "classificar":
        from mapa.matriz import gera_matriz
        from mapa.temas import gera_temas
        gera_matriz(a.refazer)
        gera_temas(a.refazer_temas)
    elif a.comando == "classificar-texto":
        from mapa.classificacao import classifica_texto_completo
        from mapa.config import MODELO
        from mapa.saida import para_json
        print(para_json(classifica_texto_completo(a.doi, a.arquivo.read_text(), MODELO)))
    elif a.comando == "avaliar":
        from mapa.avaliacao import avalia
        avalia()
    elif a.comando == "copiar":
        from mapa.copia import copia_dados
        copia_dados()
