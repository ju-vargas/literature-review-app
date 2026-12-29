# Pesquisa bibliográfica

Organiza os artigos de uma pesquisa: busca, leitura, anotações e análise das citações. A página roda no seu computador.

```
python3 -m mapa abrir
```

Requer Python 3.12 ou mais novo, com `requests`. Ctrl+C encerra. As ações com IA usam o Claude Code, com o plano da sua conta.

No Linux, `./atalho.sh instalar` põe o ícone do app na área de trabalho. Fechar a janela não desliga o programa; para isso, rode `./atalho.sh encerrar`.

Também dá para abrir `pagina/index.html` direto do disco, com os botões desligados.

## Projetos

Cada projeto tem os próprios artigos, termos, marcas, respostas e pasta de PDFs, em `projetos/<nome>/`. No resto deste texto, `dados/` é a pasta de dados do projeto aberto.

Ponha os PDFs na pasta do projeto e use **Adicionar PDFs da pasta**. O nome do PDF precisa ser o título do artigo, a não ser que ele tenha vindo da busca; exceções ficam em `titulos`, no `projeto.json`. Um `.md` com o título no nome ou no começo vale como texto do artigo e, com a linha `Title:` ou `Título:` preenchida, como fichamento. A subpasta `_duplicatas` é ignorada.

No terminal, os comandos usam o último projeto aberto. Para usar outro, defina `MAPA_PROJETO` com o nome da pasta dele.

## Telas

- **Início**: os números da pesquisa, a caixa da dúvida e as respostas.
- **Projeto**: o resumo da pesquisa, a pasta dos PDFs, o `.bib` e a cópia dos dados.
- **Buscar artigos**: dos termos de pesquisa aos artigos que entram na base.
- **PRISMA**: o diagrama PRISMA 2020, contado a partir das suas buscas e decisões.
- **Próximas leituras**: o que falta ler, em ordem, com o motivo.
- **Artigos**: a lista completa, com as marcas de uso e leitura e o CSV com citação e BibTeX.
- **Meus trechos**: os grifos, as anotações e as respostas salvas, em grupos.
- **Matriz**: perguntas de sim ou não, respondidas para cada artigo.
- **Citações** e **Referências em comum**: grafos dos artigos.
- **Linha do tempo**: os artigos por ano, com a rota de citações mais percorrida (*main path*, peso SPC). Ela só vê o que está na pesquisa.
- **Vizinhanças**: quem cada artigo cita e quem o cita.
- **Tendências**: trabalhos por ano na OpenAlex para cada termo, e as plataformas, os cenários e os algoritmos mais usados na sua pesquisa.
- **Equipes de autores**: grupos com autores em comum, e quais não se citam.

O **leitor de PDF** abre em **Ler o PDF**, na ficha do artigo. Selecione um texto para grifar ou perguntar ao Claude.

**Agrupar por** junta os artigos de duas formas: **Assunto**, separado pelo Claude a partir dos títulos e resumos, e **Fontes em comum**, um cálculo com as referências citadas. Os nomes podem ser mudados em `dados/temas.json` e em `nomes_linhas.json`, na pasta do projeto.

Tirar um artigo de **Usar** não o apaga: ele só deixa de ir ao Claude em perguntas, matriz e assuntos.

## Buscar artigos

1. **Termos de pesquisa.** Cadastre os seus, com AND, OR, aspas e parênteses, ou peça sugestões. Só os aprovados são buscados.
2. **Busca nas bases.** OpenAlex, Crossref e arXiv, com até 25 artigos por termo em cada uma.
3. **Artigos para decidir.** Aceite ou recuse um por um ou o grupo todo. O motivo da recusa aparece no PRISMA.
4. **Decisões.** **Pôr no mapa** leva os aceitos para a base. Dá para desfazer.
5. **Baixar os PDFs.** Lista os aceitos sem PDF, com os links.

Artigos sem DOI ficam de fora. A Crossref deixa escapar os que não têm resumo. Preprint e publicação do mesmo trabalho viram um artigo só, e dá para separar depois.

A OpenAlex às vezes recusa buscas sem chave. Uma chave gratuita de [openalex.org](https://openalex.org) evita isso: defina `MAPA_OPENALEX_CHAVE` antes de abrir.

**Buscar toda semana** repete a busca às segundas, 9h, mesmo com a página fechada, e inclui os autores que você segue. Usa o systemd do seu usuário, que não vê as variáveis do terminal: para ele, defina a chave em `~/.config/environment.d/`. Se mover a pasta do programa, desmarque e marque de novo.

## Ações

Todas também rodam no terminal, depois de `python3 -m mapa`.

**Botões verdes usam o Claude.** Uma janela mostra antes o modelo, o número de chamadas e o que será enviado. No leitor de PDF, isso está escrito ao lado do botão.

| Ação | Comando | Chamadas |
|---|---|---|
| Perguntar aos meus artigos (títulos e resumos) | `perguntar "..."` | 1, Sonnet |
| Perguntar aos textos completos | `consultar "..."` | 2, Sonnet |
| Perguntar só aos que li | `consultar "..." --lidos` | 2, Sonnet |
| Perguntar, no leitor de PDF | `explicar` | 1, Sonnet |
| Sugerir termos | `sugerir "..."` | 1, Sonnet |
| Separar em grupos os artigos para decidir | `separar` | 1 a cada 60 artigos, Sonnet |
| Comparar com a minha pesquisa | `confrontar <grupo>` | 1, Sonnet |
| Comparar com o que já li | `comparar` | 1 por par, Sonnet |
| Ver a intenção das citações | `intencoes` | 1 a cada 25 citações, Sonnet |
| Ver como os artigos são avaliados | `benchmarks` | 1 a cada 3 artigos, Sonnet |
| Separar artigos novos por assunto | `agrupar` | Sonnet |
| Preencher a matriz | `classificar` | 1 por artigo, Haiku |
| Classificar o texto completo | `classificar-texto <doi> <arquivo.txt>` | |
| Avaliar a skill da matriz com um gabarito | `avaliar` | |

`--refazer` repete `separar`, `agrupar` e `classificar`.

**Botões brancos não usam o Claude.**

| Ação | Comando |
|---|---|
| Adicionar PDFs da pasta | `identificar` e depois `coletar` |
| Buscar termos aprovados | `buscar` |
| Buscar novidades dos últimos 12 meses | `buscar --novidades` |
| Fazer agora a busca semanal | `vigiar` |
| Contar trabalhos por ano | `tendencias` |
| Fazer cópia dos dados | `copiar` |

A cópia vai para `~/mapa-artigos-copias/` (mude com `MAPA_COPIAS`), sem os PDFs. Para restaurar, extraia o `.tar.gz` na raiz do programa.

Para refazer uma classificação, apague o arquivo dela em `dados/classificacao/`. Para atualizar resumos e contagens de citação, apague `dados/bruto/` e colete de novo.

## Skills

Tudo o que o programa pede ao Claude é uma skill, em `.claude/skills/`, e vem junto com o repositório. Para mudar como ele responde, edite o `SKILL.md`.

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
- `comparar-com-pesquisa`: compara um grupo de artigos com o resumo da pesquisa.

## Código

- `mapa/`: o programa, com um arquivo por etapa. `config.py` tem os caminhos e os modelos; `servidor.py` e `tarefas.py` ligam os botões aos comandos.
- `pagina/`: a página. `pagina/pdfjs/` é o PDF.js, da Mozilla (Apache-2.0).
- [docs/arquitetura.md](docs/arquitetura.md): os diagramas.

No código, "assunto" aparece como `temas` e "fontes em comum" como `linhas`.

Os testes rodam sem internet e sem gastar o plano: `python3 -m unittest -b`.

## Privacidade

A página só é servida neste computador, e outros sites não conseguem ler os dados nem acionar os botões.

- **Às bases** (OpenAlex, Semantic Scholar, Crossref e arXiv) vão títulos, DOIs, os termos aprovados e os códigos dos autores que você segue.
- **Ao Claude** vão os resumos dos artigos, o resumo da sua pesquisa e as suas perguntas. Os arquivos PDF não são enviados, mas estas ações enviam texto dos artigos:
  - **Perguntar**, no leitor de PDF: o trecho e até 3 mil caracteres em volta ou, sem trecho, até 60 mil caracteres do artigo.
  - **Perguntar aos textos completos**: até 24 trechos.
  - **Ver a intenção das citações**: as frases com citação.
  - **Ver como os artigos são avaliados**: até 6 trechos de cada um.
  - **Comparar com o que já li**: o começo e o fim dos dois artigos.
  - **Classificar o texto completo**: o arquivo que você escolher.

Os resumos podem ser das editoras: não publique a página nem a pasta `projetos/`.
