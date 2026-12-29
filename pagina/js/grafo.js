const LARGURA_ROTULO = 112, ALTURA_ROTULO = 44, ALTURA_LINHA_SOLTOS = 52, PASSOS_LAYOUT = 600;

const citadoPor = nos.map(n => citacoes.filter(e => e.para === n.id).length);
const raio = n => 7 + 2.2 * Math.sqrt(citadoPor[n.id]);
const arestas = () => ({ cit: () => citacoes, ref: () => comuns.filter(e => e.peso >= +$("#min").value) })[estado.modo]();
const TITULO_FAIXA = { cit: "No citation to or from another article in the project", ref: "Below the minimum of shared references" };
const TAMANHO = " Size: how many articles in the project cite it.";
const NOTAS = {
  cit: "Arrow: points from the citing article to the cited one." + TAMANHO,
  ref: "Thicker line: more shared references." + TAMANHO,
};
let posicoes = [], alturaDesenhada = 0, arrastou = false;

/** Layout por forcas: artigos se repelem, arestas atraem. Os sem aresta ficam em uma faixa embaixo. */
function calculaLayout(ars, W, H) {
  const ligados = new Set(ars.flatMap(e => [e.de, e.para]));
  const soltos = nos.filter(n => !ligados.has(n.id)), vivos = nos.filter(n => ligados.has(n.id));
  const faixa = alturaDaFaixa(soltos, W);
  const altura = Math.max(H - faixa, 120);
  const p = nos.map((_, i) => ({
    x: W / 2 + Math.cos(i * 2.4) * (30 + i * 6),
    y: altura / 2 + Math.sin(i * 2.4) * (20 + i * 5),
  }));
  const k = 0.8 * Math.sqrt(W * altura / Math.max(vivos.length, 1));
  const indice = new Map(vivos.map((n, i) => [n.id, i]));
  for (let t = 0; t < PASSOS_LAYOUT; t++) {
    const forcas = vivos.map(() => [0, 0]);
    repele(vivos, p, k, forcas);
    atrai(ars, p, k, forcas, indice);
    const passoMaximo = 26 * (1 - t / PASSOS_LAYOUT) + .3;
    vivos.forEach((n, i) => {
      const q = p[n.id], f = forcas[i];
      f[0] += (W / 2 - q.x) * .5;
      f[1] += (altura / 2 - q.y) * .9;
      const m = Math.hypot(...f) || 1, s = Math.min(m, passoMaximo) / m;
      q.x = Math.min(W - 60, Math.max(60, q.x + f[0] * s));
      q.y = Math.min(altura - 34, Math.max(26, q.y + f[1] * s));
    });
  }
  posicionaSoltos(p, soltos, W, H, faixa);
  return { posicoes: p, temSoltos: soltos.length > 0, yFaixa: altura + 12 };
}

const colunasDaFaixa = W => Math.max(1, Math.floor((W - 40) / 130));
const alturaDaFaixa = (soltos, W) => soltos.length ? 60 + Math.ceil(soltos.length / colunasDaFaixa(W)) * ALTURA_LINHA_SOLTOS : 30;

function posicionaSoltos(p, soltos, W, H, faixa) {
  const porLinha = Math.min(soltos.length, colunasDaFaixa(W)) || 1;
  soltos.forEach((n, i) => p[n.id] = {
    x: (W / porLinha) * (i % porLinha + .5),
    y: H - faixa + 40 + Math.floor(i / porLinha) * ALTURA_LINHA_SOLTOS,
  });
}

function repele(vivos, p, k, forcas) {
  for (let i = 0; i < vivos.length; i++) for (let j = i + 1; j < vivos.length; j++) {
    const a = p[vivos[i].id], b = p[vivos[j].id];
    const dx = a.x - b.x || .1, dy = a.y - b.y || .1, m = Math.hypot(dx, dy);
    let f = k * k / m;
    if (Math.abs(dx) < LARGURA_ROTULO && Math.abs(dy) < ALTURA_ROTULO) f += 260;
    forcas[i][0] += dx / m * f; forcas[i][1] += dy / m * f;
    forcas[j][0] -= dx / m * f; forcas[j][1] -= dy / m * f;
  }
}

function atrai(ars, p, k, forcas, indice) {
  ars.forEach(e => {
    const i = indice.get(e.de), j = indice.get(e.para);
    const dx = p[e.de].x - p[e.para].x, dy = p[e.de].y - p[e.para].y;
    const m = Math.hypot(dx, dy) || .1, f = m * m / k * .28;
    forcas[i][0] -= dx / m * f; forcas[i][1] -= dy / m * f;
    forcas[j][0] += dx / m * f; forcas[j][1] += dy / m * f;
  });
}

const separaGrupos = () => !VISTAS[estado.modo].painel && $("#separar").checked;

/** Divide a area entre os grupos, na proporcao do numero de artigos: corta o lado mais comprido, com folga para a largura, porque os nomes sao largos. */
function areasDosGrupos(grupos, area) {
  if (grupos.length < 2) return grupos.map(g => ({ g, ...area }));
  const peso = g => g.artigos.size + 2, total = grupos.reduce((s, g) => s + peso(g), 0);
  let corte = 0, antes = 0;
  while (corte < grupos.length - 1 && (!corte || antes + peso(grupos[corte]) / 2 < total / 2)) antes += peso(grupos[corte++]);
  const { x, y, w, h } = area, parte = antes / total;
  const [a, b] = w > 1.25 * h ? [{ x, y, w: w * parte, h }, { x: x + w * parte, y, w: w * (1 - parte), h }]
    : [{ x, y, w, h: h * parte }, { x, y: y + h * parte, w, h: h * (1 - parte) }];
  return [...areasDosGrupos(grupos.slice(0, corte), a), ...areasDosGrupos(grupos.slice(corte), b)];
}

/** Cada grupo tem a sua area; dentro dela, so as ligacoes do proprio grupo aproximam os artigos. */
function calculaGrupos(ars, W, H) {
  const p = nos.map(() => ({ x: 0, y: 0 }));
  const grupos = GRUPOS[estado.cores].filter(g => !estado.gruposOcultos.has(g)).sort((a, b) => b.artigos.size - a.artigos.size);
  const areas = areasDosGrupos(grupos, { x: 6, y: 6, w: W - 12, h: H - 12 });
  areas.forEach(({ g, x, y, w, h }) => {
    const dentro = nos.filter(n => g.artigos.has(n.id)), indice = new Map(dentro.map((n, i) => [n.id, i]));
    const proprias = ars.filter(e => indice.has(e.de) && indice.has(e.para));
    const esquerda = x + 76, direita = Math.max(esquerda, x + w - 76), topo = y + 58, fundo = Math.max(topo, y + h - 38);
    const cx = (esquerda + direita) / 2, cy = (topo + fundo) / 2, k = .8 * Math.sqrt((direita - esquerda + 60) * (fundo - topo + 40) / dentro.length);
    dentro.forEach((n, i) => p[n.id] = { x: cx + Math.cos(i * 2.4) * (10 + i * 8), y: cy + Math.sin(i * 2.4) * (8 + i * 6) });
    for (let t = 0; t < PASSOS_LAYOUT; t++) {
      const forcas = dentro.map(() => [0, 0]), passoMaximo = 20 * (1 - t / PASSOS_LAYOUT) + .3;
      repele(dentro, p, k, forcas);
      atrai(proprias, p, k, forcas, indice);
      dentro.forEach((n, i) => {
        const q = p[n.id], f = [forcas[i][0] + (cx - q.x) * .4, forcas[i][1] + (cy - q.y) * .4];
        const m = Math.hypot(...f) || 1, s = Math.min(m, passoMaximo) / m;
        q.x = Math.min(direita, Math.max(esquerda, q.x + f[0] * s));
        q.y = Math.min(fundo, Math.max(topo, q.y + f[1] * s));
      });
    }
  });
  return { posicoes: p, areas };
}

/** Avisos e botoes mudam a altura livre. Redesenha para caber, a menos que a pessoa ja tenha arrastado artigos. */
function ajustaAltura() {
  if (!VISTAS[estado.modo].painel && !arrastou && $("#tela").getBoundingClientRect().height !== alturaDesenhada) desenhaGrafo();
}

function desenhaArea({ g, x, y, w, h }) {
  const area = svg("g", { class: "area" }), cabem = Math.floor((w - 60) / 8.7);
  const curto = g.nome.length > cabem ? g.nome.slice(0, Math.max(cabem - 1, 1)).trimEnd() + "…" : g.nome;
  const nome = svg("text", { x: x + 18, y: y + 26 }, `${curto} (${g.artigos.size})`);
  area.append(svg("title", {}, g.nome), svg("rect", { x: x + 4, y: y + 4, width: Math.max(w - 8, 0), height: Math.max(h - 8, 0), rx: 12, style: `--cor:${g.cor}` }), nome);
  return area;
}

function desenhaGrafo() {
  $("#nota").textContent = NOTAS[estado.modo]; // antes de medir: a nota ocupa espaco
  const W = $("#tela").clientWidth, H = $("#tela").getBoundingClientRect().height;
  const ars = arestas(), separados = separaGrupos(), layout = (separados ? calculaGrupos : calculaLayout)(ars, W, H), mundo = $("#mundo");
  posicoes = layout.posicoes;
  alturaDesenhada = H;
  arrastou = false;
  $("#g").style.height = H + "px"; // se a barra de aviso abrir, a tela rola em vez de cortar o desenho
  mundo.replaceChildren(...(layout.areas || []).map(desenhaArea), ...ars.map(desenhaAresta));
  mundo.classList.toggle("separado", separados);
  if (layout.temSoltos) mundo.append(svg("text", { x: 16, y: layout.yFaixa, class: "faixa" }, TITULO_FAIXA[estado.modo]));
  mundo.append(...nos.map(desenhaNo));
  posiciona();
  realcaGrafo();
}

function desenhaAresta(e) {
  const comSeta = estado.modo === "cit";
  const linha = svg("path", { class: "ar", "stroke-width": comSeta ? 1.2 : Math.min(6, 1 + e.peso / 5) });
  if (comSeta) linha.setAttribute("marker-end", "url(#seta)");
  linha.aresta = e;
  linha.classList.toggle("entre", grupoDe(nos[e.de]) !== grupoDe(nos[e.para]));
  return linha;
}

function desenhaNo(n) {
  const g = svg("g", { class: "no", tabindex: 0, role: "button", "aria-label": n.curto + ": " + n.titulo });
  g.no = n;
  g.append(svg("circle", { r: 18, fill: "transparent" }), simbolo(grupoDe(n), raio(n)),
    svg("text", { y: raio(n) + 14 }, n.curto + (n.nrefs ? "" : " (no data)")));
  permiteArrastar(g, n);
  g.onkeydown = ev => {
    if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); seleciona(n.id); }
  };
  return g;
}

function permiteArrastar(g, n) {
  let inicio = null, moveu = false;
  g.onpointerdown = ev => {
    moveu = false;
    g.setPointerCapture(ev.pointerId); inicio = ev;
  };
  g.onpointerup = () => inicio = null;
  g.onpointermove = ev => {
    const area = $("#g").getBoundingClientRect(), x = ev.clientX - area.left, y = ev.clientY - area.top;
    if (inicio) moveu ||= Math.hypot(ev.clientX - inicio.clientX, ev.clientY - inicio.clientY) > 4;
    if (inicio && moveu) { arrastou = true; posicoes[n.id] = { x, y }; posiciona(); }
    mostraDica(n, ev);
  };
  g.onpointerleave = escondeDica;
  g.onclick = () => { if (!moveu) seleciona(n.id); };
}

const escondeDica = () => $("#dica").style.display = "none";

function mostraDica(n, ev) {
  const dica = $("#dica"), folga = 14, margem = 8;
  dica.textContent = `${n.titulo} (${n.veiculo || "no venue"}, ${n.ano ?? "no year"})`;
  dica.style.display = "block";
  const { width, height } = dica.getBoundingClientRect(), { clientWidth, clientHeight } = document.documentElement;
  const abaixo = ev.clientY + folga, cabeAbaixo = abaixo + height + margem <= clientHeight;
  dica.style.left = Math.max(margem, Math.min(ev.clientX + folga, clientWidth - width - margem)) + "px";
  dica.style.top = Math.max(margem, cabeAbaixo ? abaixo : ev.clientY - folga - height) + "px";
}

function posiciona() {
  document.querySelectorAll(".no").forEach(g => {
    const { x, y } = posicoes[g.no.id];
    g.setAttribute("transform", `translate(${x} ${y})`);
  });
  document.querySelectorAll(".ar").forEach(linha => {
    const { de, para } = linha.aresta, a = posicoes[de], b = posicoes[para];
    const m = Math.hypot(b.x - a.x, b.y - a.y) || 1, folga = raio(nos[para]) * 1.2 + 3;
    linha.setAttribute("d", `M${a.x} ${a.y}L${b.x - (b.x - a.x) / m * folga} ${b.y - (b.y - a.y) / m * folga}`);
  });
}

function realcaGrafo() {
  const busca = textoBuscado(), sel = estado.selecionado, temSelecao = sel != null;
  const vizinhos = new Set([sel]);
  arestas().forEach(e => {
    if (e.de === sel) vizinhos.add(e.para);
    if (e.para === sel) vizinhos.add(e.de);
  });
  document.querySelectorAll(".no").forEach(g => {
    const n = g.no;
    g.style.display = estaOculto(n) ? "none" : "";
    g.classList.toggle("sel", n.id === sel);
    g.classList.toggle("fora", foraDeUso(n));
    g.classList.toggle("apaga", !casaComBusca(n, busca) || (temSelecao && !busca && !vizinhos.has(n.id)));
  });
  document.querySelectorAll(".ar").forEach(linha => {
    const { de, para } = linha.aresta, tocaSelecao = de === sel || para === sel;
    linha.style.display = [de, para].some(i => estaOculto(nos[i])) ? "none" : "";
    linha.classList.toggle("viva", tocaSelecao);
    linha.classList.toggle("apaga", (temSelecao && !tocaSelecao) || !!busca);
  });
}
