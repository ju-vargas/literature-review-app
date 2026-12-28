// Cada coluna da matriz e uma pergunta de sim ou nao. Mudar as colunas nao usa o Claude; preencher, sim
let colunas = typeof COLUNAS === "undefined" ? PERGUNTAS.map(p => ({ ...p, ativa: true })) : COLUNAS;

const MAIOR_NOME = 40, MAIOR_PERGUNTA = 500;

function abreColunas() {
  const lista = html("div"), aviso = html("p", "", "erro"), form = html("form", null, "nova-coluna");
  const nome = html("input"), texto = html("textarea"), adicionar = html("button", "Adicionar coluna", "sem-claude");
  let mudou = false;
  nome.maxLength = MAIOR_NOME;
  nome.placeholder = "Ex.: Código aberto";
  texto.maxLength = MAIOR_PERGUNTA;
  texto.rows = 2;
  texto.placeholder = "Ex.: os autores publicaram o código usado no artigo?";
  nome.required = texto.required = true;
  form.append(html("h3", "Nova coluna"), campo("Nome", nome), campo("Pergunta de sim ou não, respondida para cada artigo", texto), adicionar);
  const muda = async pedido => {
    aviso.textContent = "";
    adicionar.disabled = true;
    try {
      colunas = await pede("coluna", pedido);
      mudou = true;
      if (pedido.acao === "adicionar") form.reset();
    } catch (e) { aviso.textContent = e.message; }
    adicionar.disabled = false;
    mostra();
  };
  const mostra = () => lista.replaceChildren(...linhasDasColunas(true, "Na matriz", "Tirar", "retirar", muda), ...linhasDasColunas(false, "Retiradas", "Pôr de volta", "repor", muda));
  form.onsubmit = ev => { ev.preventDefault(); muda({ acao: "adicionar", nome: nome.value, texto: texto.value }); };
  mostra();
  abreDialogo("Colunas da matriz", [html("p", "Mudar as colunas não usa o Claude. Uma coluna nova começa vazia; para responder, use \"Preencher a matriz\". Coluna retirada guarda as respostas.", "s"),
    form, aviso, lista], [], { larga: true });
  $("#dialogo").addEventListener("close", () => { if (mudou && !rodando()) { guardaEstado(); location.reload(); } }, { once: true });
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
    dados.append(html("b", c.nome), html("div", c.texto, "s"));
    linha.append(dados, b);
    return linha;
  })];
}
