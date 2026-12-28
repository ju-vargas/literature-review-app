# Mapa de artigos

Abra `pagina/index.html` no navegador (funciona sem internet).

## Visualizações

- **Citações** e **Referências em comum**: grafos livres; dá para arrastar os artigos.
- **Linha do tempo**: um ano por linha. A linha grossa é o caminho principal (*main path*, peso SPC): a rota de citações mais percorrida, boa como ordem de leitura. Só vê o que está no acervo e não prova que os outros artigos são dispensáveis.
- **Vizinhanças**: um quadro por artigo, com quem ele cita e quem o cita. As posições são as mesmas em todos.
- **Matriz**: as perguntas respondidas por artigo.

Em **Cores**, escolha entre:

- **Temas**: o assunto de cada artigo. O app cria a divisão com IA, pelos títulos e resumos; as suas pastas não contam. Artigo novo entra em um tema existente e os antigos não mudam de lugar. Para mudar um nome, edite `dados/temas.json` e rode `classificar`.
- **Linhas de pesquisa**: grupos de artigos que citam as mesmas fontes. Eles mostram quem segue quem, não o assunto, e a divisão é aproximada. Para mudar os nomes, edite `mapa/nomes_linhas.json` e rode `coletar`; cada nome acompanha o grupo do artigo indicado pelo DOI.

## Atualizar

Requer Python 3.12 ou mais novo, com `requests`. Depois de incluir PDFs em `TCC/referencias/` (tanto faz a subpasta, menos `_duplicatas`, que é ignorada):

1. `python3 -m mapa identificar`: acha o DOI de cada PDF e confere o título na Crossref.
2. `python3 -m mapa coletar`: baixa resumos e referências e gera `pagina/dados.js`.
3. `python3 -m mapa classificar`: classifica os resumos novos com a skill `/classificar-artigo` (Haiku, pelo plano do Claude) e gera `pagina/matriz.js`. Também põe os artigos novos em temas (Sonnet) e gera `pagina/temas.js`.

Outros comandos:

- `python3 -m mapa classificar --refazer`: repete os resumos classificados com outra versão da skill.
- `python3 -m mapa classificar --refazer-temas`: cria outra divisão em temas para o acervo inteiro. Útil quando muitos artigos ficam em "Ainda sem tema".
- `python3 -m mapa classificar-texto <doi> <arquivo.txt>`: classifica um texto completo. Rode `classificar` depois para atualizar a página.
- `python3 -m mapa avaliar`: compara a skill com um gabarito.
- `python3 -m mapa copiar`: guarda uma cópia conferida de `dados/` em `~/mapa-artigos-copias/` (mude com `MAPA_COPIAS`). Para restaurar, extraia o `.tar.gz` na raiz do projeto.
- `python3 -m unittest -b`: roda os testes, sem internet e sem gastar o plano.

Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`. Para atualizar resumos e contagens de citação, apague `dados/bruto/` e colete de novo.

## Organização

Diagramas em [docs/arquitetura.md](docs/arquitetura.md).

- `mapa/config.py`: caminhos, modelo e exceções. O acervo pode ficar em outra pasta: defina `MAPA_ACERVO`.
- `mapa/perguntas.json`: as perguntas da matriz e a resposta do TCC para cada uma. Ao mudar uma pergunta, mude também o `SKILL.md` e o gabarito em `mapa/avaliacao.py`; os testes acusam se os nomes não baterem.
- `mapa/acervo.py`, `fontes.py`, `grafo.py`, `caminho.py`, `linhas.py`, `classificacao.py`, `matriz.py`, `temas.py`: uma etapa cada.
- `pagina/js/`: código da página. `pagina/dados.js`, `pagina/matriz.js` e `pagina/temas.js` são gerados.

O nome do PDF precisa ser o título do artigo; exceções ficam em `TITULOS`, no `mapa/config.py`.

## Privacidade

Só títulos e DOIs são enviados às bases (OpenAlex, Semantic Scholar e Crossref). Os resumos vão ao Claude; os PDFs, não. O `classificar-texto` envia o texto que você indicar.
Os resumos podem ser das editoras: não publique a página nem a pasta `dados/`.
