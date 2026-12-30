// Overview: todos os artigos, por citacoes e por data, sem escolher nada. By group: o ranking e uma linha por grupo, com a medida a escolha.
const LETRA = 7.2; // largura media de uma letra nos desenhos
const PARTE_DO_MESMO_ANO = 0.8, MINIMO_DE_ANOS = 3; // fora disso os anos nao separam os artigos
const MAXIMO_DE_MESES = 24, MAXIMO_DE_ANOS = 30;
const PARTE_CITADA_NO_PROJETO = 1 / 3; // a partir daqui, as citacoes dentro do projeto separam bem os artigos
const QUADRADINHOS = { altura: 440, sobra: 110, nomes: 200, menosNomes: 0.28, direita: 14, alto: 30, segundaLinha: 18, entreLinhas: 18, numero: 20, maior: 20, menor: 7, folga: 2, entreColunas: 10, linhaDeTexto: 18 };
const noAno = `in ${ANO_ATUAL - 1}`;
const citacoesEm = (v, onde = "") => `${v.toLocaleString("en-US")} ${v === 1 ? "citation" : "citations"}${onde && " " + onde}`;
// nome, valor, valor escrito, explicacao
const MEDIDAS_DO_IMPACTO = {
  projeto: ["Citations in your project", n => citadoPor[n.id], v => citacoesEm(v, "in your project"), "Counts only the articles of this project that cite each one."],
  total: ["Total citations", n => n.citado, v => citacoesEm(v), "Older articles had more time to be cited."],
  recentes: [`Citations ${noAno}`, n => recentes(n) || (n.ano < ANO_ATUAL ? recentes(n) : null), v => citacoesEm(v, noAno), "Shows what is being cited now. Articles from the last two years are still starting to be cited."],
  campo: ["Impact in its field", n => medida(n)?.fwci, v => `${decimal(v)} times the world average`, "1 is the world average for articles of the same field, year and type. It varies a lot in recent articles."],
};
const medidaDoImpacto = () => estado.ordemDoImpacto || (nos.filter(n => citadoPor[n.id]).length >= nos.length * PARTE_CITADA_NO_PROJETO ? "projeto" : "total");

/** Escala log, com lugar para o zero. */
const alturaDe = v => Math.log10(1 + v);
function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b), meio = v.length >> 1;
  return v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2;
}

/** O artigo aparece na lista e no grafico: apontar um realca o outro. */
function realcaPar(alvo, id) {
  const marca = sim => document.querySelectorAll(`#impacto [data-artigo="${id}"]`).forEach(e => { if (e !== alvo) e.classList.toggle("realce", sim); });
  for (const evento of ["pointerenter", "focus"]) alvo.addEventListener(evento, () => marca(true));
  for (const evento of ["pointerleave", "blur"]) alvo.addEventListener(evento, () => marca(false));
}

function dicaDoArtigo(n, escrito) {
  const v = veiculoDe(n), notas = v && notasDoVeiculo(v), linhas = [...new Set([escrito, notas, citadoPor[n.id] && citacoesEm(citadoPor[n.id], "in your project")].filter(Boolean))];
  return [bloco("cabeca", html("b", n.titulo)), bloco("corpo", ...dadosDoArtigo(n), ...linhas.map(l => html("div", l, "dado")), nomeComSimbolo(grupoDe(n), "dado"))];
}

let ultimaAltura = 0;
/** Desenhado de novo quando a largura muda, para a letra nao encolher junto. */
function quadroDoGrafico([nome, comoLer, grupo], altura, desenha) {
  const caixa = html("figure", null, "enxame"), titulo = html("figcaption"), lugar = html("div");
  titulo.append(...(grupo ? [iconeDoGrupo(grupo, 18)] : []), html("b", nome), html("span", comoLer, "s"));
  caixa.append(titulo, lugar);
  lugar.style.minHeight = Math.max(altura, ultimaAltura) + "px"; // ate desenhar, guarda o lugar do desenho anterior, para a pagina nao pular
  let largura = 0;
  new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.width || Math.round(contentRect.width) === largura) return;
    largura = Math.round(contentRect.width);
    escondeTrecho();
    const foco = lugar.contains(document.activeElement) && document.activeElement.dataset.foco;
    lugar.replaceChildren(desenha(largura));
    lugar.style.minHeight = altura + "px";
    ultimaAltura = lugar.firstChild.height.baseVal.value;
    if (foco) devolveFoco(lugar, foco);
  }).observe(lugar);
  return caixa;
}

const faixaDeNumeros = (de, ate) => de === ate ? `${de}` : `${de.toLocaleString("en-US")}–${ate.toLocaleString("en-US")}`;

/** As faixas de numero vao ate a do maior valor. As vazias ficam, para a escala nao pular. */
function colunasPorNumero(artigos, valor, medida = medidaDoImpacto()) {
  const campo = medida === "campo", inicios = campo ? [0, 0.001, 0.5, 1, 2, 5, 10] : Math.max(...artigos.map(valor)) < 50 ? [0, 1, 2, 3, 5, 10, 20, 50] : [0, 1, 3, 10, 30, 100, 300, 1000];
  const nomeDe = (de, i) => i === inicios.length - 1 ? `${de.toLocaleString("en-US")}+` : campo ? ["0", "under 0.5", "0.5 to 1", "1 to 2", "2 to 5", "5 to 10"][i] : faixaDeNumeros(de, inicios[i + 1] - 1);
  const colunas = inicios.map((de, i) => ({ nome: nomeDe(de, i), inteiro: `${MEDIDAS_DO_IMPACTO[medida][0]}: ${nomeDe(de, i)}`, artigos: artigos.filter(n => valor(n) >= de && !(valor(n) >= inicios[i + 1])) }));
  return colunas.slice(0, colunas.findLastIndex(c => c.artigos.length) + 1);
}

/** Com um artigo muito antigo, os primeiros anos se juntam em uma coluna so. */
function colunasPorAno(artigos) {
  const anos = artigos.map(n => n.ano), ate = Math.max(...anos), primeiro = Math.min(...anos), de = Math.max(primeiro, ate - MAXIMO_DE_ANOS + 1);
  return Array.from({ length: ate - de + 1 }, (_, i) => i || de === primeiro ? { nome: `${de + i}`, artigos: artigos.filter(n => n.ano === de + i) } : { nome: `≤${de}`, inteiro: `Up to ${de}`, artigos: artigos.filter(n => n.ano <= de) });
}

const MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Meses contados desde o ano zero. A OpenAlex escreve 1 de janeiro quando so sabe o ano. */
const mesDe = n => { const dia = medida(n)?.publicado; return dia && !dia.endsWith("-01-01") ? +dia.slice(0, 4) * 12 + +dia.slice(5, 7) - 1 : null; };

function colunasPorMes(artigos) {
  const meses = artigos.map(mesDe).filter(m => m != null), semMes = artigos.filter(n => mesDe(n) == null);
  if (!meses.length) return [];
  const de = Math.min(...meses), colunas = Array.from({ length: Math.max(...meses) - de + 1 }, (_, i) => {
    const mes = (de + i) % 12, ano = Math.floor((de + i) / 12);
    return { nome: MESES[mes], embaixo: !i || !mes ? ano : "", inteiro: `${MESES[mes]} ${ano}`, artigos: artigos.filter(n => mesDe(n) === de + i) };
  });
  return semMes.length ? [...colunas, { nome: "?", inteiro: "Month not known", artigos: semMes }] : colunas;
}

const TIPOS_DE_VEICULO = { journal: "Journal", conference: "Conference", repository: "Repository", outro: "Other" };
function colunasPorVeiculo(artigos) {
  const tipoDe = n => { const { tipo } = veiculoDe(n) || {}; return tipo in TIPOS_DE_VEICULO ? tipo : "outro"; };
  return Object.entries(TIPOS_DE_VEICULO).map(([tipo, nome]) => ({ nome, inteiro: { repository: "Repository, such as arXiv", outro: "Other or not known" }[tipo], artigos: artigos.filter(n => tipoDe(n) === tipo) })).filter(c => c.artigos.length);
}

// nome no botao, quando serve para estes artigos, as colunas e o que elas sao
const nomeDaMedida = () => medidaDoImpacto() === "campo" ? "impact" : "citations";
const GRAFICOS_DO_IMPACTO = {
  ano: [() => "Year", () => true, colunasPorAno, () => "year published"],
  numero: [() => nomeDaMedida().replace(/^./, l => l.toUpperCase()), () => true, colunasPorNumero, () => MEDIDAS_DO_IMPACTO[medidaDoImpacto()][0].toLowerCase()],
  mes: [() => "Month", artigos => { const meses = artigos.map(mesDe).filter(m => m != null); return meses.length ? Math.max(...meses) - Math.min(...meses) < MAXIMO_DE_MESES : !!anoQueConcentra(artigos); }, colunasPorMes, () => "month published"],
  veiculo: [() => "Venue type", artigos => artigos.some(veiculoDe), colunasPorVeiculo, () => "type of venue"],
};

/** O nome do grupo em linhas curtas, porque o SVG nao quebra o texto sozinho. */
function quebraTexto(texto, largura) {
  const cabem = Math.floor(largura / LETRA), linhas = [""];
  for (const palavra of texto.split(" ")) {
    const junto = `${linhas.at(-1)} ${palavra}`.trim();
    if (junto.length <= cabem || !linhas.at(-1)) linhas[linhas.length - 1] = junto; else linhas.push(palavra);
  }
  return linhas;
}

/** O maior quadradinho com que o desenho cabe na altura. Com muitos grupos, so os nomes ja a ocupam: ai ela cresce, com uma sobra para os quadradinhos. */
function medeQuadradinhos(fileiras, colunas, largura) {
  const { altura, sobra, nomes: maisNomes, menosNomes, direita, alto, segundaLinha, entreLinhas, numero, maior, menor, entreColunas, linhaDeTexto } = QUADRADINHOS, nomes = Math.min(maisNomes, largura * menosNomes), vao = (largura - nomes - direita) / colunas.length, cabecalho = alto + (colunas.some(c => c.embaixo) ? segundaLinha : 0);
  const escritas = fileiras.map(f => quebraTexto(f.nome, nomes - 40)), resto = cabecalho + linhaDeTexto + entreLinhas;
  const limite = Math.max(altura, sobra + resto + escritas.reduce((s, e) => s + entreLinhas + (e.length + 1) * linhaDeTexto, 0));
  for (let lado = maior; ; lado--) {
    const lados = Math.max(1, Math.floor((vao - Math.min(entreColunas, vao / 5)) / lado)), alturas = fileiras.map((f, i) => entreLinhas + Math.max((escritas[i].length + 1) * linhaDeTexto, numero + Math.ceil(Math.max(...f.celulas.map(c => c.length)) / lados) * lado));
    const total = alturas.reduce((s, a) => s + a, 0) + resto;
    if ((total <= limite && lado <= vao) || lado === menor) return { cabecalho, nomes, vao, lado: Math.min(lado, vao), lados, alturas, escritas, total };
  }
}

/** Uma linha por grupo, um quadradinho por artigo; o tom mostra a medida. Embaixo, a soma de cada coluna. */
function desenhaQuadradinhos({ artigos, valor, escreve, grupo: escolhido, dentro }, colunas, oQue, largura) {
  const { entreLinhas, numero, folga, segundaLinha, linhaDeTexto } = QUADRADINHOS;
  const fileiras = GRUPOS[estado.cores].map(grupo => ({ grupo, nome: grupo.nome, celulas: colunas.map(c => c.artigos.filter(n => grupo.artigos.has(n.id)).sort((a, b) => dentro(b) - dentro(a) || valor(b) - valor(a))) })).filter(f => f.celulas.some(c => c.length));
  const { cabecalho, nomes, vao, lado, lados, alturas, escritas, total } = medeQuadradinhos(fileiras, colunas, largura), maior = Math.max(1, ...artigos.map(valor)), meio = i => nomes + (i + 0.5) * vao, inicioDe = i => meio(i) - lados * lado / 2;
  const tela = svg("svg", { width: largura, height: total, role: "group", "aria-label": `${plural(fileiras.length, "group", "groups")} by ${plural(colunas.length, "column", "columns")}` });
  const risco = y => svg("line", { x1: 0, x2: largura, y1: y, y2: y, class: "eixo" });
  const cadaNome = Math.ceil((Math.max(...colunas.map(c => c.nome.length)) * LETRA + 8) / vao);
  tela.append(svg("text", { x: 0, y: 16 }, oQue.replace(/^./, l => l.toUpperCase())));
  colunas.forEach((c, k) => {
    if ((colunas.length - 1 - k) % cadaNome === 0) tela.append(svg("text", { x: meio(k), y: 16, "text-anchor": "middle", class: "nome-da-coluna" }, c.nome));
    if (c.embaixo) tela.append(svg("text", { x: meio(k), y: 16 + segundaLinha, "text-anchor": "middle" }, c.embaixo));
  });
  tela.append(svg("line", { x1: 0, x2: largura, y1: cabecalho - 4, y2: cabecalho - 4, class: "eixo forte" }));
  let y = cabecalho;
  fileiras.forEach(({ grupo, celulas }, i) => {
    const alto = alturas[i], topo = y + entreLinhas / 2, todos = celulas.flat(), nome = svg("g", { class: "nome-da-fileira", role: "button", tabindex: 0, "data-foco": "fileira" + grupo.nome, "aria-pressed": grupo === escolhido, "aria-label": `${grupo.nome}: ${contaDoGrupo(todos, valor)}` });
    const marca = svg("g", { transform: `translate(12 ${topo + 10})` });
    marca.append(simbolo(grupo, 6));
    nome.append(svg("rect", { x: 1, y: y + 2, width: nomes - 10, height: alto - 4, rx: 8, class: "alvo" }), marca, ...escritas[i].map((l, k) => svg("text", { x: 28, y: topo + 15 + k * linhaDeTexto, class: "grupo-da-fileira" }, l)), svg("text", { x: 28, y: topo + 15 + escritas[i].length * linhaDeTexto }, `${todos.length}, median ${numeroDoRanking(mediana(todos.map(valor)))}`));
    const escolhe = () => { estado.abas.impacto = grupo === escolhido ? "" : grupo.nome; montaImpacto(); };
    nome.onclick = escolhe;
    nome.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); escolhe(); } };
    tela.append(...(i ? [risco(y)] : []), nome);
    celulas.forEach((celula, k) => {
      if (!celula.length) return;
      const coluna = colunas[k].inteiro || colunas[k].nome, g = svg("g", { class: "celula-de-quadradinhos", role: "img", tabindex: 0, "data-foco": `celula${grupo.nome}${k}`, "aria-label": `${grupo.nome}, ${coluna}: ${plural(celula.length, "article", "articles")}` });
      g.append(svg("rect", { x: nomes + k * vao, y: y + 1, width: vao, height: alto - 2, class: "alvo" }), svg("text", { x: meio(k), y: topo + 13, "text-anchor": "middle", class: "total" }, celula.length));
      g.classList.toggle("de-fora", !celula.some(dentro));
      mostraTrechoEm(g, () => dicaDaCelula(grupo, coluna, celula, valor));
      const cabem = Math.min(lados, celula.length), esquerda = lados > 1 ? meio(k) - cabem * lado / 2 : inicioDe(k);
      tela.append(g, ...celula.map((n, j) => quadradinho(n, escreve(valor(n)), dentro(n), `color-mix(in srgb, ${grupo.cor} ${tomDe(valor(n), maior)}%, var(--papel))`, { x: esquerda + j % lados * lado + folga / 2, y: topo + numero + Math.floor(j / lados) * lado, width: lado - folga, height: lado - folga, rx: Math.min(3, lado / 5) })));
    });
    y += alto;
  });
  const soma = y + entreLinhas / 2 + 14;
  tela.append(svg("line", { x1: 0, x2: largura, y1: y, y2: y, class: "eixo forte" }), svg("text", { x: 28, y: soma }, "All groups"));
  colunas.forEach((c, k) => { if (c.artigos.length) tela.append(svg("text", { x: meio(k), y: soma, "text-anchor": "middle" }, c.artigos.length)); });
  return tela;
}

const TOM_DO_ZERO = 28, TOM_DO_PRIMEIRO = 52;
/** Quanto da cor do grupo entra no quadradinho, em %, em escala log. */
const tomDe = (v, maior) => v ? Math.round(TOM_DO_PRIMEIRO + (100 - TOM_DO_PRIMEIRO) * alturaDe(v) / alturaDe(maior)) : TOM_DO_ZERO;
const NOMES_NA_DICA = 6;

function nomesNaDica(artigos, valor) {
  const linhas = artigos.slice(0, NOMES_NA_DICA).map(n => { const linha = bloco("dado conta-na-dica", n.curto); linha.append(html("b", numeroDoRanking(valor(n)))); return linha; });
  return [...linhas, ...(artigos.length > NOMES_NA_DICA ? [html("div", `and ${artigos.length - NOMES_NA_DICA} more`, "dado")] : [])];
}

const dicaDaCelula = (grupo, coluna, artigos, valor) => [bloco("cabeca", html("b", coluna)), bloco("corpo", nomeComSimbolo(grupo, "dado"), html("div", plural(artigos.length, "article", "articles"), "dado"), ...nomesNaDica(artigos, valor))];

/** Fora do caminho do Tab: a lista ao lado ja leva a cada artigo pelo teclado. */
function quadradinho(n, escrito, dentro, cor, onde) {
  const r = svg("rect", { ...onde, class: "quadradinho", "data-artigo": n.id });
  if (dentro) r.style.fill = cor;
  r.classList.toggle("de-fora", !dentro);
  r.classList.toggle("sel", n.id === estado.selecionado);
  r.onclick = () => seleciona(n.id);
  realcaPar(r, n.id);
  mostraTrechoEm(r, () => dicaDoArtigo(n, escrito));
  return r;
}

function legendaDoTom(maior) {
  const legenda = bloco("legenda-do-tom s", "0", ...[TOM_DO_ZERO, TOM_DO_PRIMEIRO, 76, 100].map(tom => { const i = html("i"); i.style.background = `color-mix(in srgb, var(--t1) ${tom}%, var(--papel))`; return i; }), numeroDoRanking(maior));
  legenda.title = MEDIDAS_DO_IMPACTO[medidaDoImpacto()][0];
  return legenda;
}

function graficoDoImpacto(vista) {
  const possiveis = Object.entries(GRAFICOS_DO_IMPACTO).filter(([, [, serve]]) => serve(vista.artigos)), qual = possiveis.some(([id]) => id === estado.abas.graficoDoImpacto) ? estado.abas.graficoDoImpacto : anoQueConcentra(vista.artigos) ? "numero" : "ano", [, , separa, oQue] = GRAFICOS_DO_IMPACTO[qual];
  const escolha = bloco("segmentos", ...possiveis.map(([id, [nome]]) => {
    const b = botao(nome(), "", () => { estado.abas.graficoDoImpacto = id; montaImpacto(); });
    b.setAttribute("aria-pressed", id === qual);
    b.dataset.foco = "grafico" + id;
    return b;
  }));
  escolha.setAttribute("role", "group");
  escolha.setAttribute("aria-label", "Columns of the chart");
  const colunas = separa(vista.artigos, vista.valor);
  if (!colunas.length) return bloco("", escolha, html("p", "The months are not here yet: Update metrics downloads them from OpenAlex."), botaoDaAcao("metricas"));
  return bloco("", bloco("alto-do-grafico", escolha, legendaDoTom(Math.max(...vista.artigos.map(vista.valor)))), quadroDoGrafico([vista.grupo?.nome || "All groups", `Each row is a group; each square, an article. Darker: more ${nomeDaMedida()}.${vista.artigos.some(n => !vista.dentro(n)) ? " In gray, the other articles." : ""}`, vista.grupo], QUADRADINHOS.altura, largura => desenhaQuadradinhos(vista, colunas, oQue(), largura)));
}

const devolveFoco = (onde, foco) => onde.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });

const PARTE_DO_ICONE = 0.42; // do lado do quadradinho
/** O icone do grupo: na cor cheia se o projeto cita o artigo, na cor clara se nao, em cinza fora do filtro. */
function iconeDoArtigo(grupo, r, citado, dentro = true) {
  const icone = simbolo(grupo, r);
  icone.style.fill = !dentro ? "color-mix(in srgb, var(--linha) 55%, transparent)" : citado ? grupo.cor : `color-mix(in srgb, ${grupo.cor} 40%, var(--papel))`;
  return icone;
}

const VISAO_GERAL = { altura: 440, esquerda: 84, direita: 4, topo: 28, base: 52, maior: 22, menor: 6, folga: 2, vao: 3, linhaMinima: 20, linhaFolgada: 28, nomes: 6, nomesDoProjeto: 3, naLista: 5 };

/** Uma linha por ano, com o mais recente em cima. Se quase tudo e do mesmo ano e a OpenAlex deu os meses, uma por mes. */
function linhasDoTempo(artigos) {
  const [, serve, separa] = GRAFICOS_DO_IMPACTO.mes, concentra = !!anoQueConcentra(artigos), meses = concentra && serve(artigos) ? separa(artigos) : [];
  if (!meses.length) return { linhas: colunasPorAno(artigos).reverse(), eixo: "Year", semMeses: concentra && artigos.every(n => mesDe(n) == null) };
  const semMes = meses.at(-1).nome === "?" ? [{ ...meses.pop(), nome: "No month" }] : [];
  return { linhas: [...meses.reverse().map(m => ({ ...m, nome: m.inteiro })), ...semMes], eixo: "Month" };
}

/** O maior quadradinho que cabe na altura. Com muitos anos, ela cresce, para eles nao virarem pontos. */
function medeVisaoGeral(celulas, largura, quantasColunas) {
  const { altura, esquerda, direita, topo, base, maior, menor, vao: entre, linhaMinima, linhaFolgada } = VISAO_GERAL, vao = (largura - esquerda - direita) / quantasColunas, limite = Math.max(altura, topo + base + celulas.length * linhaFolgada);
  for (let lado = maior; ; lado--) {
    const lados = Math.max(1, Math.floor((vao - 2 * entre) / lado)), alturas = celulas.map(linha => Math.max(linhaMinima, Math.ceil(Math.max(...linha.map(c => c.length)) / lados) * lado + 3 * entre)), total = alturas.reduce((s, a) => s + a, 0) + topo + base;
    if ((total <= limite && lado <= vao - 2 * entre) || lado === menor) return { vao, lado, lados, alturas: total < altura ? alturas.map(a => a + (altura - total) / alturas.length) : alturas, total: Math.max(total, altura) };
  }
}

/** De cima para baixo, o tempo; da esquerda para a direita, as faixas de citacoes. */
function desenhaVisaoGeral(artigos, { linhas, eixo }, dentro, largura) {
  const { esquerda, direita, topo, base, folga, vao: entre, nomes: maisCitados, nomesDoProjeto } = VISAO_GERAL, total = n => n.citado, faixas = colunasPorNumero(artigos, total, "total"), ordemDoGrupo = n => GRUPOS[estado.cores].indexOf(grupoDe(n));
  const celulas = linhas.map(l => faixas.map(f => f.artigos.filter(n => l.artigos.includes(n)).sort((a, b) => ordemDoGrupo(a) - ordemDoGrupo(b) || citadoPor[b.id] - citadoPor[a.id] || b.citado - a.citado))), { vao, lado, lados, alturas, total: alto } = medeVisaoGeral(celulas, largura, faixas.length);
  const tela = svg("svg", { width: largura, height: alto, role: "group", "aria-label": `${plural(artigos.length, "article", "articles")} by ${eixo.toLowerCase()} and total citations` }), meio = k => esquerda + (k + 0.5) * vao, chao = alto - base, postos = [];
  tela.append(svg("text", { x: esquerda - 10, y: 16, "text-anchor": "end" }, eixo), svg("text", { x: meio((faixas.length - 1) / 2), y: chao + 42, "text-anchor": "middle" }, "Total citations"));
  let y = topo;
  linhas.forEach((l, i) => {
    const h = alturas[i];
    tela.append(svg("text", { x: esquerda - 10, y: y + h / 2 + 5, "text-anchor": "end", class: "nome-da-coluna" }, l.nome));
    celulas[i].forEach((celula, k) => {
      const nome = `${l.inteiro || l.nome}. ${faixas[k].inteiro}`, g = svg("g", { class: "celula-da-visao", ...(celula.length ? { role: "img", tabindex: 0, "data-foco": `visao${i}-${k}`, "aria-label": `${nome}: ${plural(celula.length, "article", "articles")}` } : {}) });
      g.append(svg("rect", { x: esquerda + k * vao + entre / 2, y: y + entre / 2, width: vao - entre, height: h - entre, rx: 4 }));
      if (celula.length) mostraTrechoEm(g, () => [bloco("cabeca", html("b", nome)), bloco("corpo", html("div", plural(celula.length, "article", "articles"), "dado"), ...nomesNaDica(celula, total))]);
      const largo = Math.min(lados, celula.length) * lado;
      tela.append(g, ...celula.flatMap((n, j) => {
        const onde = { x: meio(k) - largo / 2 + j % lados * lado + folga / 2, y: y + (h - Math.ceil(celula.length / lados) * lado) / 2 + Math.floor(j / lados) * lado + folga / 2, width: lado - folga, height: lado - folga, rx: Math.min(3, lado / 5) };
        const x = onde.x + onde.width / 2, y0 = onde.y + onde.height / 2, fundo = quadradinho(n, citacoesEm(n.citado), true, "transparent", onde);
        postos.push({ n, x, y: y0 });
        const icone = svg("g", { transform: `translate(${x} ${y0})`, class: "icone-no-quadradinho" });
        icone.append(iconeDoArtigo(grupoDe(n), (lado - folga) * PARTE_DO_ICONE, citadoPor[n.id], dentro(n)));
        return [fundo, icone];
      }));
    });
    y += h;
  });
  const cadaNome = Math.ceil((Math.max(...faixas.map(f => f.nome.length)) * LETRA + 8) / vao);
  faixas.forEach((f, k) => { if (k % cadaNome === 0) tela.append(svg("text", { x: meio(k), y: chao + 20, "text-anchor": "middle", class: "nome-da-coluna" }, f.nome)); });
  const vistos = postos.filter(p => dentro(p.n)), maiores = (valor, quantos) => vistos.filter(p => valor(p.n)).sort((a, b) => valor(b.n) - valor(a.n)).slice(0, quantos);
  poeNomes(tela, [...new Set([...maiores(total, maisCitados), ...maiores(n => citadoPor[n.id], nomesDoProjeto)])], postos, lado / 2, [esquerda, largura - direita]);
  return tela;
}

/** O nome vai ao lado do quadradinho, se nao cobrir outro quadradinho nem outro nome. */
function poeNomes(tela, escolhidos, postos, raio, [esquerda, direita]) {
  const ocupado = postos.map(p => [p.x - raio, p.x + raio, p.y - raio, p.y + raio]), livre = ([a, b, c, d]) => a >= esquerda && b <= direita && !ocupado.some(([e, f, g, h]) => a < f && b > e && c < h && d > g);
  for (const { n, x, y } of escolhidos) {
    const comprimento = n.curto.length * LETRA, caixas = [x + raio + 4, x - raio - 4 - comprimento].map(inicio => [inicio, inicio + comprimento, y - 8, y + 8]), caixa = caixas.find(livre);
    if (!caixa) continue;
    tela.append(svg("text", { x: caixa[0] + comprimento / 2, y: y + 5, "text-anchor": "middle", class: "nome-do-ponto" }, n.curto));
    ocupado.push(caixa);
  }
}

function legendaDoProjeto(grupo) {
  const item = (citado, texto) => { const amostra = svg("svg", { width: 18, height: 18, viewBox: "-9 -9 18 18", "aria-hidden": true }); amostra.append(iconeDoArtigo(grupo, 7.5, citado)); return bloco("", amostra, texto); };
  return bloco("legenda-do-projeto", item(true, "Strong color: cited by articles in your project"), item(false, "Light color: not cited by them"));
}

function visaoGeral(artigos, busca) {
  const dentro = n => casaComBusca(n, busca), achados = artigos.filter(dentro), tempo = linhasDoTempo(artigos), doProjeto = n => citadoPor[n.id];
  const maiores = valor => achados.filter(valor).sort((a, b) => valor(b) - valor(a) || b.ano - a.ano), [geral, daqui] = [maiores(n => n.citado), maiores(doProjeto)];
  const frase = [geral.length ? `${geral[0].curto} is the most cited, with ${citacoesEm(geral[0].citado)}.` : "None of these articles has citations yet.",
    daqui.length ? `${daqui.length} of ${achados.length} ${daqui.length === 1 ? "is" : "are"} cited by articles in your project${daqui.length > 1 && doProjeto(daqui[0]) > doProjeto(daqui[1]) ? `, ${daqui[0].curto} by ${doProjeto(daqui[0])} of them` : ""}.` : "None is cited by articles in your project."].join(" ");
  const lista = (titulo, quais, valor) => quais.length ? [html("h3", titulo), itensDoRanking(quais.slice(0, VISAO_GERAL.naLista), valor)] : [];
  const grafico = quadroDoGrafico(["Total citations", `by ${tempo.eixo.toLowerCase()}. Each icon is an article, in the shape and color of its group; the further right, the more cited.${achados.length < artigos.length ? " In gray, the ones outside the filter." : ""}`], VISAO_GERAL.altura, largura => desenhaVisaoGeral(artigos, tempo, dentro, largura));
  grafico.querySelector("figcaption").after(legendaDoProjeto(grupoDe(achados[0])));
  if (tempo.semMeses) grafico.append(bloco("sem-meses", html("p", "Almost everything here is from the same year. To see it month by month, update the metrics.", "s"), botaoDaAcao("metricas")));
  return [html("p", frase, "resumo-do-impacto"), bloco("visao-geral", grafico, bloco("destaques", ...lista("Most cited", geral, n => n.citado), ...lista("Most cited in your project", daqui, doProjeto)))];
}

function itensDoRanking(artigos, valor) {
  const lista = html("ol", null, "ranking");
  lista.append(...artigos.map(n => {
    const li = html("li"), b = botao("", n.id === estado.selecionado ? "sel" : "", () => seleciona(n.id)), titulo = html("span", n.titulo, "titulo");
    b.dataset.artigo = n.id;
    b.dataset.foco = "item" + n.id;
    b.title = n.titulo;
    b.append(titulo, html("b", numeroDoRanking(valor(n))), html("span", n.curto, "dado"));
    realcaPar(b, n.id);
    li.append(b);
    return li;
  }));
  return lista;
}

const numeroDoRanking = v => v.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Os que tem zero ficam recolhidos, menos quando o artigo escolhido e um deles. */
function rankingDoGrupo(grupo, artigos, valor) {
  const comNumero = artigos.filter(valor), zeros = artigos.filter(n => !valor(n)), partes = comNumero.length ? [itensDoRanking(comNumero, valor)] : [];
  if (zeros.length) {
    const caixa = dobra("impacto-zero-" + grupo.nome, `${zeros.length} with zero`, [itensDoRanking(zeros, valor)]);
    if (zeros.some(n => n.id === estado.selecionado)) caixa.open = true;
    partes.push(caixa);
  }
  return partes;
}

const contaDoGrupo = (artigos, valor) => `${plural(artigos.length, "article", "articles")}, median ${numeroDoRanking(mediana(artigos.map(valor)))}`;

function listaDoRanking(grupos, valor, escolhido) {
  const lista = html("div"), escolhe = (nome, ...conteudo) => {
    const b = botao("", "nome-do-grupo", () => { estado.abas.impacto = nome === escolhido?.nome ? "" : nome; montaImpacto(); });
    b.setAttribute("aria-pressed", nome === (escolhido?.nome || ""));
    b.dataset.foco = "grupo" + nome;
    b.append(...conteudo);
    return b;
  };
  lista.id = "ranking-do-impacto";
  if (grupos.length > 1) lista.append(escolhe("", html("i"), html("b", "All groups"), html("span", contaDoGrupo(grupos.flatMap(g => g.artigos), valor), "s")));
  for (const { grupo, artigos } of grupos) lista.append(escolhe(grupo.nome, iconeDoGrupo(grupo, 18), html("b", grupo.nome), html("span", contaDoGrupo(artigos, valor), "s")), ...rankingDoGrupo(grupo, artigos, valor));
  return lista;
}

/** Rola so a lista: com ela em cima do grafico, rolar a pagina tiraria da vista o ponto clicado. */
function mostraNoRanking(lista) {
  const item = lista.querySelector(".ranking .sel");
  if (!item) return;
  const a = item.getBoundingClientRect(), b = lista.getBoundingClientRect();
  if (a.top < b.top || a.bottom > b.bottom) lista.scrollTop += a.top - b.top - (b.height - a.height) / 2;
}
let ultimoNoRanking = null;

function resumoDoImpacto(artigos, valor, escreve) {
  const maior = valor(artigos[0]), noTopo = artigos.filter(n => valor(n) === maior), zeros = artigos.filter(n => !valor(n)).length;
  if (!maior) return "All of these articles are at zero.";
  const primeiro = noTopo.length === 1 ? `${noTopo[0].curto} comes first, with ${escreve(maior)}.` : `${noTopo.length} articles are tied in first place, with ${escreve(maior)} each.`;
  return primeiro + (zeros ? ` ${zeros} of ${artigos.length} ${zeros === 1 ? "is" : "are"} at zero.` : "");
}

/** O ano que concentra quase tudo, ou null quando os anos separam bem os artigos. */
function anoQueConcentra(artigos) {
  const porAno = new Map();
  for (const { ano } of artigos) porAno.set(ano, (porAno.get(ano) || 0) + 1);
  const [ano, quantos] = [...porAno].sort((a, b) => b[1] - a[1])[0];
  return porAno.size < MINIMO_DE_ANOS || quantos >= artigos.length * PARTE_DO_MESMO_ANO ? ano : null;
}

/** O ranking e o grafico de cada grupo, com a medida a escolha. */
function visaoPorGrupo(visiveis, busca) {
  const qual = medidaDoImpacto(), [nome, valor, escreve, explica] = MEDIDAS_DO_IMPACTO[qual], artigos = visiveis.filter(n => valor(n) != null).sort((a, b) => valor(b) - valor(a) || b.ano - a.ano), achados = artigos.filter(n => casaComBusca(n, busca)), semDado = visiveis.length - artigos.length;
  const ordem = escolhaDe("ordem-do-impacto", "Rank by", "ordemDoImpacto", MEDIDAS_DO_IMPACTO, montaImpacto);
  ordem.querySelector("select").value = qual;
  const notas = [explica, semDado && `${plural(semDado, "article is", "articles are")} left out, ${qual === "recentes" ? `too new to have citations ${noAno}, or without data` : "without this number"}.`].filter(Boolean).join(" "), topo = bloco("faixa-de-situacao", ordem, html("span", notas, "s"));
  if (!achados.length) return [topo, html("p", `No article here has this number: ${nome}.`)];
  const grupos = GRUPOS[estado.cores].map(grupo => ({ grupo, artigos: achados.filter(n => grupo.artigos.has(n.id)) })).filter(g => g.artigos.length);
  const grupo = grupos.find(g => g.grupo.nome === estado.abas.impacto)?.grupo, dentro = n => casaComBusca(n, busca) && (!grupo || grupo.artigos.has(n.id));
  return [topo, html("p", resumoDoImpacto(achados, valor, escreve), "resumo-do-impacto"), bloco("escolha-do-termo", listaDoRanking(grupos, valor, grupo), graficoDoImpacto({ artigos, valor, escreve, grupo, dentro }))];
}

function montaImpacto() {
  const painel = $("#impacto"), rolagem = painel.scrollTop, naLista = $("#ranking-do-impacto")?.scrollTop || 0, foco = painel.contains(document.activeElement) && document.activeElement.dataset.foco, busca = textoBuscado();
  const artigos = nos.filter(n => !estaOculto(n) && n.ano && n.citado != null), achados = artigos.filter(n => casaComBusca(n, busca)).length;
  escondeTrecho();
  if (!achados) {
    painel.replaceChildren(html("p", artigos.length ? "No article matches the filter." : "No visible article has a year and citation data."));
    return;
  }
  painel.replaceChildren(...abas("visaoDoImpacto", [{ id: "geral", nome: "Overview", quantos: achados < artigos.length ? `${achados} of ${artigos.length}` : artigos.length, conteudo: visaoGeral(artigos, busca) }, { id: "grupos", nome: "By group", conteudo: visaoPorGrupo(artigos, busca) }]));
  painel.scrollTop = rolagem;
  const lista = $("#ranking-do-impacto");
  if (lista) {
    lista.scrollTop = naLista;
    if (ultimoNoRanking !== estado.selecionado) mostraNoRanking(lista);
  }
  ultimoNoRanking = estado.selecionado;
  if (foco) { devolveFoco(painel, foco); requestAnimationFrame(() => requestAnimationFrame(() => { if (!painel.contains(document.activeElement)) devolveFoco(painel, foco); })); }
}
