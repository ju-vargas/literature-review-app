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
  const mostra = () => lista.replaceChildren(...linhasDasColunas(true, "Na matriz", "Tirar", "retirar", muda), ...linhasDasColunas(false, "Retiradas", "Pôr de volta", "repor", muda));
  mostra();
  abreDialogo("Colunas da matriz", [html("p", "Mudar as colunas não usa o Claude. Uma coluna nova começa vazia; para responder, use \"Preencher a matriz\". Coluna retirada guarda as respostas.", "s"),
    formularioDaColuna(muda), aviso, lista], [], { larga: true });
  $("#dialogo").addEventListener("close", () => { if (mudou && !rodando()) { guardaEstado(); location.reload(); } }, { once: true });
}

/** So limpa os campos quando a coluna foi aceita. */
function formularioDaColuna(muda) {
  const form = html("form", null, "nova-coluna"), nome = html("input"), texto = html("textarea"), adicionar = html("button", "Adicionar coluna", "principal");
  nome.maxLength = situacao.limites.nome_da_coluna;
  nome.placeholder = "Ex.: Código aberto";
  texto.maxLength = situacao.limites.pergunta_da_coluna;
  texto.rows = 2;
  texto.placeholder = "Ex.: os autores publicaram o código usado no artigo?";
  nome.required = texto.required = true;
  form.append(html("h3", "Nova coluna"), campo("Nome", nome), campo("Pergunta de sim ou não, respondida para cada artigo", texto), adicionar);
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

function linhasDasColunas(ativa, titulo, verbo, acao, muda) {
  const daqui = colunas.filter(c => c.ativa === ativa);
  if (!daqui.length) return [];
  return [html("h3", titulo), ...daqui.map(c => {
    const linha = html("div", null, "achado"), dados = html("div"), b = botao(verbo, "", () => muda({ acao, id: c.id }));
    b.setAttribute("aria-label", `${verbo}: ${c.nome}`);
    dados.append(html("b", c.nome), html("div", c.texto, "s"), ...(ativa ? [contagemDaColuna(c.id)] : [])); // as respostas das retiradas nao vem para a pagina
    linha.append(dados, b);
    return linha;
  })];
}

function contagemDaColuna(id) {
  const caixa = html("div", null, "contagem"), quantos = qual => nos.filter(n => resposta(n, id) === qual).length;
  caixa.append(pilula(`${quantos("sim")} sim`, "bom"), pilula(`${quantos("nao")} não`), pilula(`${quantos("nao_informado")} não informa`, "medio"), ...(quantos("falta") ? [html("span", `${quantos("falta")} sem resposta`, "s")] : []));
  return caixa;
}
