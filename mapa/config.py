"""Caminhos e escolhas do projeto."""
import json, os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
BRUTO = DADOS / "bruto"
CLASSIFICACOES = DADOS / "classificacao"
ARTIGOS = DADOS / "artigos.json"
GRAFO = DADOS / "grafo.json"
TEMAS = DADOS / "temas.json"
INCLUIDOS = DADOS / "incluidos.json"  # artigos vindos da busca, sem PDF
MARCAS = DADOS / "marcas.json"
PESQUISAS = DADOS / "pesquisas.json"
BUSCAS = DADOS / "buscas.json"
COLUNAS = DADOS / "perguntas.json"
RESPOSTAS = DADOS / "respostas.json"
PAGINA = RAIZ / "pagina"
SKILL = RAIZ / ".claude/skills/classificar-artigo/SKILL.md"

ACERVO = Path(os.environ.get("MAPA_ACERVO", RAIZ.parent / "TCC/referencias"))
BIB_DO_TCC = ACERVO.parent / "TG2_-__ECP_UFRGS/biblio.bib"
COPIAS = Path(os.environ.get("MAPA_COPIAS", Path.home() / "mapa-artigos-copias"))
# PDFs cujo nome de arquivo nao e o titulo
TITULOS = {"ole1a.pdf": "A well-conditioned estimator for large-dimensional covariance matrices"}

MODELO = "haiku"
MODELO_TEMAS = "sonnet"  # ve o acervo inteiro, mas quase sempre em uma chamada so
MODELO_PERGUNTAR = "sonnet"
MODELOS_AVALIADOS = ("sonnet", "haiku")
NOMES_LINHAS = json.loads((Path(__file__).parent / "nomes_linhas.json").read_text())
