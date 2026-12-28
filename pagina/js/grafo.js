const LARGURA_ROTULO = 105, ALTURA_ROTULO = 44, ALTURA_LINHA_SOLTOS = 52, PASSOS_LAYOUT = 600;

const poligono = (lados, r, inicio) => "M" + Array.from({ length: lados }, (_, i) => {
  const a = inicio + i * 2 * Math.PI / lados;
  return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
}).join("L") + "z";

// Uma forma por tema: a cor sozinha nao basta para separar seis temas
const FORMAS = [
  r => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`,
  r => poligono(4, r * 1.2, Math.PI / 4),
  r => poligono(3, r * 1.35, -Math.PI / 2),
  r => poligono(4, r * 1.25, 0),
  r => poligono(6, r * 1.1, 0),
  r => poligono(3, r * 1.35, Math.PI / 2),
];

// Do setimo tema em diante a forma se repete com outra cor; o par so se repete depois de 36 temas
const CORES = 6;
const formaDoTema = (i, r) => FORMAS[i % FORMAS.length](r);
const corDoTema = i => `var(--c${(i + Math.floor(i / FORMAS.length)) % CORES})`;

const citadoPor = nos.map(n => citacoes.filter(e => e.para === n.id).length);
const raio = n => 7 + 2.2 * Math.sqrt(citadoPor[n.id]);
const arestas = () => ({ cit: () => citacoes, ref: () => comuns.filter(e => e.peso >= +$("#min").value), tem: () => ligacoesNoTempo })[estado.modo]();
const SEM_CITACAO = "Sem citação de ou para outro artigo do acervo (têm referências coletadas)";
const TITULO_FAIXA = { cit: SEM_CITACAO, ref: "Abaixo do mínimo de referências em comum", tem: SEM_CITACAO };
const TAMANHO = " Tamanho: quantos artigos do acervo o citam.";
const NOTAS = {
  cit: "Seta: quem cita aponta para quem é citado." + TAMANHO,
  ref: "Linha mais grossa: mais referências em comum." + TAMANHO,
  tem: "Seta: do artigo citado para o que o cita. Linha grossa: caminho principal. Citações indiretas aparecem ao escolher um artigo." + TAMANHO,
};
let posicoes = [], rotas = new Map();

/** Layout por forcas: artigos se repelem, arestas atraem. Os sem aresta ficam em uma faixa embaixo. */
function calculaLayout(ars, W, H) {
  const ligados = new Set(ars.flatMap(e => [e.de, e.para]));
  const soltos = nos.filter(n => !ligados.has(n.id)), vivos = nos.filter(n => ligados.has(n.id));
  const faixa = alturaDaFaixa(soltos, W);
  const altura = H - faixa;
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

function desenhaGrafo() {
  $("#tela").classList.toggle("com-rolagem", estado.modo === "tem");
  const W = $("#tela").clientWidth, H = $("#tela").getBoundingClientRect().height, noTempo = estado.modo === "tem";
  const ars = arestas(), layout = noTempo ? calculaLinhaDoTempo(W, H) : calculaLayout(ars, W, H), mundo = $("#mundo");
  $("#g").style.height = noTempo ? layout.altura + "px" : "";
  posicoes = layout.posicoes;
  rotas = layout.rotas || new Map();
  mundo.replaceChildren(...(noTempo ? desenhaAnos(layout.linhas, W) : []), ...ars.map(desenhaAresta));
  if (layout.temSoltos) mundo.append(svg("text", { x: 16, y: layout.yFaixa, class: "faixa" }, TITULO_FAIXA[estado.modo]));
  mundo.append(...nos.map(desenhaNo));
  $("#nota").textContent = NOTAS[estado.modo];
  posiciona();
  realcaGrafo();
}

function desenhaAresta(e) {
  const comSeta = estado.modo !== "ref", largura = e.principal ? 3.5 : 1.2;
  const linha = svg("path", { class: e.principal ? "ar principal" : "ar", "stroke-width": comSeta ? largura : Math.min(6, 1 + e.peso / 5) });
  if (comSeta) linha.setAttribute("marker-end", "url(#seta)");
  linha.aresta = e;
  return linha;
}

function desenhaNo(n) {
  const i = TEMAS.indexOf(n.tema);
  const g = svg("g", { class: "no", tabindex: 0, role: "button", "aria-label": n.curto + ": " + n.titulo });
  g.no = n;
  g.append(svg("circle", { r: 18, fill: "transparent" }), svg("path", { d: formaDoTema(i, raio(n)), fill: corDoTema(i) }),
    svg("text", { y: raio(n) + 14 }, n.curto + (n.nrefs ? "" : " (sem dados)")));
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
    if (estado.modo === "tem") return; // a posicao vertical e o ano
    g.setPointerCapture(ev.pointerId); inicio = ev;
  };
  g.onpointerup = () => inicio = null;
  g.onpointermove = ev => {
    const area = $("#g").getBoundingClientRect(), x = ev.clientX - area.left, y = ev.clientY - area.top;
    if (inicio) moveu ||= Math.hypot(ev.clientX - inicio.clientX, ev.clientY - inicio.clientY) > 4;
    if (inicio && moveu) { posicoes[n.id] = { x, y }; posiciona(); }
    mostraDica(n, ev);
  };
  g.onpointerleave = escondeDica;
  g.onclick = () => { if (!moveu) seleciona(n.id); };
}

const escondeDica = () => $("#dica").style.display = "none";

function mostraDica(n, ev) {
  const dica = $("#dica"), area = $("main").getBoundingClientRect(), x = ev.clientX - area.left, y = ev.clientY - area.top;
  dica.textContent = `${n.titulo} (${n.veiculo || "sem veículo"}, ${n.ano})`;
  dica.style.display = "block";
  dica.style.left = Math.min(x + 14, area.width - 330) + "px";
  dica.style.top = Math.min(y + 14, area.height - 80) + "px";
}

function posiciona() {
  document.querySelectorAll(".no").forEach(g => {
    const { x, y } = posicoes[g.no.id];
    g.setAttribute("transform", `translate(${x} ${y})`);
  });
  document.querySelectorAll(".ar").forEach(linha => {
    const { de, para } = linha.aresta, a = posicoes[de], b = posicoes[para];
    const m = Math.hypot(b.x - a.x, b.y - a.y) || 1, folga = raio(nos[para]) * 1.2 + 3;
    if (estado.modo === "tem") {
      linha.setAttribute("d", curvaNoTempo(a, b, folga, rotas.get(linha.aresta)));
      return;
    }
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
    g.style.display = estado.temasOcultos.has(n.tema) ? "none" : "";
    g.classList.toggle("sel", n.id === sel);
    g.classList.toggle("apaga", !casaComBusca(n, busca) || (temSelecao && !busca && !vizinhos.has(n.id)));
  });
  document.querySelectorAll(".ar").forEach(linha => {
    const { de, para } = linha.aresta, tocaSelecao = de === sel || para === sel;
    const escondida = linha.aresta.discreta && !tocaSelecao;
    linha.style.display = escondida || [de, para].some(i => estado.temasOcultos.has(nos[i].tema)) ? "none" : "";
    linha.classList.toggle("viva", tocaSelecao);
    linha.classList.toggle("apaga", (temSelecao && !tocaSelecao) || !!busca);
  });
}
