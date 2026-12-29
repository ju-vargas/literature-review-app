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
  if (duvidas.length) partes.push(html("h4", `Are they the same work? (${duvidas.length})`), html("p", "One is a preprint and the other was published, with shared authors and a similar title.", "s"));
  duvidas.forEach(({ preprint, publicado }) => {
    const linha = html("div", null, "achado"), par = html("div", null, "par"), acoes = html("div", null, "acoes");
    par.append(linkDaVersao(publicado), linkDaVersao(preprint));
    acoes.append(...[["Same work", "mesma", ""], ["Different works", "diferentes", ""]].map(([nome, decisao, classe]) =>
      botao(nome, classe + " decide-versao", () => decideVersao(preprint.doi, publicado.doi, decisao))));
    linha.append(par, acoes);
    partes.push(linha);
  });
  if (esperam) {
    const p = html("p", `${plural(esperam, "version decision is", "version decisions are")} waiting to be applied to the bibliography. `);
    p.append(botaoDaAcao("coletar"));
    partes.push(p);
  }
  if (unidas.length) partes.push(dobra("versoes-unidas", `Merged versions (${unidas.length})`, unidas.map(({ preprint, publicado, titulo }) => {
    const linha = html("div", null, "achado"), texto = html("div", titulo);
    texto.append(html("div", `${publicado}, with the preprint ${preprint}`, "s"));
    linha.append(texto, botao("Different works", "decide-versao", () => decideVersao(preprint, publicado, "diferentes")));
    return linha;
  })));
  return partes;
}
