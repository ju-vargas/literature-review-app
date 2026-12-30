"""Caminhos do projeto aberto e escolhas do programa."""
import json, os
from pathlib import Path
from mapa import projetos
from mapa.projetos import RAIZ

PROJETO = projetos.atual()
PASTA = projetos.pasta(PROJETO)
DADOS = PASTA / "dados"
BRUTO = DADOS / "bruto"
CLASSIFICACOES = DADOS / "classificacao"
ARTIGOS = DADOS / "artigos.json"
GRAFO = DADOS / "grafo.json"
TEMAS = DADOS / "temas.json"
INCLUIDOS = DADOS / "incluidos.json"  # artigos aceitos na busca, sem PDF
TERMOS = DADOS / "termos.json"
CANDIDATOS = DADOS / "candidatos.json"  # tudo o que as buscas acharam fora da base
RECUSADOS = DADOS / "recusados.json"
GRUPOS = DADOS / "grupos.json"  # como temas.json, mas dos candidatos
VERSOES = DADOS / "versoes.json"  # preprint e publicacao do mesmo trabalho
BUSCAS = DADOS / "buscas.json"  # contagens de cada busca, para o PRISMA
MARCAS = DADOS / "marcas.json"
COLUNAS = DADOS / "perguntas.json"
RESPOSTAS = DADOS / "respostas.json"
FALTAS = DADOS / "faltas.json"  # referencias citadas que a ultima coleta nao conseguiu baixar
LEITURAS = DADOS / "leituras.json"  # onde esta o texto de cada artigo
TEXTOS = DADOS / "textos"  # extraidos dos PDFs sem .md
INDICE = DADOS / "indice.sqlite"  # busca nos textos; pode ser apagado, e refeito sozinho
CONTEXTOS = DADOS / "contextos.json"  # as frases em que um artigo cita outro
INTENCOES = DADOS / "intencoes.json"
COMPARACOES = DADOS / "comparacoes.json"
CONFRONTOS = DADOS / "confrontos.json"  # cada grupo de candidatos comparado com a pesquisa
BENCHMARKS = DADOS / "benchmarks.json"
TENDENCIAS = DADOS / "tendencias.json"
METRICAS = DADOS / "metricas.json"  # citacoes por ano e notas dos veiculos
ALERTAS = DADOS / "alertas.json"
ANOTACOES = DADOS / "anotacoes.json"  # trechos grifados, respostas salvas, os grupos e as ligacoes
RESUMO = PASTA / "resumo.txt"  # vai ao Claude quando ele sugere termos ou compara um grupo com a pesquisa
GERADOS = PASTA / "pagina"  # os .js com os dados que a pagina le
ACERVO = projetos.acervo(PROJETO)
BIB = projetos.le(PROJETO)["bib"]
TITULOS = projetos.le(PROJETO)["titulos"]  # PDFs cujo nome de arquivo nao e o titulo
NOMES_LINHAS = json.loads((PASTA / "nomes_linhas.json").read_text()) if (PASTA / "nomes_linhas.json").exists() else []

PAGINA = RAIZ / "pagina"
SKILL = RAIZ / ".claude/skills/classificar-artigo/SKILL.md"
COPIAS = Path(os.environ.get("MAPA_COPIAS", Path.home() / "mapa-artigos-copias"))

MODELO = "haiku"
MODELO_TEMAS = "sonnet"  # ve o acervo inteiro, mas quase sempre em uma chamada so
MODELO_PERGUNTAR = "sonnet"
MODELOS_AVALIADOS = ("sonnet", "haiku")
