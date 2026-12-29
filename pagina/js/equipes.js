// comunidades.js e calculado em Adicionar PDFs da pasta, sem IA
const comunidades = typeof COMUNIDADES === "undefined" ? null : COMUNIDADES;
const nomeDaEquipe = i => { const { nomes: autores, artigos } = comunidades.equipes[i]; return autores.slice(0, 2).join(" e ") + (autores.length > 2 ? " e outros" : "") + ` (${plural(artigos.length, "artigo", "artigos")})`; };

function montaEquipes() {
  const painel = $("#equipes"), rolagem = painel.scrollTop;
  if (!comunidades?.equipes.length) return painel.replaceChildren(html("p", "As equipes aparecem depois de Adicionar PDFs da pasta, em Buscar artigos.", "s"));
  const secao = (titulo, explica, ...conteudo) => { const s = html("section"); s.append(html("h3", titulo), html("p", explica, "s"), bloco("grade-de-equipes", ...conteudo)); return s; };
  const { equipes, bolhas, citam, ignoram } = comunidades, varias = equipes.map((e, i) => i).filter(i => equipes[i].artigos.length > 1), sozinhas = equipes.length - varias.length;
  const peso = (de, para) => citam.find(c => c.de === de && c.para === para)?.peso || 0;
  painel.replaceChildren(html("p", "Uma equipe junta os artigos que têm algum autor em comum. É um cálculo, sem IA, só com os artigos desta pesquisa: um trabalho que falta aqui pode mudar o resultado.", "s"),
    secao("Tratam do mesmo assunto e não se citam", "Só conta quando um artigo podia citar o outro, por ser mais novo. Pode ser uma lacuna para a sua revisão, ou só um trabalho que os autores não conheciam.",
      ...(ignoram.length ? ignoram.map(({ a, b, possiveis, assuntos }) => blocoDeEquipes([a, b], `Podiam se citar ${possiveis} vezes e não se citaram. Assunto: ${assuntos.map(i => temas[i]?.nome).filter(Boolean).join(", ")}.`)) : [html("p", "Nenhum par com pelo menos três citações possíveis.")])),
    secao("Citam umas às outras", "Equipes que se citam nos dois sentidos. Quem parte de uma delas chega fácil às outras; confira se há trabalho fora desse círculo.",
      ...(bolhas.length ? bolhas.map(grupo => blocoDeEquipes(grupo, "", tabelaDeCitacoes(grupo, peso))) : [html("p", "Nenhuma citação nos dois sentidos.")])),
    secao("Equipes com mais de um artigo", `${plural(sozinhas, "artigo não divide", "artigos não dividem")} autores com nenhum outro.`, ...(varias.length ? varias.map(i => blocoDeEquipes([i])) : [])));
  painel.scrollTop = rolagem;
}

function tabelaDeCitacoes(grupo, peso) {
  const caixa = html("div", null, "rola"), tabela = html("table"), primeiro = i => comunidades.equipes[i].nomes[0];
  const linha = (tag, valores) => { const tr = html("tr"); tr.append(...valores.map(v => html(tag, v))); return tr; };
  tabela.append(linha("th", ["Quem cita ↓   Quem é citado →", ...grupo.map(primeiro)]), ...grupo.map(a => linha("td", [primeiro(a), ...grupo.map(b => a === b ? "–" : peso(a, b) || "")])));
  caixa.append(tabela);
  return caixa;
}

function blocoDeEquipes(quais, detalhe, ...antes) {
  const nomesDasEquipes = bloco("", ...quais.map(i => dobra(`equipe-${quais.join("-")}-${i}`, nomeDaEquipe(i), comunidades.equipes[i].artigos.map(c => artigoDaChave.get(c)).filter(Boolean).map(botaoDoArtigo))));
  return bloco("bloco-de-equipes", ...(detalhe ? [html("p", detalhe)] : []), ...antes, nomesDasEquipes);
}
