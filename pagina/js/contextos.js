const contextos = typeof CONTEXTOS === "undefined" ? {} : CONTEXTOS;
const INTENCOES = { apoio: "support", extensao: "extension", critica: "criticism", contexto: "background" };
const contextoDe = (de, para) => contextos[`${chave(nos[de])} -> ${chave(nos[para])}`];

/** A frase em que um artigo cita o outro. A que o Claude escolheu vem primeiro. */
function fraseDaCitacao(de, para) {
  const c = contextoDe(de, para);
  if (!c) return [html("p", "Citation sentence not found.", "s")];
  const caixa = html("details", null, "citacao"), titulo = html("summary", "How it cites "), escolhida = c.frase ? c.frase - 1 : 0;
  if (c.intencao) titulo.append(html("span", INTENCOES[c.intencao], "selo intencao-" + c.intencao));
  caixa.append(titulo, ...(c.motivo ? [html("p", `${c.motivo} (read by AI)`, "s")] : []),
    ...[c.frases[escolhida], ...c.frases.filter((_, i) => i !== escolhida)].map(f => html("blockquote", f)), ...(c.fonte === "texto" ? [] : [html("p", `Source: ${c.fonte}.`, "s")]));
  return [caixa];
}
