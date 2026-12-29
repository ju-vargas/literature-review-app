const tendencias = typeof TENDENCIAS === "undefined" ? {} : TENDENCIAS;
const benchmarks = typeof BENCHMARKS === "undefined" ? {} : BENCHMARKS;
const TIPOS_DE_BENCHMARK = { plataforma: "Plataformas", cenario: "Cenários de teste", comparado: "Comparados com" };
const QUADRO = { largura: 260, altura: 96, topo: 12, base: 18, lado: 4 };
const MAIS_USADOS = 10, MINIMO_PARA_TENDENCIA = 4;

function montaTendencias() {
  const painel = $("#tendencias"), rolagem = painel.scrollTop;
  painel.replaceChildren(secaoDaLiteratura(), secaoDosBenchmarks());
  painel.scrollTop = rolagem;
}

function secaoDaLiteratura() {
  const secao = html("section"), termos = Object.entries(tendencias), acoes = html("div", null, "acoes"), contar = botaoDaAcao("tendencias");
  contar.disabled ||= !termosEm("aprovado").length;
  acoes.append(contar);
  secao.append(html("h3", "Trabalhos por ano na OpenAlex"));
  if (!termos.length) {
    secao.append(html("p", termosEm("aprovado").length || !temServidor ? "Conte os trabalhos para ver se cada termo aprovado cresce ou diminui na área toda, e não só na sua pesquisa."
      : "Aprove termos em Buscar artigos: cada um vira um gráfico.", "s"), acoes);
    return secao;
  }
  const total = ({ anos }) => Object.values(anos).reduce((a, b) => a + b, 0), grade = html("div", null, "quadros-de-tendencia"), vazios = termos.filter(([, t]) => !total(t)).map(([termo]) => termo);
  grade.append(...termos.filter(([, t]) => total(t)).sort((a, b) => total(b[1]) - total(a[1])).map(([termo, t]) => quadroDoTermo(termo, t, total(t))));
  secao.append(html("p", `Um quadro por termo, do que tem mais trabalhos ao que tem menos. Cada quadro tem a própria escala, então compare as formas, não as alturas. O ano atual está incompleto e aparece tracejado. Contado em ${termos.map(([, t]) => t.quando).sort()[0]}.`, "s"),
    acoes, grade, ...(vazios.length ? [html("p", `Sem trabalhos nesse período: ${vazios.join("; ")}.`, "s")] : []), tabelaDosAnos(termos));
  return secao;
}

function quadroDoTermo(termo, { anos }, total) {
  const { largura, altura, topo, base, lado } = QUADRO, pares = Object.entries(anos), maior = Math.max(...pares.map(([, q]) => q));
  const x = i => lado + i * (largura - 2 * lado) / (pares.length - 1), y = q => altura - base - q / maior * (altura - base - topo);
  const caixa = html("figure"), tela = svg("svg", { viewBox: `0 0 ${largura} ${altura}`, role: "img", "aria-label": `${termo}: ${total} trabalhos, máximo de ${maior} em um ano` }), leitura = html("div", "", "s");
  const traco = de => "M" + de.map(([i, q]) => `${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join("L"), pontos = pares.map(([, q], i) => [i, q]);
  const guia = svg("line", { y1: topo, y2: altura - base, class: "guia", visibility: "hidden" }), marca = svg("circle", { r: 4, visibility: "hidden" });
  tela.append(svg("line", { x1: 0, x2: largura, y1: altura - base, y2: altura - base, class: "eixo" }), svg("path", { d: traco(pontos.slice(0, -1)) }), svg("path", { d: traco(pontos.slice(-2)), class: "incompleto" }),
    svg("text", { x: 0, y: altura - 4 }, pares[0][0]), svg("text", { x: largura, y: altura - 4, "text-anchor": "end" }, pares.at(-1)[0]), guia, marca);
  const resumo = `${plural(total, "trabalho", "trabalhos")}, até ${maior} por ano`;
  leitura.textContent = resumo;
  tela.onpointermove = ev => {
    const area = tela.getBoundingClientRect(), i = Math.max(0, Math.min(pares.length - 1, Math.round(((ev.clientX - area.left) / area.width * largura - lado) / (largura - 2 * lado) * (pares.length - 1))));
    for (const e of [guia, marca]) e.setAttribute("visibility", "visible");
    guia.setAttribute("x1", x(i)); guia.setAttribute("x2", x(i));
    marca.setAttribute("cx", x(i)); marca.setAttribute("cy", y(pares[i][1]));
    leitura.textContent = `${pares[i][0]}: ${plural(pares[i][1], "trabalho", "trabalhos")}`;
  };
  tela.onpointerleave = () => { for (const e of [guia, marca]) e.setAttribute("visibility", "hidden"); leitura.textContent = resumo; };
  caixa.append(html("figcaption", termo), tela, leitura);
  return caixa;
}

function tabelaDosAnos(termos) {
  const caixa = html("details"), rolagem = html("div", null, "rola"), tabela = html("table"), anos = Object.keys(termos[0][1].anos);
  const linha = (tag, valores) => { const tr = html("tr"); tr.append(...valores.map(v => html(tag, v))); return tr; };
  tabela.append(linha("th", ["Termo", ...anos]), ...termos.map(([termo, t]) => linha("td", [termo, ...anos.map(a => t.anos[a] ?? "")])));
  rolagem.append(tabela);
  caixa.append(html("summary", "Ver os números em tabela"), rolagem);
  return caixa;
}

function secaoDosBenchmarks() {
  const secao = html("section"), acoes = html("div", null, "acoes"), lidos = nos.filter(n => benchmarks[chave(n)]), colunas = html("div", null, "colunas-de-barras");
  if (pendentes("benchmarks") || !lidos.length) acoes.append(botaoDaAcao("benchmarks"));
  secao.append(html("h3", "Como os artigos são avaliados"), html("p", lidos.length ? `Em ${plural(lidos.length, "artigo lido", "artigos lidos")} por IA. Clique em uma barra para ver os artigos e a frase de cada um. Emergindo e em queda comparam a parte dos artigos que usa cada item na metade mais nova e na metade mais antiga da sua pesquisa, a partir de ${MINIMO_PARA_TENDENCIA} usos: são poucos artigos, então é um indício.` : "Mostra em que plataformas e cenários os artigos da sua pesquisa são avaliados, e contra quais algoritmos.", "s"), acoes);
  if (!lidos.length) return secao;
  for (const [tipo, titulo] of Object.entries(TIPOS_DE_BENCHMARK)) {
    const usos = new Map();
    lidos.forEach(n => benchmarks[chave(n)].filter(i => i.tipo === tipo).forEach(i => usos.set(i.nome, [...(usos.get(i.nome) || []), { n, copia: i.copia }])));
    const ordem = [...usos].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])), coluna = html("div"), maior = ordem[0]?.[1].length;
    const barras = lista => lista.map(([nome, artigos]) => barraDeUso(nome, artigos, maior, rumoDoUso(artigos, lidos)));
    coluna.append(html("h4", titulo), ...(ordem.length ? barras(ordem.slice(0, MAIS_USADOS)) : [html("p", "Nada achado nos textos.", "s")]));
    if (ordem.length > MAIS_USADOS) coluna.append(dobra("usos-" + tipo, `Mais ${ordem.length - MAIS_USADOS}`, barras(ordem.slice(MAIS_USADOS))));
    colunas.append(coluna);
  }
  secao.append(colunas);
  return secao;
}

/** Compara proporcoes, e nao totais, porque a pesquisa pode ter mais artigos de um periodo que de outro. */
function rumoDoUso(artigos, lidos) {
  const anos = lidos.map(n => n.ano).filter(Boolean).sort((a, b) => a - b), corte = anos[Math.floor(anos.length / 2)];
  const parte = nova => { const total = anos.filter(a => (a >= corte) === nova).length; return total ? artigos.filter(({ n }) => n.ano && (n.ano >= corte) === nova).length / total : null; };
  const antes = parte(false), depois = parte(true);
  if (artigos.length < MINIMO_PARA_TENDENCIA || antes == null || depois == null) return "";
  return depois >= 2 * antes ? "emergindo" : antes >= 2 * depois ? "em queda" : "";
}

function barraDeUso(nome, artigos, maior, rumo) {
  const b = botao("", "barra-de-uso", () => abreDialogo(nome, [html("p", "Lido por IA. A frase foi conferida no texto do artigo.", "s"), ...artigos.sort((a, b) => (b.n.ano || 0) - (a.n.ano || 0)).map(({ n, copia }) => {
    const item = html("div", null, "uso");
    item.append(botaoDoArtigo(n), html("blockquote", copia));
    return item;
  })], [], { larga: true }));
  const barra = html("span", null, "barra");
  barra.style.setProperty("--parte", artigos.length / maior);
  const rotulo = html("span", nome), anos = artigos.map(a => a.n.ano).filter(Boolean), de = Math.min(...anos), ate = Math.max(...anos);
  if (rumo) rotulo.append(" ", html("span", rumo, "selo"));
  b.append(rotulo, html("span", artigos.length, "s"), barra, ...(anos.length ? [html("span", de === ate ? `${de}` : `${de} a ${ate}`, "s anos")] : []));
  b.title = nomes(artigos.map(a => a.n));
  return b;
}

function botaoDoArtigo(n) {
  const b = botao("", "item", () => { $("#dialogo").close(); estado.selecionado = null; seleciona(n.id); });
  b.style.setProperty("--cor", grupoDe(n).cor);
  b.append(html("b", n.curto), n.titulo);
  return b;
}
