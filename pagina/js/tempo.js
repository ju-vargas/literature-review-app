const MINIMO_EM_COMUM = 3, MARGEM_TRILHO = 14, ALTURA_ESTACAO = 19, FAIXAS_DO_TRILHO = 5;
const SEM_ANO = "Sem ano";
const { evolucao } = DADOS;
const comLigacao = new Set(evolucao.ligacoes.flatMap(l => [l.de, l.para]));
const noCaminho = new Set(evolucao.principal);
const etapas = numeraCaminho();
const anoDe = n => n.ano ?? SEM_ANO;
const anosDoAcervo = [...new Set(nos.map(anoDe))].sort((a, b) => (a === SEM_ANO) - (b === SEM_ANO) || a - b);

/** Etapa de cada artigo do caminho principal. Os que ficam no mesmo ponto, por bifurcacao, recebem letras: 8a e 8b. */
function numeraCaminho() {
  const etapa = new Map(), saida = new Map();
  evolucao.principal.forEach(id => etapa.set(id, 1 + Math.max(0, ...evolucao.ligacoes.filter(l => l.principal && l.para === id).map(l => etapa.get(l.de)))));
  etapa.forEach((numero, id) => {
    const iguais = [...etapa].filter(([, outro]) => outro === numero).map(([outroId]) => outroId);
    saida.set(id, numero + (iguais.length > 1 ? String.fromCharCode(97 + iguais.indexOf(id)) : ""));
  });
  return saida;
}

const colunasVisiveis = () => GRUPOS[estado.cores].filter(g => !estado.gruposOcultos.has(g));

/** Um ano por linha e um grupo por coluna. As ligacoes correm nos vaos entre os cartoes, nunca por cima deles. */
function montaTempo() {
  const colunas = colunasVisiveis(), quadro = html("div", null, "quadro"), painel = $("#tempo");
  quadro.style.setProperty("--colunas", colunas.length);
  quadro.append(html("div", null, "canto"), ...colunas.map(tituloDaColuna));
  anosDoAcervo.forEach(ano => {
    const doAno = nos.filter(n => anoDe(n) === ano);
    if (!doAno.some(n => colunas.some(g => g.artigos.has(n.id)))) return;
    quadro.append(html("div", ano, "ano"), ...colunas.map(g => {
      const celula = html("div", null, "celula");
      celula.append(...doAno.filter(n => g.artigos.has(n.id)).sort((a, b) => ordemNoAno(a) - ordemNoAno(b)).map(n => cartao(n, g)));
      return celula;
    }));
  });
  quadro.append(svg("svg", { class: "trilhos", "aria-hidden": true }));
  const rolagem = painel.scrollTop, primeiraVez = !painel.colunas;
  painel.replaceChildren(quadro);
  painel.scrollTop = rolagem;
  painel.colunas = colunas;
  atualizaTempo();
  // comeca onde o caminho principal comeca; os anos anteriores ficam logo acima
  if (primeiraVez) painel.querySelector(".cartao.inicio")?.scrollIntoView({ block: "start" });
}

const ordemNoAno = n => noCaminho.has(n.id) ? evolucao.principal.indexOf(n.id) : nos.length + n.id;

function tituloDaColuna(g) {
  const titulo = html("div", null, "coluna"), icone = svg("svg", { width: 18, height: 18, viewBox: "-9 -9 18 18", "aria-hidden": true });
  icone.append(simbolo(g, 6));
  titulo.append(icone, g.nome);
  return titulo;
}

function cartao(n, g) {
  const b = html("button", null, comLigacao.has(n.id) ? "cartao" : "cartao solto");
  b.classList.toggle("inicio", evolucao.principal[0] === n.id);
  b.style.setProperty("--cor", g.cor);
  b.artigo = n;
  b.append(html("b", n.curto), html("span", n.titulo, "titulo"), html("span", "", "papel"));
  b.title = n.titulo + (comLigacao.has(n.id) ? "" : " (sem citação de ou para outro artigo da pesquisa)");
  b.onclick = () => seleciona(n.id);
  return b;
}

function atualizaTempo() {
  const painel = $("#tempo"), colunas = colunasVisiveis();
  if (colunas.length !== painel.colunas?.length || colunas.some((g, i) => g !== painel.colunas[i])) return montaTempo();
  const sel = estado.selecionado, busca = textoBuscado();
  const citados = new Set(citacoes.filter(e => e.de === sel).map(e => e.para)), citam = new Set(citacoes.filter(e => e.para === sel).map(e => e.de));
  painel.querySelectorAll(".cartao").forEach(b => {
    b.classList.toggle("fora", foraDeUso(b.artigo));
    const { id } = b.artigo, papel = citados.has(id) ? "citado" : citam.has(id) ? "cita" : "";
    b.classList.toggle("sel", id === sel);
    b.classList.toggle("citado", papel === "citado");
    b.classList.toggle("cita", papel === "cita");
    b.classList.toggle("apaga", !casaComBusca(b.artigo, busca) || (sel != null && !busca && id !== sel && !papel));
    b.setAttribute("aria-pressed", id === sel);
    b.lastChild.textContent = papel && `${papel} ${papel === "citado" ? "por " : ""}${nos[sel].curto}`;
  });
  desenhaTrilhos();
  painel.querySelector(".cartao.sel")?.scrollIntoView({ block: "nearest" });
  $("#nota").textContent = sel == null
    ? "Linha preta: caminho principal, na ordem dos números (letras: ramos paralelos). Contorno tracejado: sem citação nesta pesquisa. Clique em um artigo para ver as citações dele."
    : `Azul, linha cheia: artigos que ${nos[sel].curto} cita. Vermelho, linha tracejada: artigos que citam ${nos[sel].curto}.`;
}

/** Ponto do cartao no trilho a esquerda dele, com os vaos livres acima e abaixo da linha do ano. */
function pontosDosCartoes() {
  return new Map([...document.querySelectorAll("#tempo .cartao")].map(b => {
    const linha = b.parentElement, vao = MARGEM_TRILHO / 2 + 2;
    return [b.artigo.id, { x: b.offsetLeft - MARGEM_TRILHO, y: b.offsetTop + ALTURA_ESTACAO, cartao: b.offsetLeft,
      topo: linha.offsetTop, acima: linha.offsetTop - vao, abaixo: linha.offsetTop + linha.offsetHeight + vao }];
  }));
}

function percurso(a, b, desvio = 0, ateOCartao = false) {
  const xa = a.x + desvio, xb = b.x + desvio, vao = (b.topo < a.topo ? b.abaixo : b.acima) + desvio / 2;
  const meio = a.x === b.x ? `V${b.y}` : `V${vao}H${xb}V${b.y}`;
  return ateOCartao ? `M${a.cartao} ${a.y}H${xa}${meio}H${b.cartao}` : `M${xa} ${a.y}${meio}`;
}

function desenhaTrilhos() {
  const quadro = $("#tempo .quadro"), tela = quadro.querySelector(".trilhos"), p = pontosDosCartoes(), sel = estado.selecionado;
  const visiveis = lista => lista.filter(e => p.has(e.de) && p.has(e.para));
  tela.setAttribute("width", quadro.offsetWidth);
  tela.setAttribute("height", quadro.offsetHeight);
  tela.replaceChildren();
  if ($("#todas").checked) visiveis(citacoes).forEach(e =>
    tela.append(svg("path", { class: "trilho", d: percurso(p.get(e.para), p.get(e.de), (e.para % FAIXAS_DO_TRILHO - 2) * 2.5, true) })));
  const caminho = svg("g", { class: sel == null ? "caminho" : "caminho longe" });
  visiveis(evolucao.ligacoes.filter(l => l.principal)).forEach(l => caminho.append(svg("path", { d: percurso(p.get(l.de), p.get(l.para)) })));
  etapas.forEach((numero, id) => {
    if (!p.has(id)) return;
    const { x, y } = p.get(id);
    caminho.append(svg("circle", { cx: x, cy: y, r: 10 }), svg("text", { x, y: y + 4 }, numero));
  });
  tela.append(caminho);
  if (sel == null) return;
  visiveis(citacoes.filter(e => e.para === sel)).forEach(e => tela.append(svg("path", { class: "trilho cita", d: percurso(p.get(sel), p.get(e.de), 4, true) })));
  visiveis(citacoes.filter(e => e.de === sel)).forEach(e => tela.append(svg("path", { class: "trilho citado", d: percurso(p.get(sel), p.get(e.para), -4, true) })));
}

function mostraCaminho(ficha) {
  ficha.append(html("h2", "Caminho principal"));
  if (!evolucao.principal.length) {
    ficha.append(html("p", "Nenhum artigo da pesquisa cita outro.", "s"));
    return;
  }
  ficha.append(html("p", "A rota de citações mais percorrida entre os artigos desta pesquisa. É uma ordem de leitura sugerida: "
    + "ela não mede qualidade e não vê artigos que você ainda não incluiu.", "s"));
  if (evolucao.retiradas.length)
    ficha.append(html("p", `Citações em círculo: ${evolucao.retiradas.length} ficaram fora da linha do tempo.`));
  listaArtigos(ficha, "Ordem de leitura", evolucao.principal.map(id => ({ id, antes: etapas.get(id) })));
  listaArtigos(ficha, "Fora do caminho, com base parecida", parecidosComOCaminho().slice(0, MAIS_PROXIMOS).map(({ id, par, peso, parte }) => ({
    id, extra: ` (${Math.round(parte * 100)}% das referências em comum com ${nos[par].curto})`, dica: `${peso} de ${nos[id].nrefs} referências` })));
  ficha.append(html("p", "Citar as mesmas fontes sugere assunto próximo, não que o artigo seja dispensável. Leia o resumo antes de descartar.", "s"));
}

function parecidosComOCaminho() {
  return nos.filter(n => !noCaminho.has(n.id)).flatMap(n => {
    const pares = comuns.filter(e => e.peso >= MINIMO_EM_COMUM && (e.de === n.id && noCaminho.has(e.para) || e.para === n.id && noCaminho.has(e.de)));
    if (!pares.length) return [];
    const maior = pares.reduce((a, b) => b.peso > a.peso ? b : a);
    return [{ id: n.id, par: maior.de === n.id ? maior.para : maior.de, peso: maior.peso, parte: maior.peso / n.nrefs }];
  }).sort((a, b) => b.parte - a.parte);
}
