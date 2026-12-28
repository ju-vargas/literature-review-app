# Pesquisa bibliográfica

```
python3 -m mapa abrir
```

Abre a página no navegador com os botões ligados. Deixe o terminal aberto; Ctrl+C encerra. Requer Python 3.12 ou mais novo, com `requests`.

Também dá para abrir `pagina/index.html` direto do disco, sem internet: tudo aparece, mas os botões ficam desligados.

## Visualizações

- **Início**: os números da pesquisa, as suas dúvidas e a busca de artigos novos.
- **Artigos**: a lista completa. Em cada artigo, marque se vai **usar**, se **já leu** e se ele entra no CSV.
- **Citações** e **Referências em comum**: grafos com cada grupo em uma área própria. Desmarque **Separar os grupos** para ver o grafo livre. Dá para arrastar os artigos.
- **Linha do tempo**: um ano por linha e um grupo por coluna. A linha preta numerada é o caminho principal (*main path*, peso SPC): a rota de citações mais percorrida, boa como ordem de leitura. Só vê o que está na pesquisa e não prova que os outros artigos são dispensáveis. Clique em um artigo para ver só as citações dele.
- **Vizinhanças**: um quadro por artigo, com quem ele cita e quem o cita. As posições são as mesmas em todos.
- **Matriz**: cada coluna é uma pergunta de sim ou não, respondida para cada artigo. **Editar colunas** adiciona e tira colunas.

Tirar um artigo de **Usar** não apaga nada: ele continua na pesquisa, apagado nas outras vistas, e deixa de ir ao Claude em perguntas, matriz e assuntos. As contas dos gráficos (grupos, caminho principal) ainda contam com ele. As marcas também estão na ficha.

O **CSV** traz título, autores, ano, veículo, DOI, `\cite{...}`, entrada BibTeX, uso, leitura, assunto e as respostas da matriz. Se o artigo já está em um dos seus `.bib`, com DOI, a chave é a mesma de lá; os outros ganham uma chave nova, então copie também a entrada BibTeX.

Arraste as bordas do menu e da ficha para mudar a largura deles; dois cliques na borda voltam ao padrão.

Em **Agrupar por**, escolha como juntar os artigos. As duas opções respondem a perguntas diferentes:

- **Assunto**: *do que o artigo trata?* O Claude separa pelos títulos e resumos; as suas pastas não contam. Artigo novo entra em um assunto existente e os antigos não mudam de lugar. Para mudar um nome, edite `dados/temas.json` e use **Atualizar artigos**.
- **Fontes em comum**: *em que trabalhos ele se apoia?* Junta artigos que citam as mesmas referências, mesmo que tratem de assuntos diferentes. É um cálculo, sem IA, e a divisão é aproximada. Para mudar os nomes, edite `mapa/nomes_linhas.json` e use **Atualizar artigos**; cada nome acompanha o grupo do artigo indicado pelo DOI.

No código, "assunto" aparece como `temas` e "fontes em comum" como `linhas`.

## Ações

**Botões verdes usam o Claude** e gastam o plano da sua conta. Antes de rodar, uma janela mostra o modelo, quantas chamadas serão feitas e o que será enviado. Enquanto o Claude trabalha, uma faixa verde fica no topo, com o botão de cancelar. Nenhum outro botão chama o Claude.

- **Perguntar aos meus artigos**, no Início (`perguntar "..."`): lê os títulos e resumos dos artigos em uso, responde, aponta os artigos que sustentam cada parte e diz quais ler por inteiro (Sonnet). Não lê os PDFs.
- **Procurar artigos novos**, no Início (`pesquisar "..."`): o Claude transforma a dúvida em 3 a 5 termos de pesquisa (Sonnet, uma chamada) e o programa busca cada termo nas bases. Os termos, o motivo de cada um e os artigos encontrados ficam guardados.
- **Preencher a matriz**, na Matriz, quando faltar resposta (`classificar`): responde só ao que falta, uma chamada por artigo (Haiku). Uma coluna nova pede uma chamada para cada artigo com resumo.
- **Separar artigos novos por assunto**, nos gráficos, quando houver algum (`agrupar`): encaixa os novos nos assuntos atuais (Sonnet).
- **Refazer respostas antigas**, na Matriz, em Refazer (`classificar --refazer`): repete as que vieram de outra versão da skill.
- **Refazer todos os assuntos**, nos gráficos, em Refazer (`agrupar --refazer`): cria outra divisão para todos os artigos. Útil quando muitos artigos ficam em "Ainda sem assunto".
- **Avaliar a skill**, na Matriz, em Refazer (`avaliar`): compara a versão atual com um gabarito. O resultado aparece em "Ver mensagens".
- **Classificar o texto completo**, na ficha do artigo (`classificar-texto <doi> <arquivo.txt>`).

**Botões brancos não usam o Claude:**

- **Atualizar artigos**, no Início (`identificar` e depois `coletar`): use depois de pôr PDFs em `TCC/referencias/` (tanto faz a subpasta, menos `_duplicatas`, que é ignorada). Acha o DOI de cada PDF, confere o título na Crossref e baixa resumos e referências.
- **Buscar nas bases**, no Início: busca por palavras, com o texto que você digitar, na OpenAlex, na Crossref e no arXiv. Junta os repetidos e mostra em que base cada artigo apareceu. O que você incluir entra no mapa sem PDF; quando o PDF chegar à pasta, ele assume o lugar. Se uma base falhar, as outras continuam e a página avisa.
- **Buscar novidades**, no Início (`novidades`): repete todos os termos já pesquisados, só entre os artigos dos últimos 12 meses. A página conta como novo o que não está na pesquisa e nunca tinha aparecido em uma busca.
- **Editar colunas**, na Matriz: uma coluna retirada guarda as respostas e pode voltar sem gastar o plano.
- **Baixar CSV**, em Artigos: baixa os artigos marcados na coluna CSV.
- **Fazer cópia dos dados**, no Início (`copiar`): guarda uma cópia conferida de `dados/` em `~/mapa-artigos-copias/` (mude com `MAPA_COPIAS`). Para restaurar, extraia o `.tar.gz` na raiz do projeto.

Entre parênteses está o comando equivalente no terminal, sempre depois de `python3 -m mapa`. Os testes rodam com `python3 -m unittest -b`, sem internet e sem gastar o plano.

Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`. Para atualizar resumos e contagens de citação, apague `dados/bruto/` e colete de novo.

## Organização

Diagramas em [docs/arquitetura.md](docs/arquitetura.md).

- `mapa/config.py`: caminhos, modelo e exceções. Os PDFs podem ficar em outra pasta: defina `MAPA_ACERVO`.
- `mapa/perguntas.json`: as colunas iniciais da matriz. As suas mudanças ficam em `dados/perguntas.json`. O gabarito em `mapa/avaliacao.py` usa as iniciais; os testes acusam se os nomes não baterem.
- `mapa/acervo.py`, `fontes.py`, `grafo.py`, `caminho.py`, `linhas.py`, `classificacao.py`, `colunas.py`, `matriz.py`, `temas.py`, `bases.py`, `busca.py`, `pesquisa.py`, `pergunta.py`, `marcas.py`, `latex.py`: uma etapa cada.
- `mapa/servidor.py` e `tarefas.py`: ligam os botões aos comandos. Só rodam as ações listadas em `tarefas.py`.
- `pagina/js/` e `pagina/estilo.css`: código da página. `pagina/dados.js`, `matriz.js`, `temas.js`, `respostas.js`, `pesquisas.js` e `marcas.js` são gerados. A fonte EB Garamond tem licença livre (`pagina/fontes/OFL.txt`).

O nome do PDF precisa ser o título do artigo; exceções ficam em `TITULOS`, no `mapa/config.py`.

## Privacidade

A página só é servida neste computador, e outros sites não conseguem ler os dados nem acionar os botões.
Só títulos, DOIs, o que você digitar na busca e os termos criados pelo Claude são enviados às bases (OpenAlex, Semantic Scholar, Crossref e arXiv). Os resumos e as suas perguntas vão ao Claude; os PDFs, não. A classificação de texto completo envia o arquivo que você escolher.
Os resumos podem ser das editoras: não publique a página nem a pasta `dados/`.
