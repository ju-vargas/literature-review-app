// marcas.js, ao lado do index, so existe depois da primeira marca
let marcas = typeof MARCAS === "undefined" ? { fora: [], lido: [], essencial: [], fichado: [], etiquetas: [] } : { essencial: [], fichado: [], etiquetas: [], ...MARCAS };
const leituras = typeof LEITURAS === "undefined" ? {} : LEITURAS;
const temMarca = (n, qual) => marcas[qual].includes(chave(n));
const foraDeUso = n => temMarca(n, "fora");
const jaLido = n => temMarca(n, "lido");
const essencial = n => temMarca(n, "essencial");
const fichamento = n => leituras[chave(n)]?.fichamento;
const jaFichado = n => temMarca(n, "fichado") || !!fichamento(n);

const TEXTO_DISPONIVEL = {
  md: { nome: ".md", explica: "The full text is available as .md." },
  pdf: { nome: "PDF only", explica: "There is a PDF, but no .md." },
  falta: { nome: "missing", explica: "There is no PDF or .md in the project folder." },
};
const textoDe = n => ({ md: "md", pdf: "pdf" })[leituras[chave(n)]?.origem] || (n.pdf ? "pdf" : "falta");

function seloDoTexto(n) {
  const { nome, explica } = TEXTO_DISPONIVEL[textoDe(n)], selo = html("span", nome, "selo texto-" + textoDe(n));
  selo.title = explica;
  return selo;
}

/** So para quem saiu de uso. O motivo aparece no PRISMA. */
function motivoDeSair(n) {
  const rotulo = html("label", "Why it is not in use ", "motivo");
  rotulo.append(campoDeMotivo(marcas.motivos?.[chave(n)] || "", "Why it is not in use: " + n.curto, async valor => {
    try {
      recebe(await pede("marcar", { chave: chave(n), marca: "motivo", motivo: valor }));
      marcas = situacao.marcas;
    } catch (e) { abreDialogo("Could not save", [html("p", e.message)]); }
  }));
  return rotulo;
}

/** "Usar" vem ligado: guarda-se so o que a pessoa tirou de uso. */
const CONTROLES = {
  fora: { nome: "Use", ligado: n => !foraDeUso(n) },
  lido: { nome: "Already read", ligado: jaLido },
  essencial: { nome: "Essential", ligado: essencial },
  fichado: { nome: "Notes taken", ligado: jaFichado },
};

function caixaDeMarcar(nome, descricao, aoMudar) {
  const rotulo = html("label", null, "marca"), caixa = html("input");
  caixa.type = "checkbox";
  caixa.setAttribute("aria-label", descricao);
  caixa.onchange = () => aoMudar(caixa.checked);
  rotulo.append(caixa, nome);
  return { rotulo, caixa };
}

function controleDeMarca(n, qual) {
  const { nome, ligado } = CONTROLES[qual];
  const { rotulo, caixa } = caixaDeMarcar(nome, `${nome}: ${n.curto}`, marcada => marcaArtigo(n, qual, qual === "fora" ? !marcada : marcada));
  caixa.checked = ligado(n);
  caixa.disabled = !temServidor || (qual === "fichado" && !!fichamento(n));
  if (qual === "fichado" && fichamento(n)) rotulo.title = "Reading notes found: " + fichamento(n);
  caixa.artigo = n;
  caixa.qual = qual;
  return rotulo;
}

async function marcaArtigo(n, qual, ligada) {
  try {
    recebe(await pede("marcar", { chave: chave(n), marca: qual, ligada: ligada ? "sim" : "" }));
    marcas = situacao.marcas;
  } catch (e) { abreDialogo("Could not save", [html("p", e.message)]); }
  document.querySelectorAll(".marca input").forEach(c => { if (c.artigo === n) c.checked = CONTROLES[c.qual].ligado(n); });
  mostraMarcas();
}

function mostraMarcas() {
  const ficha = $("#ficha"), rolagem = ficha.scrollTop, emFoco = ficha.contains(document.activeElement) ? document.activeElement : null;
  mostraSituacao();
  if (estado.modo === "art") apagaForaDeUso(); // a linha nao some da lista enquanto a pessoa esta marcando
  else atualizaVista();
  mostraFicha();
  ficha.scrollTop = rolagem;
  if (emFoco?.qual) [...ficha.querySelectorAll(".marca input")].find(c => c.qual === emFoco.qual)?.focus();
}
