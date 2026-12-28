# Arquitetura

## Módulos

O projeto usa quase só funções, então cada caixa é um módulo Python com as funções principais. As exceções são `Uniao`, no grafo, e as classes do servidor, que guardam a sessão e a tarefa em andamento. Seta tracejada: um módulo usa o outro; o texto é o comando que faz a ligação.

![Diagrama de módulos](diagramas/modulos.svg)

Ficaram fora `config`, `textos` e `saida`, que são apoio e usados por quase todos.

## Dados

Os objetos guardados nos arquivos JSON. A classificação se liga ao artigo pelo DOI (ou pelo título, se não houver DOI), nunca pelo nome curto, que pode mudar.

![Diagrama de dados](diagramas/dados.svg)

## Fluxo

![Fluxo dos comandos](diagramas/fluxo.svg)

## Atualizar os diagramas

Edite o arquivo `.mmd` (Mermaid) em `docs/diagramas/` e gere o `.svg` de novo:

```
npx -p @mermaid-js/mermaid-cli mmdc -b white -i docs/diagramas/modulos.mmd -o docs/diagramas/modulos.svg
```
