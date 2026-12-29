// Cada coluna da matriz e uma pergunta de sim ou nao. Mudar as colunas nao usa o Claude; preencher, sim
let colunas = typeof COLUNAS === "undefined" ? PERGUNTAS.map(p => ({ ...p, ativa: true })) : COLUNAS;

function abreColunas() {
  const lista = html("div"), aviso = html("p", "", "erro");
  let mudou = false;
  const muda = async pedido => {
    aviso.textContent = "";
    try {
      colunas = await pede("coluna", pedido);
      mudou = true;
    } catch (e) { aviso.textContent = e.message; }
    mostra();
    return !aviso.textContent;
  };
  const mostra = () => lista.replaceChildren(
    ...linhasDasColunas(c => c.sugerida, "Claude's suggestions", [["Add", "repor"], ["Reject", "retirar"]], muda),
    ...linhasDasColunas(c => c.ativa, "In the matrix", [["Remove", "retirar"]], muda),
    ...linhasDasColunas(c => !c.ativa && !c.sugerida, "Removed", [["Put back", "repor"]], muda));
  mostra();
  abreDialogo("Matrix columns", [html("p", "Changing the columns does not use Claude. A new column starts empty; to answer it, use \"Fill in the matrix\". A removed column keeps its answers.", "s"),
    aviso, ...(colunas.some(c => c.sugerida) ? [lista, formularioDaColuna(muda)] : [formularioDaColuna(muda), lista])], [], { larga: true });
  $("#dialogo").addEventListener("close", () => { if (mudou && !rodando()) { guardaEstado(); location.reload(); } }, { once: true });
}

/** So limpa os campos quando a coluna foi aceita. */
function formularioDaColuna(muda) {
  const form = html("form", null, "nova-coluna"), nome = html("input"), texto = html("textarea"), adicionar = html("button", "Add column", "principal");
  nome.maxLength = situacao.limites.nome_da_coluna;
  nome.placeholder = "E.g.: Open source";
  texto.maxLength = situacao.limites.pergunta_da_coluna;
  texto.rows = 2;
  texto.placeholder = "E.g.: did the authors publish the code used in the article?";
  nome.required = texto.required = true;
  form.append(html("h3", "New column"), campo("Name", nome), campo("Yes or no question, answered for each article", texto), adicionar);
  form.onsubmit = async ev => {
    ev.preventDefault();
    adicionar.disabled = true;
    if (await muda({ acao: "adicionar", nome: nome.value, texto: texto.value })) form.reset();
    adicionar.disabled = false;
  };
  return form;
}

function campo(nome, controle) {
  const l = html("label", nome);
  l.append(controle);
  return l;
}

function linhasDasColunas(quais, titulo, acoes, muda) {
  const daqui = colunas.filter(quais);
  if (!daqui.length) return [];
  return [html("h3", titulo), ...daqui.map(c => {
    const linha = html("div", null, "achado"), dados = html("div"), botoes = html("div", null, "acoes");
    botoes.append(...acoes.map(([verbo, acao]) => {
      const b = botao(verbo, "", () => muda({ acao, id: c.id }));
      b.setAttribute("aria-label", `${verbo}: ${c.nome}`);
      return b;
    }));
    dados.append(html("b", c.nome), html("div", c.texto, "s"), ...(c.sugerida ? [html("div", "Why: " + c.motivo, "s")] : []), ...(c.ativa ? [contagemDaColuna(c.id)] : [])); // as respostas das retiradas nao vem para a pagina
    linha.append(dados, botoes);
    return linha;
  })];
}

function contagemDaColuna(id) {
  const caixa = html("div", null, "contagem"), quantos = qual => nos.filter(n => resposta(n, id) === qual).length;
  caixa.append(pilula(`${quantos("sim")} yes`, "bom"), pilula(`${quantos("nao")} no`), pilula(`${quantos("nao_informado")} not stated`, "medio"), ...(quantos("falta") ? [html("span", `${quantos("falta")} unanswered`, "s")] : []));
  return caixa;
}
