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

function blocoResposta(r) {
  const bloco = html("article", null, "resposta");
  bloco.append(html("h3", r.pergunta), html("div", `${r.quando}. Respondido por IA (${r.modelo}) lendo só os títulos e resumos de ${r.lidos} artigos. Confira nos artigos antes de citar.`, "s"));
  r.partes.forEach(({ texto, artigos }) => {
    const fontes = html("div", null, "fontes");
    fontes.append(...artigos.map(botaoDaFonte));
    bloco.append(html("p", texto), fontes);
  });
  if (!r.partes.length) bloco.append(html("p", "Nenhum resumo da pesquisa responde a esta pergunta."));
  if (r.leituras.length) bloco.append(html("h4", "O que ler para responder"), listaDeLeitura(r.leituras));
  if (r.limites) bloco.append(html("p", "Limites: " + r.limites, "s"));
  const procurar = botaoDaAcao("pesquisar");
  procurar.onclick = () => confirma("pesquisar", { texto: r.pergunta });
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
