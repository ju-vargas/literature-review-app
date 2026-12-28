# Pesquisa bibliográfica

```
python3 -m mapa abrir
```

Abre a página no navegador com os botões ligados. Deixe o terminal aberto; Ctrl+C encerra. Requer Python 3.12 ou mais novo, com `requests`.

Também dá para abrir `pagina/index.html` direto do disco, sem internet: tudo aparece, mas os botões ficam desligados.

## Visualizações

- **Citações** e **Referências em comum**: grafos com cada grupo em uma área própria. Desmarque **Separar os grupos** para ver o grafo livre. Dá para arrastar os artigos.
- **Linha do tempo**: um ano por linha e um grupo por coluna. A linha preta numerada é o caminho principal (*main path*, peso SPC): a rota de citações mais percorrida, boa como ordem de leitura. Só vê o que está na pesquisa e não prova que os outros artigos são dispensáveis. Clique em um artigo para ver só as citações dele.
- **Vizinhanças**: um quadro por artigo, com quem ele cita e quem o cita. As posições são as mesmas em todos.
- **Matriz**: as perguntas respondidas por artigo.
- **Perguntas**: pergunte aos artigos e releia as respostas.

Em **Agrupar por**, escolha como juntar os artigos. As duas opções respondem a perguntas diferentes:

- **Assunto**: *do que o artigo trata?* O Claude separa pelos títulos e resumos; as suas pastas não contam. Artigo novo entra em um assunto existente e os antigos não mudam de lugar. Para mudar um nome, edite `dados/temas.json` e use **Atualizar artigos**.
- **Fontes em comum**: *em que trabalhos ele se apoia?* Junta artigos que citam as mesmas referências, mesmo que tratem de assuntos diferentes. É um cálculo, sem IA, e a divisão é aproximada. Para mudar os nomes, edite `mapa/nomes_linhas.json` e use **Atualizar artigos**; cada nome acompanha o grupo do artigo indicado pelo DOI.

No código, "assunto" aparece como `temas` e "fontes em comum" como `linhas`.

## Ações

**Botões verdes usam o Claude** e gastam o plano da sua conta. Antes de rodar, uma janela mostra o modelo, quantas chamadas serão feitas e o que será enviado. Enquanto o Claude trabalha, uma faixa verde fica no topo, com o botão de cancelar. Nenhum outro botão chama o Claude.

- **Perguntar aos artigos**, em Perguntas (`perguntar "..."`): responde com os títulos e resumos e aponta os artigos usados (Sonnet).
- **Classificar resumos novos**, na Matriz, quando houver algum (`classificar`): responde às perguntas da matriz (Haiku).
- **Separar artigos novos por assunto**, nos gráficos, quando houver algum (`agrupar`): encaixa os novos nos assuntos atuais (Sonnet).
- **Refazer classificações**, na Matriz, em Refazer (`classificar --refazer`): repete as que vieram de outra versão da skill.
- **Refazer todos os assuntos**, nos gráficos, em Refazer (`agrupar --refazer`): cria outra divisão para todos os artigos. Útil quando muitos artigos ficam em "Ainda sem assunto".
- **Avaliar a skill**, na Matriz, em Refazer (`avaliar`): compara a versão atual com um gabarito. O resultado aparece em "Ver mensagens".
- **Classificar o texto completo**, na ficha do artigo (`classificar-texto <doi> <arquivo.txt>`).

**Botões brancos não usam o Claude** e ficam no alto de todas as vistas:

- **Atualizar artigos** (`identificar` e depois `coletar`): use depois de pôr PDFs em `TCC/referencias/` (tanto faz a subpasta, menos `_duplicatas`, que é ignorada). Acha o DOI de cada PDF, confere o título na Crossref e baixa resumos e referências.
- **Buscar artigos novos**: procura na OpenAlex. O que você incluir entra no mapa sem PDF; quando o PDF chegar à pasta, ele assume o lugar. A OpenAlex limita as buscas gratuitas por dia.
- **Fazer cópia dos dados**, em Mais (`copiar`): guarda uma cópia conferida de `dados/` em `~/mapa-artigos-copias/` (mude com `MAPA_COPIAS`). Para restaurar, extraia o `.tar.gz` na raiz do projeto.

Entre parênteses está o comando equivalente no terminal, sempre depois de `python3 -m mapa`. Os testes rodam com `python3 -m unittest -b`, sem internet e sem gastar o plano.

Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`. Para atualizar resumos e contagens de citação, apague `dados/bruto/` e colete de novo.

## Organização

Diagramas em [docs/arquitetura.md](docs/arquitetura.md).

- `mapa/config.py`: caminhos, modelo e exceções. Os PDFs podem ficar em outra pasta: defina `MAPA_ACERVO`.
- `mapa/perguntas.json`: as perguntas da matriz e a resposta do TCC para cada uma. Ao mudar uma pergunta, mude também o `SKILL.md` e o gabarito em `mapa/avaliacao.py`; os testes acusam se os nomes não baterem.
- `mapa/acervo.py`, `fontes.py`, `grafo.py`, `caminho.py`, `linhas.py`, `classificacao.py`, `matriz.py`, `temas.py`, `busca.py`, `pergunta.py`: uma etapa cada.
- `mapa/servidor.py` e `tarefas.py`: ligam os botões aos comandos. Só rodam as ações listadas em `tarefas.py`.
- `pagina/js/` e `pagina/estilo.css`: código da página. `pagina/dados.js`, `matriz.js`, `temas.js` e `respostas.js` são gerados. A fonte EB Garamond tem licença livre (`pagina/fontes/OFL.txt`).

O nome do PDF precisa ser o título do artigo; exceções ficam em `TITULOS`, no `mapa/config.py`.

## Privacidade

A página só é servida neste computador, e outros sites não conseguem ler os dados nem acionar os botões.
Só títulos, DOIs e o que você digitar na busca são enviados às bases (OpenAlex, Semantic Scholar e Crossref). Os resumos e as suas perguntas vão ao Claude; os PDFs, não. A classificação de texto completo envia o arquivo que você escolher.
Os resumos podem ser das editoras: não publique a página nem a pasta `dados/`.
