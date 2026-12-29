// Leitor de PDF. O desenho das paginas e a selecao sao do PDF.js, em pagina/pdfjs; os grifos ficam em uma camada nossa
const PASTA_DO_PDFJS = new URL("pdfjs/", document.baseURI).href;
const ESPERA_DA_SELECAO = 150, ESPERA_DA_PAGINA = 15000, PAGINAS_POR_GRIFO = 5, ESPERA_DO_ZOOM = 200, MENOR_ZOOM = .1, MAIOR_ZOOM = 25, AJUSTE = "page-width";
const CORES_DA_PAGINA = { branco: ["Branco", "#fff"], creme: ["Creme", "var(--fundo)"], sepia: ["Sépia", "#f1e2c0"], cinza: ["Cinza", "#e4e4e2"] };
const leitor = { artigo: null, doc: null, visor: null, avisos: null, textos: [], arquivo: "", alvo: null, marcado: null, trecho: null, vez: 0, recarregar: false };
let bibliotecaDoPdf, esperaSelecao;

function carregaBiblioteca() {
  bibliotecaDoPdf ??= (async () => {
    const pdfjs = globalThis.pdfjsLib = await import(PASTA_DO_PDFJS + "pdf.min.mjs"); // o visor procura por este nome
    pdfjs.GlobalWorkerOptions.workerSrc = PASTA_DO_PDFJS + "pdf.worker.min.mjs";
    return { pdfjs, pecas: await import(PASTA_DO_PDFJS + "pdf_viewer.mjs") };
  })();
  bibliotecaDoPdf.catch(() => { bibliotecaDoPdf = null; });
  return bibliotecaDoPdf;
}

/** Abre o PDF em um ponto: um item salvo, um texto a procurar ou so a pagina. */
function abreLeitor(chaveDoArtigo, alvo = null) {
  const n = artigoDaAnotacao(chaveDoArtigo);
  if (!n?.pdf) return abreDialogo("PDF não encontrado", [html("p", "Este artigo não tem PDF na pasta do projeto.")]);
  if (!temServidor) {
    const pagina = alvo?.pagina || itemDaAnotacao(alvo?.item)?.pagina;
    open(n.pdf + (pagina ? "#page=" + pagina : ""), "_blank", "noopener");
    return;
  }
  if ($("#dialogo").open) $("#dialogo").close();
  if (estado.modo !== "lei") estado.antesDoLeitor = estado.modo;
  if (estado.leitor?.artigo !== chave(n)) estado.leitor = { artigo: chave(n) };
  leitor.alvo = alvo;
  trocaModo("lei");
}

async function montaLeitor() {
  const n = artigoDaChave.get(estado.leitor.artigo);
  $("#titulo").textContent = n.curto;
  $("#outra-aba").href = "/pdf?chave=" + encodeURIComponent(chave(n));
  try {
    if (leitor.artigo !== chave(n)) await carregaPdf(n);
    else if (!leitor.doc) return;
    if (estado.modo === "lei" && leitor.artigo === chave(n)) await vaiParaAlvo();
  } catch (e) {
    if (leitor.artigo === chave(n)) leitor.artigo = null;
    avisaNoLeitor("Não foi possível abrir o PDF. " + (e.message || ""));
  }
}

const avisaNoLeitor = texto => { $("#aviso-do-leitor").textContent = texto; };

async function carregaPdf(n) {
  const vez = ++leitor.vez, antigo = leitor.doc;
  Object.assign(leitor, { artigo: chave(n), doc: null, textos: [], marcado: null });
  soltaTrecho();
  leitor.visor?.setDocument(null);
  antigo?.loadingTask.destroy();
  avisaNoLeitor("Abrindo o PDF…");
  const { pdfjs, pecas } = await carregaBiblioteca();
  if (vez !== leitor.vez) return;
  leitor.visor ||= criaVisor(pecas);
  const doc = await pdfjs.getDocument({ url: "/pdf?chave=" + encodeURIComponent(chave(n)), cMapUrl: PASTA_DO_PDFJS + "cmaps/", cMapPacked: true,
    standardFontDataUrl: PASTA_DO_PDFJS + "standard_fonts/", iccUrl: PASTA_DO_PDFJS + "iccs/", wasmUrl: PASTA_DO_PDFJS + "wasm/" }).promise;
  if (vez !== leitor.vez) return doc.loadingTask.destroy();
  leitor.arquivo = doc.fingerprints.filter(Boolean).join("-");
  leitor.visor.setDocument(doc);
  leitor.ligacoes.setDocument(doc);
  await leitor.visor.pagesPromise;
  if (vez !== leitor.vez) return;
  leitor.visor.currentScaleValue = Number(estado.zoomDoLeitor) ? estado.zoomDoLeitor : AJUSTE;
  leitor.doc = doc; // depois do zoom, que avisa a posicao da pagina 1 e apagaria a guardada
  $("#paginas-do-pdf").textContent = "de " + doc.numPages;
  $("#pagina-do-pdf").max = doc.numPages;
  avisaNoLeitor("");
  leitor.textos = leTextos(doc);
  if (itensDoArtigo(n).some(i => i.ancora && i.ancora.arquivo !== leitor.arquivo)) await reencontraTrechos(n);
}

const leTextos = doc => Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
  const { items } = await (await doc.getPage(i + 1)).getTextContent({ disableNormalization: true });
  return items.map(p => p.str + (p.hasEOL ? "\n" : "")).join("");
})).catch(() => []);

/** Poe as paginas em pixels inteiros da tela. No meio de um pixel, o navegador borra a letra. */
function alinhaPaginas() {
  const rolagem = $("#rolagem-do-pdf"), paginas = [...rolagem.querySelectorAll(".page")], falta = v => (Math.round(v * devicePixelRatio) / devicePixelRatio - v).toFixed(4) + "px";
  rolagem.style.top = "0";
  rolagem.style.top = falta(rolagem.getBoundingClientRect().top);
  for (const p of paginas) p.style.removeProperty("--acerto-x");
  const acertos = paginas.map(p => falta(p.getBoundingClientRect().left + p.clientLeft));
  paginas.forEach((p, i) => p.style.setProperty("--acerto-x", acertos[i]));
}

function criaVisor(pecas) {
  const eventBus = leitor.avisos = new pecas.EventBus(), linkService = leitor.ligacoes = new pecas.PDFLinkService({ eventBus, externalLinkTarget: pecas.LinkTarget.BLANK });
  const rolagem = $("#rolagem-do-pdf"), visor = new pecas.PDFViewer({ container: rolagem, viewer: rolagem.firstElementChild, eventBus, linkService, annotationMode: 1, annotationEditorMode: -1, enableSelectionRendering: false });
  linkService.setViewer(visor);
  eventBus.on("pagerendered", ({ pageNumber }) => desenhaGrifos(pageNumber));
  eventBus.on("textlayerrendered", ({ pageNumber }) => desenhaGrifos(pageNumber));
  eventBus.on("pagechanging", ({ pageNumber }) => { $("#pagina-do-pdf").value = pageNumber; });
  eventBus.on("scalechanging", ({ scale, presetValue }) => {
    $("#zoom-do-pdf").textContent = Math.round(scale * 100) + "%";
    estado.zoomDoLeitor = presetValue === AJUSTE ? AJUSTE : String(scale);
    alinhaPaginas();
  });
  eventBus.on("updateviewarea", ({ location: { pageNumber, left, top } }) => {
    if (leitor.doc && estado.leitor) estado.leitor.posicao = { pagina: pageNumber, esquerda: left, topo: top };
  });
  new ResizeObserver(() => {
    if (!rolagem.clientWidth || !leitor.doc) return;
    if (estado.zoomDoLeitor === AJUSTE) visor.currentScaleValue = AJUSTE;
    alinhaPaginas();
    visor.update();
  }).observe(rolagem);
  return visor;
}

async function vaiParaAlvo() {
  const { alvo } = leitor, { posicao } = estado.leitor, item = itemDaAnotacao(alvo?.item);
  leitor.alvo = null;
  if (item) return vaiParaItem(item);
  if (alvo?.texto) return vaiParaTexto(alvo.texto, alvo.pagina);
  if (alvo?.pagina) leitor.visor.scrollPageIntoView({ pageNumber: alvo.pagina });
  else if (posicao) leitor.visor.scrollPageIntoView({ pageNumber: posicao.pagina, destArray: [null, { name: "XYZ" }, posicao.esquerda, posicao.topo, null], allowNegativeOffset: true });
}

async function vaiParaItem(item) {
  if (!item.ancora) return;
  if (item.ancora.arquivo === leitor.arquivo) marcaNoPdf(item.pagina, item.ancora.retangulos);
  else await vaiParaTexto(item.citado || item.texto, item.pagina, item.ancora.antes);
}

/** Rola ate o trecho, deixa ele no terco de cima da tela e contorna. O contorno sai no proximo clique. */
function marcaNoPdf(pagina, retangulos) {
  const vista = leitor.visor.getPageView(pagina - 1), rolagem = $("#rolagem-do-pdf"), antes = leitor.marcado?.pagina;
  if (!vista) return avisaNoLeitor(`O PDF não tem mais a página ${pagina}.`);
  const cantos = retangulos.map(r => cantosNaTela(vista, r)), topo = Math.min(...cantos.flatMap(c => [c[1], c[3]])), esquerda = Math.min(...cantos.flatMap(c => [c[0], c[2]]));
  rolagem.scrollTo(Math.max(0, esquerda - rolagem.clientWidth / 4), vista.div.offsetTop + topo - rolagem.clientHeight / 3);
  leitor.marcado = { pagina, retangulos };
  if (antes) desenhaGrifos(antes);
  desenhaGrifos(pagina);
  avisaNoLeitor("");
}

async function paginaDoTexto(texto, provavel, antes = "") {
  const textos = await leitor.textos, ordem = [...textos.keys()].sort((a, b) => Math.abs(a + 1 - provavel) - Math.abs(b + 1 - provavel));
  const inteiro = achata(antes + texto).letras, so = achata(texto).letras, comeco = so.slice(0, COMECO_PARA_ACHAR), letras = textos.map(t => achata(t).letras);
  for (const alvo of [inteiro, so, comeco]) {
    const i = alvo ? ordem.find(p => letras[p].includes(alvo)) : undefined;
    if (i !== undefined) return i + 1;
  }
  return null;
}

async function vaiParaTexto(texto, provavel, antes) {
  const { vez } = leitor, pagina = await paginaDoTexto(texto, provavel || 1, antes);
  if (vez !== leitor.vez) return;
  leitor.visor.scrollPageIntoView({ pageNumber: pagina || Math.min(provavel || 1, leitor.doc.numPages) });
  const camada = pagina && await camadaPronta(pagina);
  if (vez !== leitor.vez) return;
  const retangulos = camada && procuraNaPagina(pagina, camada, texto, antes);
  if (retangulos?.length) marcaNoPdf(pagina, retangulos);
  else avisaNoLeitor("Não achei o trecho exato neste PDF. Ele abriu na página mais provável.");
}

function procuraNaPagina(pagina, camada, texto, antes) {
  const mapa = mapaDaPagina(camada), achado = achaNoTexto(mapa.texto, texto, antes);
  return achado && retangulosNoPdf(leitor.visor.getPageView(pagina - 1), camada, mapa, achado);
}

/** A camada de texto so existe nas paginas perto da tela. */
function camadaDeTexto(pagina) {
  const camada = leitor.visor.getPageView(pagina - 1)?.div.querySelector(".textLayer");
  return camada?.querySelector(".endOfContent") && !camada.hidden ? camada : null;
}

function camadaPronta(pagina) {
  const pronta = camadaDeTexto(pagina);
  if (pronta) return pronta;
  return new Promise(pronto => {
    const termina = () => {
      leitor.avisos.off("textlayerrendered", confere);
      clearTimeout(limite);
      pronto(camadaDeTexto(pagina));
    };
    const confere = ({ pageNumber }) => { if (pageNumber === pagina) termina(); }, limite = setTimeout(termina, ESPERA_DA_PAGINA);
    leitor.avisos.on("textlayerrendered", confere);
  });
}

/** O arquivo mudou desde o grifo: a pagina de cada trecho e procurada pelo texto. */
async function reencontraTrechos(n) {
  const { vez } = leitor, mudados = itensDoArtigo(n).filter(i => i.ancora && i.ancora.arquivo !== leitor.arquivo);
  const achados = await Promise.all(mudados.map(async i => [i.id, await paginaDoTexto(i.citado || i.texto, i.pagina, i.ancora.antes)]));
  if (vez !== leitor.vez) return;
  leitor.reencontrados = new Map(achados);
  leitor.reencontrados.forEach(pagina => pagina && desenhaGrifos(pagina));
}

function lugaresNaPagina(pagina) {
  return itensDoArtigo(artigoDaChave.get(leitor.artigo)).filter(i => i.ancora).flatMap(item => {
    if (item.ancora.arquivo === leitor.arquivo) return item.pagina === pagina ? [{ item, retangulos: item.ancora.retangulos }] : [];
    if (leitor.reencontrados?.get(item.id) !== pagina) return [];
    const camada = camadaDeTexto(pagina), retangulos = camada && procuraNaPagina(pagina, camada, item.citado || item.texto, item.ancora.antes);
    return retangulos ? [{ item, retangulos }] : [];
  });
}

const cantosNaTela = ({ viewport }, [x1, y1, x2, y2]) => [...viewport.convertToViewportPoint(x1, y1), ...viewport.convertToViewportPoint(x2, y2)];

/** Medidas em porcentagem da pagina, para acompanhar o zoom ate o PDF.js redesenhar. */
function caixaNaPagina(vista, retangulo, classe) {
  const { viewport } = vista, [x1, y1, x2, y2] = cantosNaTela(vista, retangulo), caixa = html("div", null, classe), parte = (valor, total) => 100 * valor / total + "%";
  Object.assign(caixa.style, { left: parte(Math.min(x1, x2), viewport.width), top: parte(Math.min(y1, y2), viewport.height), width: parte(Math.abs(x2 - x1), viewport.width), height: parte(Math.abs(y2 - y1), viewport.height) });
  return caixa;
}

function desenhaGrifos(pagina) {
  const vista = leitor.visor?.getPageView(pagina - 1), tela = vista?.div.querySelector(".canvasWrapper");
  if (!tela || !leitor.artigo) return;
  vista.div.querySelector(".grifos")?.remove();
  const camada = html("div", null, "grifos"), { marcado } = leitor;
  for (const { item, retangulos } of lugaresNaPagina(pagina)) for (const r of retangulos) {
    const caixa = caixaNaPagina(vista, r, item.tipo === "citation" ? "grifo" : "grifo de-nota");
    caixa.dataset.id = item.id;
    caixa.style.setProperty("--grifo", corDoItem(item));
    camada.append(caixa);
  }
  if (marcado?.pagina === pagina) camada.append(...marcado.retangulos.map(r => caixaNaPagina(vista, r, "marcado")));
  tela.after(camada);
}

function redesenhaGrifos() {
  for (let i = 1; i <= (leitor.doc?.numPages || 0); i++) desenhaGrifos(i);
}

/** Junta, por pagina, o texto e a posicao do que esta selecionado agora. */
async function leSelecao() {
  const selecao = getSelection();
  if (!leitor.doc || !selecao.rangeCount || selecao.isCollapsed) return null;
  const faixa = selecao.getRangeAt(0).cloneRange();
  if (!$("#rolagem-do-pdf").contains(faixa.commonAncestorContainer)) return null;
  const partes = [];
  for (let pagina = 1; pagina <= leitor.doc.numPages; pagina++) {
    const camada = camadaDeTexto(pagina);
    if (!camada || !faixa.intersectsNode(camada)) continue;
    const mapa = mapaDaPagina(camada), pedaco = selecaoNoTexto(mapa, faixa);
    if (!pedaco || !mapa.texto.slice(...pedaco).trim()) continue;
    partes.push({ pagina, mapa, pedaco, retangulos: retangulosNoPdf(leitor.visor.getPageView(pagina - 1), camada, mapa, pedaco) });
  }
  if (!partes.some(p => p.retangulos.length)) return null;
  const { arquivo, artigo } = leitor, tudo = (await leitor.textos).join("\n"), limpa = texto => textoCorrido(texto, tudo);
  const trechos = partes.filter(p => p.retangulos.length).map(({ pagina, mapa: { texto }, pedaco: [de, ate], retangulos }) => ({ pagina, retangulos, arquivo, texto: limpa(texto.slice(de, ate)),
    antes: limpa(texto.slice(Math.max(0, de - LETRAS_EM_VOLTA), de)).slice(-LETRAS_EM_VOLTA), depois: limpa(texto.slice(ate, ate + LETRAS_EM_VOLTA)).slice(0, LETRAS_EM_VOLTA) }));
  const { mapa: primeira, pedaco: [de] } = partes[0], { mapa: ultima, pedaco: [, ate] } = partes.at(-1);
  const entorno = `${limpa(primeira.texto.slice(Math.max(0, de - LETRAS_DO_ENTORNO), de))} [TRECHO] ${limpa(ultima.texto.slice(ate, ate + LETRAS_DO_ENTORNO))}`;
  return { artigo, trechos, texto: trechos.map(t => t.texto).join(" "), entorno, faixa };
}

async function mudouSelecao() {
  const trecho = estado.modo === "lei" ? await leSelecao() : null;
  if (!trecho || trecho.artigo !== leitor.artigo) return escondeBarraDoGrifo();
  leitor.escolha = null;
  leitor.trecho = trecho;
  mostraBarraDoGrifo();
  atualizaPainelDoLeitor();
}

function soltaTrecho() {
  leitor.escolha = null;
  leitor.trecho = null;
  escondeBarraDoGrifo();
  atualizaPainelDoLeitor();
}

const escondeBarraDoGrifo = () => { $("#barra-do-grifo").hidden = true; };

function mostraBarraDoGrifo() {
  const barra = $("#barra-do-grifo"), { trechos } = leitor.trecho;
  const grupo = escolhaDeGrupo(estado.grupoDoTrecho, id => { estado.grupoDoTrecho = id; mostraBarraDoGrifo(); });
  const perguntar = botao("Perguntar", "usa-claude", () => { escondeBarraDoGrifo(); $("#duvida-do-leitor").focus(); });
  barra.replaceChildren(...(trechos.length > PAGINAS_POR_GRIFO ? [html("span", `Selecione até ${PAGINAS_POR_GRIFO} páginas.`, "s")] : [botoesDeCor(null, grifaSelecao), grupo]), perguntar);
  barra.hidden = false;
  posicionaBarraDoGrifo();
}

function posicionaBarraDoGrifo() {
  const barra = $("#barra-do-grifo");
  if (barra.hidden || !leitor.trecho) return;
  const linhas = [...leitor.trecho.faixa.getClientRects()].filter(r => r.width), tela = $("#rolagem-do-pdf").getBoundingClientRect(), ultima = linhas.at(-1);
  if (!ultima) return;
  const { width, height } = barra.getBoundingClientRect(), embaixo = ultima.bottom + 8;
  barra.style.left = Math.max(tela.left + 8, Math.min(ultima.right - width / 2, tela.right - width - 8)) + "px";
  barra.style.top = Math.max(tela.top + 8, Math.min(embaixo, tela.bottom - height - 8)) + "px";
}

async function grifaSelecao(cor) {
  const { artigo, trechos } = leitor.trecho;
  if (!await mudaAnotacoes("grifar", { artigo, cor, grupo: estado.grupoDoTrecho, trechos })) return;
  getSelection().removeAllRanges();
  escondeBarraDoGrifo();
}

function atualizaAnotacoesDoLeitor() {
  redesenhaGrifos();
  atualizaPainelDoLeitor();
}

/** O grifo clicado vira o trecho selecionado, com a pagina em volta, como se tivesse sido selecionado de novo. */
async function escolheGrifo(id) {
  const item = itemDaAnotacao(id), { artigo, vez } = leitor, texto = item.citado || item.texto;
  const pagina = item.ancora.arquivo === leitor.arquivo ? item.pagina : leitor.reencontrados?.get(id) || item.pagina, lugar = lugaresNaPagina(pagina).find(l => l.item === item);
  if (lugar) {
    leitor.marcado = { pagina, retangulos: lugar.retangulos };
    desenhaGrifos(pagina);
  }
  const escolha = leitor.escolha = {}, textos = await leitor.textos; // outro clique, ou outra selecao, vale mais que este
  if (vez !== leitor.vez || escolha !== leitor.escolha) return;
  const daPagina = textos[pagina - 1] || "", achado = achaNoTexto(daPagina, texto, item.ancora.antes), limpa = t => textoCorrido(t, textos.join("\n"));
  const [antes, depois] = achado ? [daPagina.slice(Math.max(0, achado[0] - LETRAS_DO_ENTORNO), achado[0]), daPagina.slice(achado[1], achado[1] + LETRAS_DO_ENTORNO)] : [item.ancora.antes, item.ancora.depois];
  leitor.trecho = { artigo, item: id, texto, entorno: `${limpa(antes)} [TRECHO] ${limpa(depois)}`, trechos: [{ ...item.ancora, pagina: item.pagina, texto }] };
  atualizaPainelDoLeitor();
  $("#ficha").scrollTop = 0;
}

/** Clicar em um grifo escolhe o trecho dele para perguntar. A camada de texto fica por cima, entao o alvo e achado pela posicao. */
function clicouNaPagina(ev) {
  if (!getSelection().isCollapsed || ev.target.closest("a")) return;
  const { marcado } = leitor;
  if (marcado) {
    leitor.marcado = null;
    desenhaGrifos(marcado.pagina);
  }
  const grifo = [...document.querySelectorAll("#rolagem-do-pdf .grifo")].findLast(g => {
    const r = g.getBoundingClientRect();
    return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  });
  if (grifo) escolheGrifo(grifo.dataset.id);
}

/** A cor entra por cima da pagina ja desenhada: o branco vira a cor escolhida, e o preto e as figuras continuam. */
function pintaPagina(cor) {
  $("#rolagem-do-pdf").style.setProperty("--cor-da-pagina", CORES_DA_PAGINA[cor][1]);
  for (const b of $("#cor-da-pagina").children) b.setAttribute("aria-pressed", b.dataset.cor === cor);
}

function preparaCoresDaPagina() {
  $("#cor-da-pagina").append(...Object.entries(CORES_DA_PAGINA).map(([cor, [nome, valor]]) => {
    const b = botao("", "cor-do-grifo", () => { localStorage.setItem("corDaPagina", cor); pintaPagina(cor); });
    b.dataset.cor = cor;
    b.title = nome;
    b.setAttribute("aria-label", nome);
    b.style.setProperty("--grifo", valor);
    return b;
  }));
  const salva = localStorage.getItem("corDaPagina");
  pintaPagina(Object.hasOwn(CORES_DA_PAGINA, salva) ? salva : "creme");
}

function preparaLetraForte() {
  const caixa = $("#letra-forte"), aplica = () => $("#rolagem-do-pdf").classList.toggle("letra-forte", caixa.checked);
  caixa.checked = localStorage.getItem("letraForte") !== "nao";
  caixa.onchange = () => { localStorage.setItem("letraForte", caixa.checked ? "sim" : "nao"); aplica(); };
  aplica();
}

/** A pinca no touchpad chega como roda com Ctrl. Sem isto, o navegador so estica a imagem pronta; aqui, o PDF.js redesenha a pagina no tamanho novo. */
function preparaPinca() {
  const rolagem = $("#rolagem-do-pdf"), entre = (menor, valor, maior) => Math.max(menor, Math.min(maior, valor));
  let fator = 1, quadro = 0, ponto;
  const aplica = () => {
    quadro = 0;
    const { visor, doc } = leitor;
    if (!doc) { fator = 1; return; }
    const { left, top } = rolagem.getBoundingClientRect(), querido = entre(MENOR_ZOOM, visor.currentScale * fator, MAIOR_ZOOM);
    visor.updateScale({ scaleFactor: querido / visor.currentScale, drawingDelay: ESPERA_DO_ZOOM, origin: [ponto[0] - left, ponto[1] - top] });
    fator = querido / visor.currentScale; // o PDF.js arredonda o zoom; a sobra fica para o proximo movimento
  };
  rolagem.addEventListener("wheel", ev => {
    if (!ev.ctrlKey) return;
    ev.preventDefault();
    if (!leitor.doc) return;
    fator *= Math.exp(-entre(-20, ev.deltaMode ? ev.deltaY * 20 : ev.deltaY, 20) / 100); // a roda do mouse da saltos bem maiores que a pinca
    ponto = [ev.clientX, ev.clientY];
    quadro ||= requestAnimationFrame(aplica);
  }, { passive: false });
}

function preparaLeitor() {
  preparaPinca();
  preparaCoresDaPagina();
  preparaLetraForte();
  const vai = numero => { if (leitor.doc && numero >= 1 && numero <= leitor.doc.numPages) leitor.visor.currentPageNumber = numero; };
  $("#volta-do-leitor").onclick = () => trocaModo(estado.antesDoLeitor in VISTAS ? estado.antesDoLeitor : "art");
  $("#pagina-do-pdf").onchange = ev => vai(Number(ev.target.value));
  $("#menos-zoom").onclick = () => leitor.doc && leitor.visor.decreaseScale();
  $("#mais-zoom").onclick = () => leitor.doc && leitor.visor.increaseScale();
  $("#ajusta-zoom").onclick = () => { if (leitor.doc) leitor.visor.currentScaleValue = AJUSTE; };
  $("#rolagem-do-pdf").addEventListener("click", clicouNaPagina);
  $("#rolagem-do-pdf").addEventListener("scroll", posicionaBarraDoGrifo, { passive: true });
  let apertado = false;
  const espera = () => {
    clearTimeout(esperaSelecao);
    if (!apertado && estado.modo === "lei") esperaSelecao = setTimeout(mudouSelecao, ESPERA_DA_SELECAO);
  };
  $("#rolagem-do-pdf").addEventListener("pointerdown", () => { apertado = true; escondeBarraDoGrifo(); });
  for (const fim of ["pointerup", "pointercancel"]) addEventListener(fim, () => { if (apertado) { apertado = false; espera(); } });
  document.addEventListener("selectionchange", () => { if (!$("#barra-do-grifo").contains(document.activeElement)) espera(); });
  addEventListener("keydown", ev => { if (ev.key === "Escape") escondeBarraDoGrifo(); });
}
