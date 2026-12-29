// marcas.js, ao lado do index, so existe depois da primeira marca
let marcas = typeof MARCAS === "undefined" ? { fora: [], lido: [], essencial: [], fichado: [] } : { essencial: [], fichado: [], ...MARCAS };
const leituras = typeof LEITURAS === "undefined" ? {} : LEITURAS;
const temMarca = (n, qual) => marcas[qual].includes(chave(n));
const foraDeUso = n => temMarca(n, "fora");
const jaLido = n => temMarca(n, "lido");
const essencial = n => temMarca(n, "essencial");
const fichamento = n => leituras[chave(n)]?.fichamento;
const jaFichado = n => temMarca(n, "fichado") || !!fichamento(n);

const TEXTO_DISPONIVEL = {
  md: { nome: ".md", explica: "O texto completo está em .md." },
  pdf: { nome: "só PDF", explica: "Há PDF, mas não .md." },
  falta: { nome: "falta buscar", explica: "Não há PDF nem .md na pasta do projeto." },
};
const textoDe = n => ({ md: "md", pdf: "pdf" })[leituras[chave(n)]?.origem] || (n.pdf ? "pdf" : "falta");

function seloDoTexto(n) {
  const { nome, explica } = TEXTO_DISPONIVEL[textoDe(n)], selo = html("span", nome, "selo texto-" + textoDe(n));
  selo.title = explica;
  return selo;
}

/** So para quem saiu de uso. O motivo aparece no PRISMA. */
function motivoDeSair(n) {
  const rotulo = html("label", "Por que saiu de uso ", "motivo");
  rotulo.append(campoDeMotivo(marcas.motivos?.[chave(n)] || "", "Por que saiu de uso: " + n.curto, async valor => {
    try {
      recebe(await pede("marcar", { chave: chave(n), marca: "motivo", motivo: valor }));
      marcas = situacao.marcas;
    } catch (e) { abreDialogo("Não foi possível guardar", [html("p", e.message)]); }
  }));
  return rotulo;
}

/** "Usar" vem ligado: guarda-se so o que a pessoa tirou de uso. */
const CONTROLES = {
  fora: { nome: "Usar", ligado: n => !foraDeUso(n) },
  lido: { nome: "Já li", ligado: jaLido },
  essencial: { nome: "Essencial", ligado: essencial },
  fichado: { nome: "Fichado", ligado: jaFichado },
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
  if (qual === "fichado" && fichamento(n)) rotulo.title = "Achei o fichamento: " + fichamento(n);
  caixa.artigo = n;
  caixa.qual = qual;
  return rotulo;
}

async function marcaArtigo(n, qual, ligada) {
  try {
    recebe(await pede("marcar", { chave: chave(n), marca: qual, ligada: ligada ? "sim" : "" }));
    marcas = situacao.marcas;
  } catch (e) { abreDialogo("Não foi possível guardar", [html("p", e.message)]); }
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
