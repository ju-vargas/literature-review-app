// marcas.js, ao lado do index, so existe depois da primeira marca
let marcas = typeof MARCAS === "undefined" ? { fora: [], lido: [] } : MARCAS;
const temMarca = (n, qual) => marcas[qual].includes(chave(n));
const foraDeUso = n => temMarca(n, "fora");
const jaLido = n => temMarca(n, "lido");

/** "Usar" vem ligado: guarda-se so o que a pessoa tirou de uso. */
const CONTROLES = {
  fora: { nome: "Usar", ligado: n => !foraDeUso(n) },
  lido: { nome: "Já li", ligado: jaLido },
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
  caixa.disabled = !temServidor;
  caixa.artigo = n;
  caixa.qual = qual;
  return rotulo;
}

async function marcaArtigo(n, qual, ligada) {
  try {
    situacao = await pede("marcar", { chave: chave(n), marca: qual, ligada: ligada ? "sim" : "" });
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
