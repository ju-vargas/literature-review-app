const tendencias = typeof TENDENCIAS === "undefined" ? {} : TENDENCIAS;
const benchmarks = typeof BENCHMARKS === "undefined" ? {} : BENCHMARKS;
const TIPOS_DE_BENCHMARK = { plataforma: "Plataformas", cenario: "Cenários de teste", comparado: "Comparados com" };
const GRAFICO = { altura: 420, topo: 32, base: 28, esquerda: 48, direita: 24, linhas: 5, entreAnos: 44 };
const RUMOS = { cresce: "Crescendo", cai: "Em queda", igual: "Sem mudança clara", poucos: "Poucos trabalhos para dizer" };
const JANELA = 3, MUDANCA = 1.5, MINIMO_DE_TRABALHOS = 30;
const MAIS_USADOS = 10, MINIMO_PARA_TENDENCIA = 4;

function montaTendencias() {
  const painel = $("#tendencias"), rolagem = painel.scrollTop;
  const naLista = $("#termos-da-tendencia")?.scrollTop || 0;
  painel.replaceChildren(secaoDaLiteratura(), secaoDosBenchmarks());
  painel.scrollTop = rolagem;
  if ($("#termos-da-tendencia")) $("#termos-da-tendencia").scrollTop = naLista;
}

function secaoDaLiteratura() {
  const secao = html("section"), termos = Object.entries(tendencias).map(([termo, t]) => leTermo(termo, t)), acoes = html("div", null, "acoes"), contar = botaoDaAcao("tendencias");
  contar.disabled ||= !termosEm("aprovado").length;
  acoes.append(contar);
  secao.append(html("h3", "Trabalhos por ano na OpenAlex"));
  if (!termos.length) {
    secao.append(html("p", termosEm("aprovado").length || !temServidor ? "Conte os trabalhos para ver se cada termo aprovado cresce ou diminui na área toda, e não só na sua pesquisa."
      : "Aprove termos em Buscar artigos: cada um vira um gráfico.", "s"), acoes);
    return secao;
  }
  const semTrabalhos = termos.filter(t => !t.total), semContagem = termosEm("aprovado").filter(t => !tendencias[t.termo]).length;
  const grupos = Object.entries(RUMOS).map(([rumo, titulo]) => ({ rumo, titulo, termos: termos.filter(t => t.total && t.rumo === rumo).sort((a, b) => b.depois - a.depois || b.total - a.total) }));
  const quantos = Object.fromEntries(grupos.map(g => [g.rumo, g.termos.length]));
  const outros = [[quantos.igual, "sem mudança clara"], [quantos.poucos, "com poucos trabalhos para dizer"], [semTrabalhos.length, "sem nenhum trabalho"]].filter(([q]) => q).map(([q, nome]) => `${q} ${nome}`);
  secao.append(html("p", `${quantos.cresce || "Nenhum"} de ${plural(termos.length, "termo", "termos")} ${quantos.cresce > 1 ? "crescem" : "cresce"} e ${quantos.cai || "nenhum"} ${quantos.cai > 1 ? "caem" : "cai"}.${outros.length ? ` Os outros: ${outros.join(", ")}.` : ""}`, "resumo-das-tendencias"));
  if (semContagem) secao.append(html("p", `${plural(semContagem, "termo aprovado ainda não foi contado", "termos aprovados ainda não foram contados")}.`));
  if (semTrabalhos.length < termos.length) secao.append(escolhaDoTermo(grupos.filter(g => g.termos.length)));
  if (semTrabalhos.length) secao.append(html("p", `Sem trabalhos nesse período: ${semTrabalhos.map(t => t.termo).join("; ")}.`, "s"));
  secao.append(acoes, tabelaDosAnos(termos));
  return secao;
}

const decimal = n => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** O ultimo ano contado fica fora da comparacao, porque ainda nao tinha acabado. */
function leTermo(termo, { anos }) {
  const pares = Object.entries(anos), completos = pares.slice(0, -1), soma = lista => lista.reduce((a, [, q]) => a + q, 0), periodo = lista => `${lista[0][0]} a ${lista.at(-1)[0]}`;
  const novos = completos.slice(-JANELA), velhos = completos.slice(-2 * JANELA, -JANELA), depois = soma(novos), antes = soma(velhos);
  const rumo = antes + depois < MINIMO_DE_TRABALHOS ? "poucos" : depois >= MUDANCA * antes ? "cresce" : antes >= MUDANCA * depois ? "cai" : "igual";
  const comparacao = `${depois} de ${periodo(novos)}; ${antes === 1 ? "era" : "eram"} ${antes} de ${periodo(velhos)}`;
  return { termo, pares, total: soma(pares), antes, depois, rumo, comparacao };
}

/** Sem as aspas e com os operadores apagados. O termo exato fica no title e na tabela. */
function termoLegivel(termo, tag) {
  const titulo = html(tag);
  titulo.title = termo;
  titulo.append(...termo.replaceAll('"', "").split(/\b(AND NOT|AND|OR|NOT)\b/).map((parte, i) => i % 2 ? html("span", parte, "operador") : parte));
  return titulo;
}

const vezes = ({ rumo, antes, depois }) => rumo !== "poucos" && antes ? `${decimal(depois / antes)}×` : "";

function escolhaDoTermo(grupos) {
  const caixa = html("div", null, "escolha-do-termo"), lista = html("div"), lugar = html("div"), botoes = new Map(), todos = grupos.flatMap(g => g.termos);
  lista.id = "termos-da-tendencia";
  const mostra = t => {
    estado.abas.tendencia = t.termo;
    for (const [outro, b] of botoes) b.setAttribute("aria-pressed", outro === t);
    lugar.replaceChildren(graficoDoTermo(t));
  };
  for (const { titulo, termos } of grupos) {
    lista.append(html("h4", `${titulo} (${termos.length})`), ...termos.map(t => {
      const b = botao("", "", () => mostra(t));
      b.append(termoLegivel(t.termo, "span"), html("b", vezes(t)));
      botoes.set(t, b);
      return b;
    }));
  }
  mostra(todos.find(t => t.termo === estado.abas.tendencia) || todos[0]);
  caixa.append(lista, lugar);
  return caixa;
}

/** Desenhado de novo quando a largura muda, para a letra nao encolher junto. */
function graficoDoTermo(t) {
  const caixa = html("figure", null, "grafico-do-termo"), contas = html("p", t.comparacao + "."), lugar = html("div");
  if (vezes(t)) contas.prepend(html("b", vezes(t)), " ");
  caixa.append(termoLegivel(t.termo, "figcaption"), contas, lugar);
  lugar.style.height = GRAFICO.altura + "px";
  let largura = 0;
  new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.width || Math.round(contentRect.width) === largura) return;
    largura = Math.round(contentRect.width);
    const comFoco = lugar.contains(document.activeElement);
    lugar.replaceChildren(desenhaTermo(t, largura));
    if (comFoco) lugar.firstChild.focus();
  }).observe(lugar);
  return caixa;
}

/** Passo redondo (1, 2 ou 5 vezes uma potencia de 10) para as linhas da escala. */
function passoDaEscala(maior) {
  const bruto = maior / GRAFICO.linhas, potencia = 10 ** Math.floor(Math.log10(bruto));
  return Math.max(1, [1, 2, 5, 10].find(m => m * potencia >= bruto) * potencia);
}

function desenhaTermo({ termo, pares, total, antes, depois, comparacao }, largura) {
  const { altura, topo, base, esquerda, direita, entreAnos } = GRAFICO, chao = altura - base, ultimo = pares.length - 1, vao = (largura - esquerda - direita) / ultimo;
  const maior = Math.max(...pares.map(([, q]) => q)), passo = passoDaEscala(maior), teto = Math.ceil(maior / passo) * passo, cadaAno = Math.ceil(entreAnos / vao);
  const x = i => esquerda + i * vao, y = q => chao - q / teto * (chao - topo);
  const tela = svg("svg", { width: largura, height: altura, role: "img", tabindex: 0, "aria-label": `${termo}: ${comparacao}. ${plural(total, "trabalho", "trabalhos")} no total. Use as setas para ler cada ano.` });
  const faixa = (de, soma) => tela.append(svg("rect", { x: x(de) - vao / 2 + 1, y: 0, width: JANELA * vao - 2, height: chao, class: "faixa" }), svg("text", { x: x(de + (JANELA - 1) / 2), y: 20, "text-anchor": "middle", class: "soma" }, soma));
  faixa(ultimo - 2 * JANELA, antes);
  faixa(ultimo - JANELA, depois);
  for (let q = 0; q <= teto; q += passo) tela.append(svg("line", { x1: esquerda, x2: largura - direita, y1: y(q), y2: y(q), class: "eixo" }), svg("text", { x: esquerda - 12, y: y(q) + 5, "text-anchor": "end" }, q));
  pares.forEach(([ano], i) => { if ((ultimo - i) % cadaAno === 0) tela.append(svg("text", { x: x(i), y: altura - 6, "text-anchor": "middle" }, ano)); });
  const pontos = pares.map(([, q], i) => [i, q]), traco = de => "M" + de.map(([i, q]) => `${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join("L");
  const guia = svg("line", { y1: topo, y2: chao, class: "guia" }), marca = svg("circle", { r: 5 }), leitura = svg("text", { class: "leitura", "aria-live": "polite" }), cursor = [guia, marca, leitura];
  tela.append(svg("path", { d: traco(pontos.slice(0, -1)) }), svg("path", { d: traco(pontos.slice(-2)), class: "incompleto" }), ...cursor);
  let atual = ultimo;
  const mostra = i => {
    atual = Math.max(0, Math.min(ultimo, i));
    const [ano, q] = pares[atual], aEsquerda = atual > ultimo / 2;
    for (const e of cursor) e.setAttribute("visibility", "visible");
    guia.setAttribute("x1", x(atual)); guia.setAttribute("x2", x(atual));
    marca.setAttribute("cx", x(atual)); marca.setAttribute("cy", y(q));
    leitura.setAttribute("x", x(atual) + (aEsquerda ? -12 : 12)); leitura.setAttribute("y", Math.max(topo + 16, y(q) - 12));
    leitura.setAttribute("text-anchor", aEsquerda ? "end" : "start");
    leitura.textContent = `${ano}: ${plural(q, "trabalho", "trabalhos")}${atual === ultimo ? ", ano incompleto" : ""}`;
  };
  const esconde = () => { for (const e of cursor) e.setAttribute("visibility", "hidden"); };
  esconde();
  tela.onpointermove = ev => mostra(Math.round((ev.clientX - tela.getBoundingClientRect().left - esquerda) / vao));
  tela.onpointerleave = tela.onblur = esconde;
  tela.onfocus = () => { if (tela.matches(":focus-visible")) mostra(atual); };
  tela.onkeydown = ev => {
    const para = { ArrowLeft: atual - 1, ArrowRight: atual + 1, Home: 0, End: ultimo }[ev.key];
    if (para == null) return;
    ev.preventDefault();
    mostra(para);
  };
  return tela;
}

function tabelaDosAnos(termos) {
  const rolagem = html("div", null, "rola"), tabela = html("table"), anos = [...new Set(termos.flatMap(t => t.pares.map(([ano]) => ano)))].sort();
  const linha = (tag, valores) => { const tr = html("tr"); tr.append(...valores.map(v => html(tag, v))); return tr; };
  tabela.append(linha("th", ["Termo", ...anos]), ...termos.map(({ termo, pares }) => { const q = Object.fromEntries(pares); return linha("td", [termo, ...anos.map(a => q[a] ?? "")]); }));
  rolagem.append(tabela);
  return dobra("tendencia-tabela", "Ver os números em tabela", [rolagem]);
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
