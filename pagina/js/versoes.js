const linkDaVersao = ({ doi, titulo, ano, veiculo }) => {
  const item = html("div"), a = html("a", titulo);
  a.href = "https://doi.org/" + encodeURI(doi);
  a.target = "_blank";
  a.rel = "noreferrer";
  item.append(a, html("div", [veiculo, ano, doi].filter(Boolean).join(". "), "s"));
  return item;
};

const decideVersao = (preprint, publicado, decisao) => tenta(async () => { recebe(await pede("versao", { preprint, publicado, decisao })); });

/** Preprint e publicacao com titulos parecidos, mas nao iguais. */
function versoesParaConferir() {
  const { duvidas = [], unidas = [], esperam = 0 } = situacao.versoes || {}, partes = [];
  if (duvidas.length) partes.push(html("h4", `São o mesmo trabalho? (${duvidas.length})`), html("p", "Um é preprint e o outro foi publicado, com autores em comum e título parecido.", "s"));
  duvidas.forEach(({ preprint, publicado }) => {
    const linha = html("div", null, "achado"), par = html("div", null, "par"), acoes = html("div", null, "acoes");
    par.append(linkDaVersao(publicado), linkDaVersao(preprint));
    acoes.append(...[["É o mesmo", "mesma", ""], ["São diferentes", "diferentes", ""]].map(([nome, decisao, classe]) =>
      botao(nome, classe + " decide-versao", () => decideVersao(preprint.doi, publicado.doi, decisao))));
    linha.append(par, acoes);
    partes.push(linha);
  });
  if (esperam) {
    const p = html("p", `${plural(esperam, "decisão sobre versões espera", "decisões sobre versões esperam")} para entrar no mapa. `);
    p.append(botaoDaAcao("coletar"));
    partes.push(p);
  }
  if (unidas.length) partes.push(dobra("versoes-unidas", `Versões unidas (${unidas.length})`, unidas.map(({ preprint, publicado, titulo }) => {
    const linha = html("div", null, "achado"), texto = html("div", titulo);
    texto.append(html("div", `${publicado}, com o preprint ${preprint}`, "s"));
    linha.append(texto, botao("São diferentes", "decide-versao", () => decideVersao(preprint, publicado, "diferentes")));
    return linha;
  })));
  return partes;
}
