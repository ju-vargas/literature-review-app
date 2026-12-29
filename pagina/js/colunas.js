// Cada coluna da matriz e uma pergunta de sim ou nao. Mudar as colunas nao usa o Claude; preencher, sim
let colunas = typeof COLUNAS === "undefined" ? PERGUNTAS.map(p => ({ ...p, ativa: true })) : COLUNAS;

let colunasMudaram = false; // a tabela e o CSV so mudam depois de recarregar

/** Troca a tabela pela edicao, na mesma tela. */
function editaColunas(editando) {
  estado.editandoColunas = editando;
  trocaModo("mat");
}

function montaColunas() {
  const erro = html("p", "", "erro"), lista = html("div");
  erro.id = "erro-das-colunas";
  erro.setAttribute("role", "alert");
  lista.id = "colunas";
  $("#titulo").textContent = "Matrix columns";
  $("#matriz").replaceChildren(html("p", 'A new column starts empty; to answer it, go back and use "Fill in the matrix". A removed column keeps its answers.', "s"),
    ladoALado(formularioDaColuna(), sugestaoDeColunas()), erro, lista);
  atualizaColunas();
}

/** Nao refaz o formulario, para nao apagar o que a pessoa esta escrevendo. */
function atualizaColunas() {
  const { nome_da_coluna: nome, pergunta_da_coluna: pergunta } = situacao.limites || {};
  if (nome) $("#matriz form input").maxLength = nome;
  if (pergunta) $("#matriz form textarea").maxLength = pergunta;
  $("#acao-sugerir-colunas").replaceChildren(botaoDaAcao("sugerirColunas"));
  $("#colunas").replaceChildren(...abas("colunas", [
    { id: "sugeridas", nome: "Claude's suggestions", ...linhasDasColunas(c => c.sugerida, [["Add", "repor"], ["Reject", "retirar"]]) },
    { id: "ativas", nome: "In the matrix", ...linhasDasColunas(c => c.ativa, [["Remove", "retirar"]]) },
    { id: "retiradas", nome: "Removed", ...linhasDasColunas(c => !c.ativa && !c.sugerida, [["Put back", "repor"]]) }]));
  $("#matriz").querySelectorAll("form button, #colunas .achado button").forEach(b => { b.disabled = !podeAgir(); });
}

async function mudaColuna(pedido) {
  const erro = $("#erro-das-colunas");
  erro.textContent = "";
  try {
    colunas = await pede("coluna", pedido);
    colunasMudaram = true;
  } catch (e) { erro.textContent = e.message; }
  if (pedido.acao === "adicionar" && !erro.textContent) estado.abas.colunas = "ativas";
  if ($("#colunas")) atualizaColunas();
  return !erro.textContent;
}

function sugestaoDeColunas() {
  const caixa = html("div", null, "nova-coluna"), acao = html("div");
  acao.id = "acao-sugerir-colunas";
  caixa.append(html("h4", "Get suggestions"), html("p", ACOES.sugerirColunas.explica, "s"), acao);
  return caixa;
}

/** So limpa os campos quando a coluna foi aceita. */
function formularioDaColuna() {
  const form = html("form", null, "nova-coluna"), nome = html("input"), texto = html("textarea"), adicionar = html("button", "Add column", "principal");
  nome.placeholder = "E.g.: Open source";
  texto.rows = 2;
  texto.placeholder = "E.g.: did the authors publish the code used in the article?";
  nome.required = texto.required = true;
  form.append(html("h4", "New column"), campo("Name", nome), campo("Yes or no question, answered for each article", texto), adicionar);
  form.onsubmit = async ev => {
    ev.preventDefault();
    adicionar.disabled = true;
    if (await mudaColuna({ acao: "adicionar", nome: nome.value, texto: texto.value })) form.reset();
    adicionar.disabled = !podeAgir();
  };
  return form;
}

function campo(nome, controle) {
  const l = html("label", nome);
  l.append(controle);
  return l;
}

function linhasDasColunas(quais, acoes) {
  const conteudo = colunas.filter(quais).map(c => {
    const linha = html("div", null, "achado"), dados = html("div"), botoes = html("div", null, "acoes");
    botoes.append(...acoes.map(([verbo, acao]) => {
      const b = botao(verbo, "", () => mudaColuna({ acao, id: c.id }));
      b.setAttribute("aria-label", `${verbo}: ${c.nome}`);
      return b;
    }));
    dados.append(html("b", c.nome), html("div", c.texto, "s"), ...(c.sugerida ? [html("div", "Why: " + c.motivo, "s")] : []), ...(c.ativa ? [contagemDaColuna(c.id)] : [])); // as respostas das retiradas nao vem para a pagina
    linha.append(dados, botoes);
    return linha;
  });
  return { quantos: conteudo.length, conteudo };
}

function contagemDaColuna(id) {
  const caixa = html("div", null, "contagem"), quantos = qual => nos.filter(n => resposta(n, id) === qual).length;
  caixa.append(pilula(`${quantos("sim")} yes`, "bom"), pilula(`${quantos("nao")} no`), pilula(`${quantos("nao_informado")} not stated`, "medio"), ...(quantos("falta") ? [html("span", `${quantos("falta")} unanswered`, "s")] : []));
  return caixa;
}
