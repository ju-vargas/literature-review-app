const LARGURA_EGO = 220, ALTURA_EGO = 170, MARGEM_EGO = 12;

const vizinhosDe = id => new Set(citacoes.flatMap(e => e.de === id ? [e.para] : e.para === id ? [e.de] : []));

/** Anos na vertical e grupos na horizontal, como na linha do tempo. Cada artigo tem o mesmo lugar em todos os quadros. */
function posicoesDosQuadros() {
  const ligados = nos.filter(n => comLigacao.has(n.id)), anos = anosDoAcervo.filter(ano => ligados.some(n => anoDe(n) === ano));
  const colunas = GRUPOS[estado.cores].filter(g => ligados.some(n => g.artigos.has(n.id)));
  const largura = (LARGURA_EGO - 2 * MARGEM_EGO) / colunas.length, passo = (ALTURA_EGO - 2 * MARGEM_EGO) / Math.max(anos.length - 1, 1);
  return new Map(anos.flatMap((ano, linha) => colunas.flatMap((g, coluna) => {
    const juntos = ligados.filter(n => anoDe(n) === ano && g.artigos.has(n.id));
    return juntos.map((n, i) => [n.id, { x: MARGEM_EGO + largura * (coluna + (i + .5) / juntos.length), y: MARGEM_EGO + linha * passo }]);
  })));
}

function montaVizinhancas() {
  const p = posicoesDosQuadros(), grade = html("div", null, "grade");
  const egos = nos.filter(n => comLigacao.has(n.id)).map(n => ({ n, vizinhos: vizinhosDe(n.id) }))
    .sort((a, b) => b.vizinhos.size - a.vizinhos.size || a.n.ano - b.n.ano);
  grade.append(...egos.map(e => quadro(e, p)));
  $("#egos").replaceChildren(html("p", "", "s"), grade);
  atualizaVizinhancas();
}

function quadro({ n, vizinhos }, p) {
  const b = html("button", null, "ego"), cita = citacoes.filter(e => e.de === n.id).length;
  const g = svg("svg", { viewBox: `0 0 ${LARGURA_EGO} ${ALTURA_EGO}`, "aria-hidden": true });
  p.forEach((q, id) => { if (id !== n.id && !vizinhos.has(id)) g.append(svg("circle", { cx: q.x, cy: q.y, r: 1.8, class: "fora" })); });
  const linha = e => svg("line", { x1: p.get(e.de).x, y1: p.get(e.de).y, x2: p.get(e.para).x, y2: p.get(e.para).y,
    class: e.de === n.id || e.para === n.id ? "raio" : "entre" });
  const dentro = id => id === n.id || vizinhos.has(id);
  const linhas = citacoes.filter(e => dentro(e.de) && dentro(e.para)).map(linha);
  g.append(...linhas.filter(l => l.getAttribute("class") === "entre"), ...linhas.filter(l => l.getAttribute("class") === "raio"));
  [...vizinhos].forEach(id => g.append(marcaDoQuadro(nos[id], p.get(id), 4.5, "vizinho")));
  g.append(marcaDoQuadro(n, p.get(n.id), 8, "centro"));
  b.artigo = n;
  b.append(html("b", n.curto), html("span", `cita ${cita}, citado por ${vizinhos.size - cita}`, "s"), g);
  b.onclick = () => seleciona(n.id);
  return b;
}

function marcaDoQuadro(n, { x, y }, r, classe) {
  const g = svg("g", { transform: `translate(${x} ${y})`, class: classe });
  g.append(svg("circle", { r: 9, fill: "transparent" }), simbolo(grupoDe(n), r));
  g.onpointermove = ev => mostraDica(n, ev);
  g.onpointerleave = escondeDica;
  return g;
}

function atualizaVizinhancas() {
  const busca = textoBuscado();
  let visiveis = 0;
  document.querySelectorAll(".ego").forEach(b => {
    b.hidden = estaOculto(b.artigo) || !casaComBusca(b.artigo, busca);
    b.classList.toggle("fora", foraDeUso(b.artigo));
    b.classList.toggle("sel", b.artigo.id === estado.selecionado);
    visiveis += !b.hidden;
  });
  $("#egos > p").textContent = `${visiveis} de ${comLigacao.size} artigos com citações nesta pesquisa, dos mais ligados aos menos. `
    + `Os outros ${nos.length - comLigacao.size} não citam nem são citados aqui.`;
  $("#nota").textContent = "Cada artigo ocupa o mesmo lugar em todos os quadros, com os mais antigos em cima e uma coluna por grupo de cor. Linha escura: citação do artigo do quadro; clara: citação entre os vizinhos dele.";
}
