// comunidades.js e calculado em Adicionar PDFs da pasta, sem IA
const comunidades = typeof COMUNIDADES === "undefined" ? null : COMUNIDADES;
const nomeDaEquipe = i => { const { nomes: autores, artigos } = comunidades.equipes[i]; return autores.slice(0, 2).join(" and ") + (autores.length > 2 ? " and others" : "") + ` (${plural(artigos.length, "article", "articles")})`; };

function montaEquipes() {
  const painel = $("#equipes"), rolagem = painel.scrollTop;
  if (!comunidades?.equipes.length) return painel.replaceChildren(html("p", "Teams appear after you use Add PDFs from the folder, in Search articles.", "s"));
  const secao = (titulo, explica, ...conteudo) => { const s = html("section"); s.append(html("h3", titulo), html("p", explica, "s"), bloco("grade-de-equipes", ...conteudo)); return s; };
  const { equipes, bolhas, citam, ignoram } = comunidades, varias = equipes.map((e, i) => i).filter(i => equipes[i].artigos.length > 1), sozinhas = equipes.length - varias.length;
  const peso = (de, para) => citam.find(c => c.de === de && c.para === para)?.peso || 0;
  painel.replaceChildren(html("p", "A team gathers the articles that share at least one author. It is a calculation, without AI, using only the articles in this project: a work missing here can change the result.", "s"),
    secao("Same topic, but do not cite each other", "Only counts when an article could have cited the other because it is newer. It may be a gap for your review, or just a work the authors did not know.",
      ...(ignoram.length ? ignoram.map(({ a, b, possiveis, assuntos }) => blocoDeEquipes([a, b], `They could have cited each other ${possiveis} times and did not. Topic: ${assuntos.map(i => temas[i]?.nome).filter(Boolean).join(", ")}.`)) : [html("p", "No pair with at least three possible citations.")])),
    secao("Cite each other", "Teams that cite each other in both directions. Starting from one, it is easy to reach the others; check whether there is work outside this circle.",
      ...(bolhas.length ? bolhas.map(grupo => blocoDeEquipes(grupo, "", tabelaDeCitacoes(grupo, peso))) : [html("p", "No citations in both directions.")])),
    secao("Teams with more than one article", `${plural(sozinhas, "article does not share", "articles do not share")} authors with any other.`, ...(varias.length ? varias.map(i => blocoDeEquipes([i])) : [])));
  painel.scrollTop = rolagem;
}

function tabelaDeCitacoes(grupo, peso) {
  const caixa = html("div", null, "rola"), tabela = html("table"), primeiro = i => comunidades.equipes[i].nomes[0];
  const linha = (tag, valores) => { const tr = html("tr"); tr.append(...valores.map(v => html(tag, v))); return tr; };
  tabela.append(linha("th", ["Citing ↓   Cited →", ...grupo.map(primeiro)]), ...grupo.map(a => linha("td", [primeiro(a), ...grupo.map(b => a === b ? "–" : peso(a, b) || "")])));
  caixa.append(tabela);
  return caixa;
}

function blocoDeEquipes(quais, detalhe, ...antes) {
  const nomesDasEquipes = bloco("", ...quais.map(i => dobra(`equipe-${quais.join("-")}-${i}`, nomeDaEquipe(i), comunidades.equipes[i].artigos.map(c => artigoDaChave.get(c)).filter(Boolean).map(botaoDoArtigo))));
  return bloco("bloco-de-equipes", ...(detalhe ? [html("p", detalhe)] : []), ...antes, nomesDasEquipes);
}
