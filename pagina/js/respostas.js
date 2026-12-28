// respostas.js, ao lado do index, so existe depois da primeira pergunta
const respostasSalvas = typeof RESPOSTAS === "undefined" ? [] : RESPOSTAS;
const artigoDaChave = new Map(nos.map(n => [chave(n), n]));

function montaRespostas() {
  $("#respostas").replaceChildren(...respostasSalvas.map(blocoResposta));
  if (!respostasSalvas.length) $("#respostas").append(html("p", "Nenhuma pergunta ainda. Use o botão \"Perguntar aos artigos\", acima.", "s"));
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
  if (r.limites) bloco.append(html("p", "Limites: " + r.limites, "s"));
  return bloco;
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
