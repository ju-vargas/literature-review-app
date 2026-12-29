// respostas.js, ao lado do index, so existe depois da primeira pergunta
const respostasSalvas = typeof RESPOSTAS === "undefined" ? [] : RESPOSTAS;
const artigoDaChave = new Map(nos.map(n => [chave(n), n]));

function respostasNaCapa() {
  const [ultima, ...antigas] = respostasSalvas.map(blocoResposta);
  if (!ultima) return [];
  if (!antigas.length) return [ultima];
  const caixa = html("details");
  caixa.append(html("summary", `Earlier questions (${antigas.length})`), ...antigas);
  return [ultima, caixa];
}

const oQueLeu = r => r.tipo === "textos"
  ? `reading ${plural(r.trechos, "excerpt", "excerpts")} from the text of ${plural(r.lidos, "article", "articles")}. Searched for: ${r.expressoes.join(", ")}.${r.retiradas ? ` ${plural(r.retiradas, "quote was removed", "quotes were removed")} for not being in the text.` : ""}`
  : `reading only the titles and abstracts of ${r.lidos} articles.`;

/** A copia ja foi conferida no texto. O PDF abre na pagina, quando ela foi achada. */
function trechoCitado({ artigo, copia, pagina }) {
  const caixa = html("div", null, "trecho-citado"), pe = html("div", null, "fontes"), n = artigoDaChave.get(artigo);
  pe.append(html("span", "Excerpt from", "s"), botaoDaFonte(artigo));
  if (n?.pdf) {
    pe.append(botao(pagina ? `See in the PDF, p. ${pagina}` : "See in the PDF", "", () => abreLeitor(artigo, { texto: copia, pagina })));
  }
  caixa.append(pe, html("blockquote", copia));
  return caixa;
}

function blocoResposta(r) {
  const bloco = html("article", null, "resposta");
  bloco.append(html("h3", r.pergunta), html("div", `${r.quando}. Answered by AI (${r.modelo}) ${oQueLeu(r)} Check the articles before citing.`, "s"));
  if (r.partes.length) bloco.append(html("h4", "Answer"));
  r.partes.forEach(({ texto, artigos, citacoes: trechos = [] }) => {
    const fontes = html("div", null, "fontes");
    fontes.append(...artigos.map(botaoDaFonte));
    bloco.append(html("p", texto), ...(trechos.length ? trechos.map(trechoCitado) : [fontes]));
  });
  if (!r.partes.length) bloco.append(html("p", r.tipo === "textos" ? "No excerpt found answers this question." : "No abstract in the project answers this question."));
  if (r.leituras.length) bloco.append(html("h4", "What to read for an answer"), listaDeLeitura(r.leituras));
  if (r.limites) bloco.append(html("h4", "Limits"), html("p", r.limites, "s"));
  const procurar = botaoDaAcao("sugerir");
  procurar.onclick = () => confirma("sugerir", { texto: r.pergunta });
  bloco.append(procurar);
  return bloco;
}

function listaDeLeitura(leituras) {
  const lista = html("ol", null, "leituras");
  lista.append(...leituras.map(({ artigo, motivo }) => {
    const item = html("li"), n = artigoDaChave.get(artigo);
    item.append(botaoDaFonte(artigo), ...(n ? [controleDeMarca(n, "lido"), html("div", n.titulo)] : []), html("div", motivo, "s"));
    return item;
  }));
  return lista;
}

function botaoDaFonte(chaveDoArtigo) {
  const n = artigoDaChave.get(chaveDoArtigo);
  if (!n) return html("span", "article removed from the project", "s");
  const b = html("button", n.curto);
  b.title = n.titulo;
  b.style.setProperty("--cor", grupoDe(n).cor);
  b.onclick = () => { estado.selecionado = null; seleciona(n.id); };
  return b;
}
