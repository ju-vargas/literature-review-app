// respostas.js, ao lado do index, so existe depois da primeira pergunta
const respostasSalvas = typeof RESPOSTAS === "undefined" ? [] : RESPOSTAS;
const artigoDaChave = new Map(nos.map(n => [chave(n), n]));

function respostasNaCapa() {
  const [ultima, ...antigas] = respostasSalvas.map(blocoResposta);
  if (!ultima) return [];
  if (!antigas.length) return [ultima];
  const caixa = html("details");
  caixa.append(html("summary", `Perguntas anteriores (${antigas.length})`), ...antigas);
  return [ultima, caixa];
}

const oQueLeu = r => r.tipo === "textos"
  ? `lendo ${plural(r.trechos, "trecho", "trechos")} dos textos de ${plural(r.lidos, "artigo", "artigos")}. Procurou: ${r.expressoes.join(", ")}.${r.retiradas ? ` ${plural(r.retiradas, "citação foi retirada", "citações foram retiradas")} por não existir no texto.` : ""}`
  : `lendo só os títulos e resumos de ${r.lidos} artigos.`;

/** A copia ja foi conferida no texto. O PDF abre na pagina, quando ela foi achada. */
function trechoCitado({ artigo, copia, pagina }) {
  const caixa = html("div", null, "trecho-citado"), pe = html("div", null, "fontes"), n = artigoDaChave.get(artigo);
  pe.append(html("span", "Trecho de", "s"), botaoDaFonte(artigo));
  if (n?.pdf) {
    const a = html("a", pagina ? `PDF, página ${pagina}` : "Abrir PDF");
    a.href = (temServidor ? "/pdf?chave=" + encodeURIComponent(artigo) : n.pdf) + (pagina ? "#page=" + pagina : "");
    a.target = "_blank";
    a.rel = "noopener";
    pe.append(a);
  }
  caixa.append(pe, html("blockquote", copia));
  return caixa;
}

function blocoResposta(r) {
  const bloco = html("article", null, "resposta");
  bloco.append(html("h3", r.pergunta), html("div", `${r.quando}. Respondido por IA (${r.modelo}) ${oQueLeu(r)} Confira nos artigos antes de citar.`, "s"));
  if (r.partes.length) bloco.append(html("h4", "Resposta"));
  r.partes.forEach(({ texto, artigos, citacoes: trechos = [] }) => {
    const fontes = html("div", null, "fontes");
    fontes.append(...artigos.map(botaoDaFonte));
    bloco.append(html("p", texto), ...(trechos.length ? trechos.map(trechoCitado) : [fontes]));
  });
  if (!r.partes.length) bloco.append(html("p", r.tipo === "textos" ? "Nenhum trecho achado responde a esta pergunta." : "Nenhum resumo da pesquisa responde a esta pergunta."));
  if (r.leituras.length) bloco.append(html("h4", "O que ler para responder"), listaDeLeitura(r.leituras));
  if (r.limites) bloco.append(html("h4", "Limites"), html("p", r.limites, "s"));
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
  if (!n) return html("span", "artigo retirado da pesquisa", "s");
  const b = html("button", n.curto);
  b.title = n.titulo;
  b.style.setProperty("--cor", grupoDe(n).cor);
  b.onclick = () => { estado.selecionado = null; seleciona(n.id); };
  return b;
}
