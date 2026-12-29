const PRISMA = { largura: 860, coluna: 300, lateral: 250, vao: 34, linha: 20, folga: 12, letras: 38, letrasLateral: 31 };

async function montaPrisma() {
  const painel = $("#prisma");
  if (!temServidor) return painel.replaceChildren(html("p", "To see the diagram, run python3 -m mapa abrir.", "s"));
  try {
    const n = await pede("prisma"), desenho = desenhaPrisma(n);
    painel.replaceChildren(cascataDoPrisma(n), html("h3", "Full diagram"), bloco("diagrama", desenho, bloco("", ...notasDoPrisma(n))));
    $("#baixar-prisma").onclick = () => baixaSvg(desenho);
  } catch (e) { painel.replaceChildren(html("p", e.message, "erro")); }
}

/** O mesmo diagrama em tres numeros. Achados = ficaram de fora + sem decisao + incluidos. */
function cascataDoPrisma(n) {
  const b = n.da_busca, o = n.outras, soma = lista => lista.reduce((s, r) => s + r.quantos, 0), cascata = html("ol", null, "cascata");
  const retirados = n.duplicados + n.ja_na_base + n.sem_doi, excluidos = soma(b.excluidos) + soma(o.excluidos), semTexto = b.sem_texto + o.sem_texto;
  const porLer = b.por_ler + o.por_ler;
  const passos = [["Identification", n.registros + o.procurados, "records identified", `${n.registros} from databases, ${o.procurados} from other sources`],
    ["Screening", retirados + soma(n.recusados) + semTexto + excluidos, "left out", `${plural(retirados, "duplicate", "duplicates")} or without DOI, ${plural(soma(n.recusados), "rejected", "rejected")}, ${semTexto} without text, ${plural(excluidos, "excluded", "excluded")}${n.pendentes ? `. Awaiting decision: ${n.pendentes}` : ""}`],
    ["Included", n.incluidos, "studies included", porLer ? `${porLer} still to read` : n.incluidos ? "all read" : ""]];
  cascata.append(...passos.map(([etapa, quantos, nome, detalhe]) => {
    const li = html("li"), cartao = html("div"), texto = html("div");
    texto.append(html("b", nome), html("div", detalhe, "s"));
    cartao.append(html("strong", quantos), texto);
    li.append(html("span", etapa, "s"), cartao);
    return li;
  }));
  return cascata;
}

function notasDoPrisma(n) {
  const b = n.da_busca, o = n.outras;
  const notas = html("p", null, "s"), baixar = html("button", "Download SVG"), acoes = html("p");
  notas.textContent = "Counted from your searches and decisions. Other sources: articles you put in the folder without going through the search. "
    + (n.pendentes ? `${plural(n.pendentes, "article is", "articles are")} still waiting for a decision: the diagram is not final. ` : "")
    + (n.fora_do_mapa ? `${plural(n.fora_do_mapa, "accepted article is", "accepted articles are")} not on the map yet and ${n.fora_do_mapa === 1 ? "counts" : "count"} as without text. ` : "")
    + (b.por_ler + o.por_ler ? `${plural(b.por_ler + o.por_ler, "article with text is", "articles with text are")} not marked as read yet: the full-text assessment is not finished. ` : "")
    + "To change a reason, use the article details or the list of rejected articles.";
  baixar.id = "baixar-prisma";
  baixar.type = "button";
  acoes.append(baixar);
  return [notas, acoes];
}

/** O arquivo baixado nao leva a folha de estilo, entao as cores entram no desenho ja resolvidas. */
const corDaPagina = nome => getComputedStyle(document.documentElement).getPropertyValue("--" + nome).trim();

const quebra = (texto, letras) => texto.split(" ").reduce((linhas, palavra) => {
  const ultima = linhas.at(-1);
  if (ultima && (ultima + " " + palavra).length <= letras) linhas[linhas.length - 1] += " " + palavra;
  else linhas.push(palavra);
  return linhas;
}, []);
const itens = lista => lista.map(({ motivo, quantos }) => `${motivo}: ${quantos}`);

/** Colunas do PRISMA 2020: a busca com as retiradas ao lado e, a direita, as outras fontes. */
function desenhaPrisma(n) {
  const { largura, coluna, lateral, vao, linha, folga, letras, letrasLateral } = PRISMA, x = [0, coluna + vao, largura - 236];
  const periodo = n.primeira && (n.primeira === n.ultima ? ` in ${n.primeira}` : ` from ${n.primeira} to ${n.ultima}`);
  const b = n.da_busca, o = n.outras;
  const linhas = [
    ["Identification", [`Records identified from databases: ${n.registros}`, ...(periodo ? [`Searches${periodo}`] : []), ...Object.entries(n.bases).map(([base, q]) => `${base}: ${q}`)],
      ["Records removed before screening:", `Duplicate records: ${n.duplicados}`, `Already in the project: ${n.ja_na_base}`, `Without DOI: ${n.sem_doi}`], [`Records identified from other sources: ${o.procurados}`]],
    ["Screening", [`Records screened: ${n.triados}`, ...(n.pendentes ? [`Awaiting decision: ${n.pendentes}`] : [])], [`Records excluded: ${n.recusados.reduce((s, r) => s + r.quantos, 0)}`, ...itens(n.recusados)], null],
    ["Screening", [`Reports sought for retrieval: ${b.procurados}`], [`Reports not retrieved: ${b.sem_texto}`], [`Reports sought for retrieval: ${o.procurados}`, `Reports not retrieved: ${o.sem_texto}`]],
    ["Screening", [`Reports assessed for eligibility: ${b.avaliados}`, ...(b.por_ler ? [`Still to read: ${b.por_ler}`] : [])], [`Reports excluded: ${b.avaliados - b.incluidos}`, ...itens(b.excluidos)], [`Reports assessed for eligibility: ${o.avaliados}`, ...(o.por_ler ? [`Still to read: ${o.por_ler}`] : []), `Reports excluded: ${o.avaliados - o.incluidos}`, ...itens(o.excluidos)]],
    ["Included", [`Studies included in review: ${n.incluidos}`, `From the search: ${b.incluidos}`, `From other sources: ${o.incluidos}`], null, null],
  ];
  const [tinta, apoio, papel, contorno] = ["t1", "t2", "papel", "aresta"].map(corDaPagina);
  const larguras = [coluna, lateral, 236], tela = svg("svg", { xmlns: "http://www.w3.org/2000/svg", role: "img", "aria-label": `PRISMA diagram: ${n.incluidos} studies included`, "font-family": "Times New Roman, Times, Liberation Serif, serif", "font-size": 16 });
  const defs = svg("defs"), ponta = svg("marker", { id: "ponta", viewBox: "0 0 8 8", refX: 8, refY: 4, markerWidth: 8, markerHeight: 8, orient: "auto", markerUnits: "userSpaceOnUse" });
  ponta.append(svg("path", { d: "M0 0L8 4L0 8z", fill: tinta }));
  defs.append(ponta);
  tela.append(defs);
  const seta = d => tela.append(svg("path", { d, fill: "none", stroke: tinta, "marker-end": "url(#ponta)" }));
  let y = 0, etapa = "", antes = [null, null, null];
  linhas.forEach(([nome, ...caixas], i) => {
    if (nome !== etapa) {
      tela.append(svg("text", { x: 0, y: y + 16, "font-weight": 600, fill: apoio }, etapa = nome));
      y += 28;
    }
    const textos = caixas.map((c, k) => c && c.flatMap((t, item) => quebra(t, k === 0 ? letras : letrasLateral).map(texto => ({ texto, titulo: item === 0 }))));
    const alto = Math.max(...textos.map(t => t ? t.length * linha + 2 * folga : 0));
    textos.forEach((t, k) => {
      if (!t) return;
      tela.append(svg("rect", { x: x[k] + 1, y: y + 1, width: larguras[k] - 2, height: alto, rx: 12, fill: papel, ...(k === 0 && i === linhas.length - 1 ? { stroke: tinta, "stroke-width": 2 } : { stroke: contorno }) }));
      t.forEach(({ texto, titulo }, l) => tela.append(svg("text", { x: x[k] + folga, y: y + folga + 14 + l * linha, fill: tinta, "font-weight": titulo ? 600 : 400 }, texto)));
      const meio = x[k] + larguras[k] / 2;
      if (k === 1) seta(`M${coluna} ${y + alto / 2}H${x[1]}`);
      else if (antes[k] != null) seta(`M${meio} ${antes[k]}V${y}`);
    });
    if (i === linhas.length - 1) seta(`M${x[2] + 118} ${antes[2]}V${y + alto / 2}H${coluna}`);
    antes = antes.map((v, k) => textos[k] ? y + alto + 1 : v);
    y += alto + 26;
  });
  tela.setAttribute("viewBox", `0 0 ${largura} ${y - 24}`);
  tela.setAttribute("width", largura);
  return tela;
}

function baixaSvg(desenho) {
  const a = html("a");
  a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(desenho)], { type: "image/svg+xml" }));
  a.download = `prisma-${PROJETO.id}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
