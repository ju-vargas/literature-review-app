# Literature Review

Organizes the articles of a research project: search, reading, notes and citation analysis. The page runs on your computer.

```
python3 -m mapa abrir
```

Requires Python 3.12 or newer, with `requests`. Ctrl+C stops it. The AI actions use Claude Code, on your own account's plan.

On Linux, `./atalho.sh instalar` puts the app icon on the desktop. Closing the window does not stop the program; to do that, run `./atalho.sh encerrar`.

You can also open `pagina/index.html` straight from disk, with the buttons disabled.

Command, folder and skill names are in Portuguese.

## Projects

Each project has its own articles, terms, marks, answers and PDF folder, in `projetos/<name>/`. In the rest of this text, `dados/` is the data folder of the open project.

Put the PDFs in the project folder and use **Add PDFs from the folder**. The PDF must be named after the article title, unless it came from the search; exceptions go in `titulos`, in `projeto.json`. A `.md` file with the title in its name or at the beginning counts as the article text and, with the `Title:` or `Título:` line filled in, as reading notes. The `_duplicatas` subfolder is ignored.

In the terminal, the commands use the last project opened. To use another one, set `MAPA_PROJETO` to the name of its folder.

**Delete**, below each project on the opening screen, sends the project folder to the computer's trash, including the PDFs inside it. PDFs and `.bib` files kept elsewhere are not touched. To bring a project back, restore the folder from the trash.

## Screens

The opening screen, outside the projects, has two tabs: **Projects** and **APIs and usage**. The second one shows how much of your Claude plan is used, the calls and tokens spent by each action, and the calls, limits and last answer of each database. Counting is local, in `projetos/uso.jsonl`, and covers all the projects.

- **Home**: the project in numbers, the question box and the answers.
- **Project**: the research summary, the PDF folder, the `.bib` file and the data backup.
- **Search articles**: from search terms to the articles that enter the collection.
- **PRISMA**: the PRISMA 2020 diagram, counted from your searches and decisions.
- **Reading queue**: what is left to read, in order, with the reason.
- **Articles**: the full list, with your own labels, the use and reading marks and the selected articles as a `.bib` file or as a CSV with citation and BibTeX. Shows the citations and the venue scores, and sorts by them. Click a column name to filter by it.
- **My excerpts**: highlights, notes and saved answers, in groups.
- **Matrix**: yes or no questions, answered for each article. Write them yourself or ask Claude to suggest some and add the ones you want.
- **Citations** and **Shared references**: graphs of the articles.
- **Timeline**: the articles by year, with the most traveled citation route (*main path*, SPC weight). It only sees what is in the project.
- **Neighborhoods**: who each article cites and who cites it.
- **Impact by year**: an overview of all articles, with a row for each year, or for each month when almost all are from the same year, and total citations from left to right. Each icon is an article, in the shape and color of its group, and the ones in a strong color are cited by other articles in your project. The months come with **Update metrics**. **By group** ranks the articles of each group and compares the groups by year, citations, month or type of venue.
- **Trends**: works per year on OpenAlex for each term, and the platforms, scenarios and algorithms most used in your project.
- **Author teams**: groups with shared authors, and which ones do not cite each other.

The **PDF reader** opens from **Read the PDF**, in the article details. Select text to highlight it or ask Claude about it.

**Group by** gathers the articles in two ways: **Topic**, sorted by Claude from titles and abstracts, and **Shared sources**, calculated from the cited references. The names can be changed in `dados/temas.json` and in `nomes_linhas.json`, in the project folder.

Unchecking **Use** does not delete an article: it just stops being sent to Claude in questions, matrix and topics.

## Search articles

1. **Search terms.** Add your own, with AND, OR, quotes and parentheses, or ask for suggestions. Only approved terms are searched.
2. **Database search.** OpenAlex, Crossref and arXiv, with up to 25 articles per term in each one. Fill in **From year** and **To year** to search only that period, or leave them blank for all years. To keep only the most relevant, set **Articles per term** (from 1 to 100, counting the three databases together) and what most relevant means: closest to the term, most cited, or most cited per year. The last two choose among the articles closest to the term, three times the number you asked for in each database, to avoid famous articles off topic. **Minimum citations** leaves out the ones below it. Any of these repeats all the approved terms and does not count as the full search.
3. **Articles to screen.** Accept or reject them one by one or a whole group. The reason for rejecting appears in PRISMA.
   **Update metrics** adds, for each article, the citations of each year, how many of your articles it cites, and the h5 and 2-year impact of its venue. It refreshes every article in the project; sorting never downloads anything. You can then sort by these numbers and filter the list; filtering only hides, it never rejects. Without them, you can still sort by terms, year and total citations.
4. **Decisions.** **Add to the bibliography** takes the accepted articles into the collection, and each accepted article shows whether it is already there. You can sort these lists by the same metrics. If OpenAlex reaches its limit, a notice shows how many cited references are missing and when you can download the rest. **Back to screening** returns an article, or a whole list, to Articles to screen, where you can group by topic and compare with your research again. An article already in the bibliography leaves it the next time you update it, unless you accept it again. One with a PDF in the folder stays.
5. **Download the PDFs.** Lists the accepted articles without a PDF, with the links.

The metrics come from OpenAlex. The h5 is the number of articles from the last 5 full years with at least that many citations each, the same calculation as Google Scholar Metrics but with other citation counts. The 2-year impact is similar to the Journal Impact Factor, which belongs to Clarivate, but is not the same number. Citations before 2012 are not split by year. Venue scores are kept for 30 days.

Articles without a DOI are left out. Crossref misses the ones that have no abstract. A preprint and the published version of the same work become a single article, and you can separate them later.

OpenAlex has a daily limit for requests without a key, shared by everyone on your network, which searching and adding articles to the bibliography can use up. A free key from [openalex.org](https://openalex.org) has its own limit: set `MAPA_OPENALEX_CHAVE` before opening the app.

**Search every week** repeats the search on Mondays at 9 am, even with the page closed, and includes the authors you follow. It uses your user's systemd, which does not see the terminal variables: for it, set the key in `~/.config/environment.d/`. If you move the program folder, uncheck it and check it again.

## Actions

All of them also run in the terminal, after `python3 -m mapa`.

**Green buttons use Claude.** A window first shows the model, the number of calls and what will be sent. In the PDF reader, this is written next to the button.

| Action | Command | Calls |
|---|---|---|
| Ask my articles (titles and abstracts) | `perguntar "..."` | 1, Sonnet |
| Ask the full texts | `consultar "..."` | 2, Sonnet |
| Ask only what I have read | `consultar "..." --lidos` | 2, Sonnet |
| Ask, in the PDF reader | `explicar` | 1, Sonnet |
| Suggest terms | `sugerir "..."` | 1, Sonnet |
| Suggest columns for the matrix | `sugerir-colunas` | 1, Sonnet |
| Group by topic the articles to screen | `separar` | 1 per 60 articles, Sonnet |
| Compare with my research | `confrontar <group>` | 1, Sonnet |
| Compare with what I have read | `comparar` | 1 per pair, Sonnet |
| See why articles are cited | `intencoes` | 1 per 25 citations, Sonnet |
| See how articles are evaluated | `benchmarks` | 1 per 3 articles, Sonnet |
| Sort new articles by topic | `agrupar` | Sonnet |
| Fill in the matrix | `classificar` | 1 per article, Haiku |
| Classify the full text | `classificar-texto <doi> <file.txt>` | |
| Evaluate the matrix skill against an answer key | `avaliar` | |

`--refazer` repeats `separar`, `agrupar` and `classificar`.

**White buttons do not use Claude.**

| Action | Command |
|---|---|
| Add PDFs from the folder | `identificar` and then `coletar` |
| Search approved terms | `buscar` |
| Search approved terms in a period | `buscar --periodo 2018-2022` |
| Keep only the 10 most cited of each term | `buscar --quantos 10 --ordem citados` |
| Search for new articles from the last 12 months | `buscar --novidades` |
| Run the weekly search now | `vigiar` |
| Count works per year | `tendencias` |
| Update metrics | `metricas` |
| Back up the data | `copiar` |

The backup goes to `~/mapa-artigos-copias/` (change it with `MAPA_COPIAS`), without the PDFs. To restore it, extract the `.tar.gz` in the program's root folder.

To redo a classification, delete its file in `dados/classificacao/`. **Update metrics** refreshes the citations per year. To update abstracts and the other citation counts, delete `dados/bruto/` and collect again.

## Skills

Everything the program asks Claude is a skill, in `.claude/skills/`, and comes with the repository. To change how it answers, edit the `SKILL.md`.

- `perguntar-acervo`: answers from titles and abstracts.
- `buscar-nos-textos`: turns the question into words to look for.
- `responder-com-trechos`: answers with literal excerpts.
- `explicar-trecho`: answers a question about the article open in the reader.
- `sugerir-termos`: suggests search terms.
- `sugerir-colunas`: suggests yes or no questions for the matrix.
- `agrupar-artigos`: sorts articles by topic.
- `classificar-artigo`: fills in the matrix. Changing this one marks the current answers as old.
- `classificar-citacoes`: tells the intention of each citation.
- `extrair-benchmarks`: lists what each article was evaluated on.
- `comparar-artigos`: tells what an article adds to another one already read.
- `comparar-com-pesquisa`: compares a group of articles with the research summary.

## Code

- `mapa/`: the program, with one file per step. `config.py` has the paths and the models; `servidor.py` and `tarefas.py` connect the buttons to the commands.
- `pagina/`: the page. `pagina/pdfjs/` is Mozilla's PDF.js (Apache-2.0).
- [docs/arquitetura.md](docs/arquitetura.md): the diagrams, in Portuguese.

In the code, "topic" appears as `temas` and "shared sources" as `linhas`.

The tests run without internet and without using your plan: `python3 -m unittest -b`.

## Privacy

The usage record keeps the date, project, service, result and token counts of each call. It does not keep terms, questions, addresses or keys.

The page is only served on this computer, and other websites cannot read the data or trigger the buttons.

- **The databases** (OpenAlex, Semantic Scholar, Crossref and arXiv) receive titles, DOIs, the approved terms and the codes of the authors you follow.
- **Claude** receives the article abstracts, your research summary and your questions. The PDF files are not sent, but these actions send article text:
  - **Ask**, in the PDF reader: the excerpt and up to 3 thousand characters around it or, without an excerpt, up to 60 thousand characters of the article.
  - **Ask the full texts** and **Ask only what I have read**: up to 24 excerpts.
  - **See why articles are cited**: the sentences with citations.
  - **See how articles are evaluated**: up to 6 excerpts from each one.
  - **Compare with what I have read**: the beginning and end of both articles.
  - **Classify the full text**: the file you choose.

The abstracts may belong to the publishers: do not publish the page or the `projetos/` folder.
