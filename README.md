# Mapa de artigos

Abra `pagina/index.html` no navegador (funciona sem internet).

Para atualizar depois de incluir PDFs em `TCC/referencias/<tema>/`:

1. `python3 dois.py`: acha o DOI de cada PDF e confere o título na Crossref.
2. Apague `dados/bruto/` se a lista de artigos mudou.
3. `python3 coleta.py`: baixa resumos e referências e gera `pagina/dados.js`.

4. `python3 lote.py`: classifica os resumos novos com a skill `/classificar-artigo` (Haiku, pelo plano do Claude) e gera `pagina/matriz.js`.

`python3 testar.py` compara a skill com um gabarito.
Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`.

O nome do PDF precisa ser o título do artigo; exceções ficam em `TITULOS`, no `dois.py`.
Só títulos e DOIs são enviados às bases (OpenAlex, Semantic Scholar e Crossref). Os resumos vão ao Claude; os PDFs, não.
Os resumos podem ser das editoras: não publique a página.
