const etiquetasDe = n => marcas.etiquetas.filter(e => e.artigos.includes(chave(n)));

function chipDaEtiqueta({ nome, cor }) {
  const chip = html("span", nome, "etiqueta");
  chip.style.setProperty("--grifo", `var(--g-${cor})`);
  return chip;
}

/** As etiquetas do artigo e o botao que abre a caixa suspensa. */
function caixaDasEtiquetas(n) {
  const b = botao("+", "etiquetar", () => { if (!suspensa.matches(":popover-open")) preparaSuspensa(n, b); }), caixa = bloco("etiquetas", ...etiquetasDe(n).map(chipDaEtiqueta), b);
  b.append(html("span", " Label"));
  b.setAttribute("aria-label", "Labels: " + n.curto);
  b.popoverTargetElement = suspensa;
  b.disabled = !temServidor;
  if (!temServidor) b.title = "To use this, run python3 -m mapa abrir.";
  caixa.artigo = n;
  return caixa;
}

/** So os chips mudam: o botao fica, para o foco voltar a ele quando a caixa fecha. */
function atualizaEtiquetas() {
  document.querySelectorAll(".etiquetas").forEach(caixa => {
    caixa.querySelectorAll(".etiqueta").forEach(chip => chip.remove());
    caixa.prepend(...etiquetasDe(caixa.artigo).map(chipDaEtiqueta));
  });
  if (estado.modo === "art") atualizaFiltroDeEtiqueta();
  posicionaSuspensa();
}

/** Devolve a mensagem do erro, ou nada se deu certo. */
async function mudaEtiquetas(pedido) {
  try {
    recebe(await pede("etiquetas", pedido));
  } catch (e) { return e.message; }
  marcas = situacao.marcas;
  atualizaEtiquetas();
}

const suspensa = html("div", null, "etiquetas-suspensas");
suspensa.popover = "auto";
suspensa.setAttribute("role", "dialog");
suspensa.setAttribute("aria-label", "Labels");
document.body.append(suspensa);
let botaoAberto = null;

/** Embaixo do botao, ou em cima quando falta espaco. Se o botao saiu da tela, fecha. */
function posicionaSuspensa() {
  if (!suspensa.matches(":popover-open") || !botaoAberto.isConnected) return;
  const a = botaoAberto.getBoundingClientRect(), { width, height } = suspensa.getBoundingClientRect(), embaixo = a.bottom + 4;
  if (a.bottom < 0 || a.top > innerHeight) return suspensa.hidePopover();
  suspensa.style.left = Math.max(8, Math.min(a.left, innerWidth - width - 8)) + "px";
  suspensa.style.top = Math.max(8, embaixo + height > innerHeight - 8 ? a.top - height - 4 : embaixo) + "px";
}
suspensa.addEventListener("toggle", ev => {
  if (ev.newState !== "open") return;
  posicionaSuspensa();
  suspensa.querySelector("input")?.focus({ preventScroll: true });
});
addEventListener("scroll", ev => { if (!suspensa.contains(ev.target)) posicionaSuspensa(); }, true);
addEventListener("resize", posicionaSuspensa);

function preparaSuspensa(n, b) {
  botaoAberto = b;
  mostraEscolha(n);
}

function trocaConteudo(...conteudo) {
  suspensa.replaceChildren(...conteudo);
  posicionaSuspensa();
  suspensa.querySelector("input").focus({ preventScroll: true });
}

function avisoDeErro() {
  const erro = html("p", "", "erro");
  erro.setAttribute("role", "alert");
  return erro;
}

/** Um campo so, que acha uma etiqueta ou cria a que falta. Enter usa a primeira da lista. */
function mostraEscolha(n) {
  const form = html("form"), campo = campoDoNome("", "Find or create a label"), lista = html("ul"), erro = avisoDeErro(), cores = Object.keys(CORES_DO_GRIFO);
  campo.placeholder = "Find or create a label";
  campo.autocomplete = "off";
  const muda = async pedido => {
    const falha = await mudaEtiquetas({ ...pedido, chave: chave(n) });
    if (falha) erro.textContent = falha;
    else mostraEscolha(n);
  };
  const cria = nome => muda({ acao: "criar", nome, cor: cores[marcas.etiquetas.length % cores.length] });
  const troca = e => muda({ acao: e.artigos.includes(chave(n)) ? "tirar" : "por", id: e.id });
  const procura = () => {
    const nome = campo.value.trim().replace(/\s+/g, " "), busca = nome.toLowerCase(), igual = marcas.etiquetas.find(e => e.nome.toLowerCase() === busca);
    const achadas = marcas.etiquetas.filter(e => e.nome.toLowerCase().includes(busca));
    return { nome, igual, achadas };
  };
  const desenha = () => {
    const { nome, igual, achadas } = procura(), criar = html("li");
    criar.append(botao(`Create "${nome}"`, "criar-etiqueta", () => cria(nome)));
    lista.replaceChildren(...achadas.map(e => linhaDaEtiqueta(n, e, erro)), ...(nome && !igual ? [criar] : []));
    if (!lista.children.length) lista.append(html("li", "No labels yet. Type a name to create one.", "s"));
    posicionaSuspensa();
  };
  campo.oninput = () => { erro.textContent = ""; desenha(); };
  form.onsubmit = ev => {
    ev.preventDefault();
    const { nome, igual, achadas } = procura(), escolhida = igual || achadas[0];
    if (escolhida) troca(escolhida);
    else cria(nome);
  };
  form.append(campo);
  desenha();
  trocaConteudo(form, erro, lista);
}

function linhaDaEtiqueta(n, etiqueta, erro) {
  const item = html("li"), { rotulo, caixa } = caixaDeMarcar("", etiqueta.nome, async marcada => {
    erro.textContent = await mudaEtiquetas({ acao: marcada ? "por" : "tirar", id: etiqueta.id, chave: chave(n) }) || "";
    caixa.checked = marcas.etiquetas.some(e => e.id === etiqueta.id && e.artigos.includes(chave(n)));
  });
  const editar = botao("Edit", "discreto", () => mostraEdicao(n, etiqueta));
  editar.setAttribute("aria-label", "Edit the label " + etiqueta.nome);
  caixa.checked = etiqueta.artigos.includes(chave(n));
  rotulo.append(chipDaEtiqueta(etiqueta));
  item.append(rotulo, editar);
  return item;
}

function campoDoNome(valor, descricao) {
  const campo = html("input");
  campo.value = valor;
  campo.required = true;
  campo.maxLength = situacao.limites?.etiqueta || 40;
  campo.setAttribute("aria-label", descricao);
  return campo;
}

function mostraEdicao(n, etiqueta) {
  let cor = etiqueta.cor;
  const form = html("form", null, "edicao-da-etiqueta"), nome = campoDoNome(etiqueta.nome, "Label name"), guardar = html("button", "Save", "principal"), erro = avisoDeErro();
  const cores = botoesDeCor(cor, nova => {
    cor = nova;
    [...cores.children].forEach((b, i) => b.setAttribute("aria-pressed", Object.keys(CORES_DO_GRIFO)[i] === nova));
  });
  cores.setAttribute("aria-label", "Label color");
  const conclui = async pedido => {
    const falha = await mudaEtiquetas(pedido);
    if (falha) erro.textContent = falha;
    else mostraEscolha(n);
  };
  const quantos = marcas.etiquetas.find(e => e.id === etiqueta.id)?.artigos.length;
  const excluir = botao(quantos ? `Delete label (${plural(quantos, "article", "articles")})` : "Delete label", "discreto", () => conclui({ acao: "excluir", id: etiqueta.id }));
  guardar.type = "submit";
  form.onsubmit = ev => { ev.preventDefault(); conclui({ acao: "editar", id: etiqueta.id, nome: nome.value, cor }); };
  form.append(nome, cores, erro, bloco("acoes", guardar, botao("Cancel", "", () => mostraEscolha(n))), excluir);
  trocaConteudo(form);
}
