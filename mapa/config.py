"""Caminhos e escolhas do projeto."""
import json, os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
BRUTO = DADOS / "bruto"
CLASSIFICACOES = DADOS / "classificacao"
ARTIGOS = DADOS / "artigos.json"
GRAFO = DADOS / "grafo.json"
PAGINA = RAIZ / "pagina"
SKILL = RAIZ / ".claude/skills/classificar-artigo/SKILL.md"

ACERVO = Path(os.environ.get("MAPA_ACERVO", RAIZ.parent / "TCC/referencias"))
BIB_DO_TCC = ACERVO.parent / "TG2_-__ECP_UFRGS/biblio.bib"
COPIAS = Path(os.environ.get("MAPA_COPIAS", Path.home() / "mapa-artigos-copias"))
# PDFs cujo nome de arquivo nao e o titulo, ou que estao fora da pasta do tema
TITULOS = {"ole1a.pdf": "A well-conditioned estimator for large-dimensional covariance matrices"}
TEMAS = {"ole1a.pdf": "noise covariance estimation"}

MODELO = "haiku"
PERGUNTAS = json.loads((Path(__file__).parent / "perguntas.json").read_text())
NOMES_LINHAS = json.loads((Path(__file__).parent / "nomes_linhas.json").read_text())
IDS_PERGUNTAS = [p["id"] for p in PERGUNTAS]
