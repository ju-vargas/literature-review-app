# Pesquisa bibliográfica

```
python3 -m mapa abrir
```

Abre a página no navegador com os botões ligados. Deixe o terminal aberto; Ctrl+C encerra. Requer Python 3.12 ou mais novo, com `requests`.

Também dá para abrir `pagina/index.html` direto do disco, sem internet: aparece o último projeto usado, com os botões desligados.

## Projetos

A primeira tela mostra as suas pesquisas. Escolha uma ou crie outra; **Trocar de projeto**, no menu, volta para ela. **Renomear**, no cartão, muda só o nome: a pasta do projeto continua a mesma. Cada projeto tem os próprios artigos, termos, colunas, marcas e respostas, em `projetos/<nome>/`, e a sua pasta de PDFs. Um projeto novo começa com a matriz sem colunas.

O programa procura o texto de cada artigo na pasta de PDFs, ao abrir e em **Adicionar PDFs da pasta**: primeiro um `.md` com o título no começo ou no nome, depois o PDF (com `pdftotext`). `_duplicatas` é ignorada. Um `.md` com a linha `Title:` ou `Título:` preenchida conta como fichamento, e o artigo aparece como fichado. Os `.md` da pasta `docs` nunca contam como texto de artigo.

Só um projeto fica aberto por vez, e não dá para trocar durante uma tarefa. Depois da troca, uma aba antiga pede para ser recarregada, para não gravar no projeto errado. No terminal, os comandos usam o último projeto aberto; para usar outro, defina `MAPA_PROJETO` com o nome da pasta dele.

Na primeira vez que você abre esta versão, a pesquisa que ficava em `dados/` é copiada para o projeto TCC. `dados/` e `resumo_tcc.txt` ficam onde estavam, mas não são mais usados.

## Visualizações

- **Início**: os números da pesquisa, separados em acervo, leitura e pendências, a caixa da dúvida e as respostas. Na caixa da dúvida, escolha em cima o que fazer com ela e use **Enviar**.
- **Projeto**, no alto do menu: o resumo da pesquisa, a pasta dos PDFs, o `.bib` e a cópia dos dados. **Editar projeto** muda o nome, o resumo, a pasta e o `.bib`.
- **Buscar artigos**: dos termos de pesquisa aos artigos que entram na base. Veja abaixo.
- **PRISMA**: o diagrama PRISMA 2020, contado a partir das suas buscas e decisões, com **Baixar SVG**. No alto, o mesmo caminho em três números: encontrados, de fora e incluídos. Buscas feitas antes desta versão não entram na contagem.
- **Próximas leituras**: os artigos por ler, numerados, começando pelos que os seus essenciais citam ou que ligam dois assuntos, com o motivo. Avisa quando um artigo parece continuar outro que você já leu.
- **Artigos**: a lista completa. Em cada artigo, marque se vai **usar**, se **já leu**, se é **essencial**, se já foi **fichado** e se ele entra no CSV. A coluna **Texto** mostra se há `.md`, só PDF ou se falta buscar, com o link do artigo.
- **Leitor de PDF**: não fica no menu; abre em **Ler o PDF**, na ficha do artigo, e ao clicar em uma citação. **Cor da página** troca o fundo do PDF (branco, creme, sépia ou cinza) sem mudar o arquivo, e a escolha fica guardada no navegador. **Letra mais forte** escurece os traços finos do texto; desligue para ver fotos e figuras com o tom original. O gesto de pinça no touchpad, ou Ctrl com a roda do mouse, muda o zoom do PDF, e a página é redesenhada com nitidez no tamanho novo. Selecione um texto e escolha uma cor para guardar o trecho; ao lado ficam os trechos do artigo e o **Perguntar ao Claude**. Uma seleção que passa de uma página vira dois trechos ligados. Clicar em um grifo põe o trecho dele em **Trecho selecionado**, pronto para perguntar ao Claude; **Ver o cartão** leva ao cartão dele.
- **Meus trechos**: os grifos e as respostas salvas, de todos os artigos, em uma lista separada pelos grupos que você criar. Arraste pela alça ⠿ para mudar a ordem ou o grupo; **Ligar a outro trecho** une dois trechos. **Anotar** abre uma caixa de texto no próprio cartão, da citação ou da resposta; ele aparece só em Meus trechos. A resposta do Claude sobre um trecho grifado fica dentro do cartão da citação e muda de grupo com ela; se a citação for excluída, a resposta continua na lista. A cor, o grupo e **Excluir** (na hora; só pede confirmação se houver uma anotação sua) ficam no próprio cartão, aqui e ao lado do PDF. A ligação aparece nos dois cartões e leva ao outro. Excluir um grupo não apaga os trechos: eles voltam para Sem grupo.
- **Citações** e **Referências em comum**: grafos com cada grupo em uma área própria. Desmarque **Separar os grupos** para ver o grafo livre. Dá para arrastar os artigos.
- **Linha do tempo**: um ano por linha e um grupo por coluna. A linha preta numerada é o caminho principal (*main path*, peso SPC): a rota de citações mais percorrida, boa como ordem de leitura. Só vê o que está na pesquisa e não prova que os outros artigos são dispensáveis. Clique em um artigo para ver só as citações dele.
- **Vizinhanças**: um quadro por artigo, com quem ele cita e quem o cita. As posições são as mesmas em todos.
- **Tendências**: quantos trabalhos a OpenAlex tem por ano para cada termo aprovado, separados entre os que crescem, os que caem, os sem mudança clara e os com poucos trabalhos para dizer. Escolha um termo na lista para ver o gráfico dele. A comparação é dos 3 últimos anos completos com os 3 anteriores, em números absolutos. Mostra também, na sua pesquisa, as plataformas, os cenários de teste e os algoritmos de comparação mais usados, com os que estão emergindo ou em queda.
- **Equipes de autores**: artigos com autores em comum formam uma equipe. Mostra as que se citam entre si e as que tratam do mesmo assunto sem se citar. É um cálculo, sem IA.
- **Matriz**: cada coluna é uma pergunta de sim ou não, respondida para cada artigo. **Editar colunas**, ou o **+** do cabeçalho, adiciona e tira colunas. A cor da célula é a resposta; passe o mouse para ver o trecho. Desmarque **Separar os grupos** para ordenar todos os artigos juntos.

Tirar um artigo de **Usar** não apaga nada: ele continua na pesquisa, apagado nas outras vistas, e deixa de ir ao Claude em perguntas, matriz e assuntos. As contas dos gráficos (grupos, caminho principal) ainda contam com ele. As marcas também estão na ficha.

O **CSV** traz título, autores, ano, veículo, DOI, `\cite{...}`, entrada BibTeX, uso, leitura, assunto e as respostas da matriz. Se o artigo já está em um dos seus `.bib`, com DOI, a chave é a mesma de lá; os outros ganham uma chave nova, então copie também a entrada BibTeX.

A ficha abre ao clicar em um artigo. Nos grafos, na linha do tempo e nas vizinhanças ela fica sempre aberta, com a lista dos grupos.

O botão ☰, no alto do menu da esquerda, fecha o menu; com ele fechado, o mesmo botão aparece ao lado do título da tela, para abrir. A escolha vale também da próxima vez.

Arraste as bordas do menu e da ficha para mudar a largura deles; dois cliques na borda voltam ao padrão.

Em **Agrupar por**, escolha como juntar os artigos. As duas opções respondem a perguntas diferentes:

- **Assunto**: *do que o artigo trata?* O Claude separa pelos títulos e resumos; as suas pastas não contam. Artigo novo entra em um assunto existente e os antigos não mudam de lugar. Para mudar um nome, edite `dados/temas.json` e use **Adicionar PDFs da pasta**.
- **Fontes em comum**: *em que trabalhos ele se apoia?* Junta artigos que citam as mesmas referências, mesmo que tratem de assuntos diferentes. É um cálculo, sem IA, e a divisão é aproximada. Para mudar os nomes, edite `nomes_linhas.json`, na pasta do projeto, e use **Adicionar PDFs da pasta**; cada nome acompanha o grupo do artigo indicado pelo DOI.

No código, "assunto" aparece como `temas` e "fontes em comum" como `linhas`.

## Buscar artigos

Cada passo abre e fecha na própria faixa, que diz o que falta fazer.

1. **Termos de pesquisa.** Cadastre os seus, um por linha (dá para colar vários), com AND, OR, aspas e parênteses. **Sugerir termos** pede outros ao Claude, a partir do resumo da pesquisa (o texto da tela Projeto) e de uma dúvida, se houver. Uma sugestão só vale depois de aprovada; as recusadas não voltam.
2. **Busca nas bases.** Só os termos aprovados vão à OpenAlex, à Crossref e ao arXiv, com até 25 artigos por termo em cada base.
3. **Artigos para decidir.** O Claude separa os artigos em grupos pelos resumos, e você aceita ou recusa um por um ou o grupo todo. Eles esperam a sua decisão o tempo que for preciso.
4. **Decisões.** Só os aceitos entram na base, sem PDF, com **Pôr no mapa**. Quando o PDF chegar à pasta, ele assume o lugar. Dá para desfazer qualquer decisão.
5. **Baixar os PDFs.** Lista os aceitos sem PDF, com o link da página do artigo e, quando a OpenAlex ou o arXiv informam, o do PDF gratuito. Guarde na pasta do projeto e use **Adicionar PDFs da pasta**, que mostra quantos são novos. Para esses artigos, o nome do arquivo não importa: o programa procura o título na primeira página. Um PDF que não veio da busca precisa ter o título como nome.

Ao recusar, uma janela pergunta o motivo, que aparece no PRISMA; dá para recusar sem motivo e mudar depois, em Decisões. O mesmo vale, na ficha, para um artigo tirado de uso.

**Alertas.** Em **Buscar toda semana**, o programa repete os termos aprovados e procura trabalhos novos dos autores que você segue, às segundas, 9h, mesmo com a página fechada. O que achar aparece no Início e espera a sua decisão, e um aviso aparece na área de trabalho. Ligar cria `mapa-artigos-alertas` no systemd do seu usuário; desmarcar em todos os projetos remove. Se você mover a pasta do programa, desmarque e marque de novo. Se uma base falhar, a semana seguinte repete o período. O agendador não vê a `MAPA_OPENALEX_CHAVE` do seu terminal; para ele, defina a variável em `~/.config/environment.d/`.

**Versões.** Preprint e publicação com o mesmo título e autores em comum viram um artigo só, com as referências, as marcas e as respostas dos dois. Se o título mudou, o programa pergunta em Buscar artigos. Dá para separar depois. Conferência e periódico nunca são unidos.

O que já está na base não aparece de novo, nem a versão do arXiv com o mesmo título. Artigos sem DOI ficam de fora.

A Crossref não entende AND, OR nem aspas: nela, o programa confere título e resumo e guarda só os artigos que cumprem o termo. Como muitos não têm resumo lá, ela deixa escapar alguns.

A OpenAlex às vezes recusa buscas sem chave. A busca segue com as outras bases, o termo mostra o que faltou e **Buscar termos aprovados** completa depois. Uma chave gratuita de [openalex.org](https://openalex.org) evita isso: defina `MAPA_OPENALEX_CHAVE` antes de abrir a página.

## Ações

**Botões verdes usam o Claude** e gastam o plano da sua conta. Antes de rodar, uma janela mostra o modelo, quantas chamadas serão feitas e o que será enviado. No Leitor de PDF não há janela: isso está escrito ao lado do botão. Enquanto o Claude trabalha, uma faixa verde fica no topo, com o botão de cancelar. Nenhum outro botão chama o Claude.

- **Perguntar aos meus artigos**, no Início (`perguntar "..."`): lê os títulos e resumos dos artigos em uso, responde, aponta os artigos que sustentam cada parte e diz quais ler por inteiro (Sonnet). Não lê os PDFs.
- **Perguntar aos textos completos**, no Início (`consultar "..."`): procura no texto dos artigos, neste computador, e responde só com os trechos achados (Sonnet, duas chamadas). Cada citação é conferida no texto, e a que não existe é retirada. O link abre o PDF na página. **Perguntar só aos que li** (`consultar --lidos`) usa os lidos e fichados.
- **Perguntar**, no Leitor de PDF (`explicar`): tira uma dúvida sobre o artigo aberto (Sonnet, uma chamada). Com um trecho selecionado, lê o trecho e a página em volta; sem trecho, lê o texto do artigo, sem as referências. A resposta não fica salva, a não ser que você use **Salvar como anotação**.
- **Ver a intenção das citações**, em Citações (`intencoes`): lê as frases em que um artigo cita outro e separa em apoio, extensão, crítica ou contexto, com uma chamada a cada 25 citações (Sonnet). As frases são achadas sem IA, em **Adicionar PDFs da pasta**, e aparecem na ficha mesmo sem esta ação.
- **Comparar com o que já li**, em Próximas leituras (`comparar`): diz o que muda no método e nos resultados, uma chamada por par suspeito (Sonnet).
- **Ver como os artigos são avaliados**, em Tendências (`benchmarks`): lista plataformas, cenários e algoritmos de comparação, com a frase de cada um conferida no texto. Uma chamada a cada 3 artigos (Sonnet).
- **Sugerir termos**, no Início e em Buscar artigos (`sugerir "..."`): sugere de 3 a 8 termos (Sonnet, uma chamada). Não busca nada.
- **Separar em grupos**, em Buscar artigos (`separar`): agrupa os artigos que esperam decisão, com uma chamada a cada 60 (Sonnet). Não mexe nos assuntos da base. **Refazer os grupos** (`separar --refazer`) cria outra divisão.
- **Comparar com a minha pesquisa**, em cada grupo de Artigos para decidir (`confrontar <grupo>`): compara os títulos e resumos dos artigos que você selecionar, ou de todos, com o resumo do projeto e diz o que está perto, o que pressiona as suas escolhas, que ideias servem, que tendência se repete e quais olhar primeiro. Uma chamada por vez (Sonnet). As comparações ficam salvas, e cada uma avisa quando o grupo ou o resumo do projeto muda.
- **Preencher a matriz**, na Matriz, quando faltar resposta (`classificar`): responde só ao que falta, uma chamada por artigo (Haiku). Uma coluna nova pede uma chamada para cada artigo com resumo.
- **Separar artigos novos por assunto**, nos gráficos, quando houver algum (`agrupar`): encaixa os novos nos assuntos atuais (Sonnet).
- **Refazer respostas antigas**, na Matriz, em Refazer (`classificar --refazer`): repete as que vieram de outra versão da skill.
- **Refazer todos os assuntos**, nos gráficos e em Artigos (`agrupar --refazer`): cria outra divisão para todos os artigos. Útil quando muitos artigos ficam em "Ainda sem assunto".
- **Avaliar a skill**, na Matriz, em Refazer (`avaliar`): compara a versão atual com um gabarito. O resultado aparece em "Ver mensagens".
- **Classificar o texto completo**, na ficha do artigo (`classificar-texto <doi> <arquivo.txt>`).

**Botões brancos não usam o Claude:**

- **Adicionar PDFs da pasta**, em Buscar artigos e em Projeto (`identificar` e depois `coletar`): use depois de pôr PDFs na pasta do projeto (tanto faz a subpasta, menos `_duplicatas`, que é ignorada). Acha o DOI de cada PDF, confere o título na Crossref e baixa resumos e referências.
- **Buscar termos aprovados**, em Buscar artigos (`buscar`): busca os termos que ainda não foram buscados ou ficaram sem alguma base.
- **Buscar novidades**, em Buscar artigos (`buscar --novidades`): repete todos os termos aprovados, só entre os artigos dos últimos 12 meses.
- **Contar trabalhos por ano**, em Tendências (`tendencias`): envia os termos aprovados à OpenAlex.
- **Buscar novidades dos alertas**, em Buscar artigos (`vigiar`): faz agora a busca semanal.
- **Editar colunas**, na Matriz: uma coluna retirada guarda as respostas e pode voltar sem gastar o plano.
- **Baixar CSV**, em Artigos: baixa os artigos marcados na coluna CSV.
- **Fazer cópia dos dados**, em Projeto (`copiar`): guarda uma cópia conferida de todos os projetos, sem os PDFs, em `~/mapa-artigos-copias/` (mude com `MAPA_COPIAS`). Para restaurar, extraia o `.tar.gz` na raiz do programa.

Entre parênteses está o comando equivalente no terminal, sempre depois de `python3 -m mapa`. Os testes rodam com `python3 -m unittest -b`, sem internet e sem gastar o plano.

Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`. Para atualizar resumos e contagens de citação, apague `dados/bruto/` e colete de novo.

## Skills

Toda tarefa que o programa pede ao Claude é uma skill, em `.claude/skills/`. Para mudar como ele responde, edite o `SKILL.md`.

- `perguntar-acervo`: responde com títulos e resumos.
- `buscar-nos-textos`: transforma a pergunta em palavras a procurar.
- `responder-com-trechos`: responde com trechos literais.
- `explicar-trecho`: tira uma dúvida sobre o artigo aberto no leitor.
- `sugerir-termos`: sugere termos de pesquisa.
- `agrupar-artigos`: separa artigos por assunto.
- `classificar-artigo`: preenche a matriz. Mudar esta marca as respostas atuais como antigas.
- `classificar-citacoes`: diz a intenção de cada citação.
- `extrair-benchmarks`: lista em que cada artigo foi avaliado.
- `comparar-artigos`: diz o que um artigo acrescenta a outro já lido.

## Organização

Diagramas em [docs/arquitetura.md](docs/arquitetura.md).

- `mapa/projetos.py`: cria, lista e escolhe os projetos.
- `mapa/config.py`: caminhos do projeto aberto e modelos. No resto deste texto, `dados/` é a pasta de dados desse projeto.
- `mapa/perguntas.json`: as colunas iniciais da matriz. As suas mudanças ficam em `dados/perguntas.json`. O gabarito em `mapa/avaliacao.py` usa as iniciais; os testes acusam se os nomes não baterem.
- `mapa/acervo.py`, `fontes.py`, `grafo.py`, `caminho.py`, `linhas.py`, `classificacao.py`, `colunas.py`, `matriz.py`, `temas.py`, `termos.py`, `sugestao.py`, `consulta.py`, `bases.py`, `busca.py`, `versoes.py`, `prisma.py`, `leitura.py`, `trechos.py`, `citacoes.py`, `redundancia.py`, `benchmarks.py`, `tendencias.py`, `comunidades.py`, `alertas.py`, `grupos.py`, `confronto.py`, `pergunta.py`, `explicacao.py`, `anotacoes.py`, `marcas.py`, `latex.py`: uma etapa cada.
- `mapa/agenda.py`: liga e desliga o agendamento semanal. `trava.py` impede que os alertas e a página gravem ao mesmo tempo.
- `mapa/servidor.py` e `tarefas.py`: ligam os botões aos comandos. Só rodam as ações listadas em `tarefas.py`.
- `pagina/js/` e `pagina/estilo.css`: código da página. `pagina/pdfjs/` é o PDF.js, da Mozilla (Apache-2.0), que desenha os PDFs sem internet. Os dados que ela lê são gerados em `projetos/<nome>/pagina/`; `pagina/projeto` é um atalho para a pasta do último projeto usado.

O nome do PDF precisa ser o título do artigo; exceções ficam em `titulos`, no `projeto.json` do projeto.

## Privacidade

A página só é servida neste computador, e outros sites não conseguem ler os dados nem acionar os botões.
Só títulos, DOIs, os termos aprovados e os códigos dos autores que você segue são enviados às bases (OpenAlex, Semantic Scholar, Crossref e arXiv). Os resumos dos artigos, o resumo da sua pesquisa e as suas perguntas vão ao Claude. Os arquivos PDF, não. Cinco ações enviam texto dos artigos: **Perguntar**, no Leitor de PDF (o trecho selecionado, com até 3 mil caracteres em volta, ou, sem trecho, o texto do artigo até 60 mil caracteres), **Perguntar aos textos completos** (até 24 trechos), **Ver a intenção das citações** (as frases com citação), **Ver como os artigos são avaliados** (até 6 trechos de cada um) e **Comparar com o que já li** (o começo e o fim dos dois artigos). A classificação de texto completo envia o arquivo que você escolher. A janela de confirmação sempre diz o que vai ser enviado.
Os resumos podem ser das editoras: não publique a página nem a pasta `projetos/`.
