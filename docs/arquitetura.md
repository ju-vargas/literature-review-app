# Arquitetura

## Módulos

O projeto usa quase só funções, então cada caixa é um módulo Python com as funções principais. As exceções são `Uniao`, no grafo, e as classes do servidor, que guardam a sessão e a tarefa em andamento. Seta tracejada: um módulo usa o outro; o texto é o comando que faz a ligação.

![Diagrama de módulos](diagramas/modulos.svg)

Ficaram fora `config`, `textos` e `saida`, que são apoio e usados por quase todos.

## Dados

Cada pesquisa fica em `projetos/<nome>/`: `projeto.json` (nome, pasta dos PDFs, `.bib`), `resumo.txt`, `nomes_linhas.json`, `dados/` e `pagina/` (os arquivos que a página lê). Nos diagramas, `dados/` e `pagina/*.js` são os do projeto aberto. Um processo trabalha em um projeto só, então trocar de projeto reinicia o servidor.

Os objetos guardados nos arquivos JSON. A classificação se liga ao artigo pelo DOI (ou pelo título, se não houver DOI), nunca pelo nome curto, que pode mudar.

![Diagrama de dados](diagramas/dados.svg)

## Fluxo

![Fluxo dos comandos](diagramas/fluxo.svg)

## Atualizar os diagramas

Edite o arquivo `.mmd` (Mermaid) em `docs/diagramas/` e gere o `.svg` de novo:

```
npx -p @mermaid-js/mermaid-cli mmdc -b white -i docs/diagramas/modulos.mmd -o docs/diagramas/modulos.svg
```
