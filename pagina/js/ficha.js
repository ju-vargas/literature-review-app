const MAIS_PROXIMOS = 8;

// nestas vistas o indice repetiria a propria lista: a ficha so abre com um artigo escolhido
const COM_INDICE = ["cit", "ref", "tem", "ego"];

function arrumaFicha() {
  const fechada = estado.modo !== "lei" && estado.selecionado == null && !COM_INDICE.includes(estado.modo);
  if (document.body.classList.contains("sem-ficha") === fechada) return;
  document.body.classList.toggle("sem-ficha", fechada);
  aplicaSalvas();
}

function mostraFicha() {
  arrumaFicha();
  const ficha = $("#ficha");
  if (estado.modo === "lei") return mostraPainelDoLeitor(ficha);
  ficha.replaceChildren();
  ficha.scrollTop = 0;
  if (estado.selecionado != null) mostraArtigo(ficha, nos[estado.selecionado]);
  else if (estado.modo === "tem") mostraCaminho(ficha);
  else mostraIndice(ficha);
}

function mostraIndice(ficha) {
  ficha.append(html("h2", `${nos.length} articles`), html("p", "Click an article to open its details.", "s"));
  GRUPOS[estado.cores].forEach(g => {
    const artigos = nos.filter(n => g.artigos.has(n.id)).sort((a, b) => b.ano - a.ano);
    listaArtigos(ficha, g.nome, artigos.map(n => ({ id: n.id })), descreveGrupo(g));
  });
}

function descreveGrupo({ artigos, autores = [], referencias = [], explica }) {
  const frases = explica ? [explica] : [];
  if (autores.length) frases.push(`Frequent authors: ${autores.map(a => `${a.nome} (${a.artigos} of ${artigos.size})`).join(", ")}.`);
  if (referencias.length) frases.push(`Typical references: ${referencias.map(r => `${r.titulo} (${r.artigos})`).join("; ")}.`);
  return frases.map(f => html("p", f, "s"));
}

function mostraArtigo(ficha, n) {
  const voltar = html("button", COM_INDICE.includes(estado.modo) ? "Back" : "Close details", "discreto fecha"), marcadores = html("p", null, "marcadores");
  marcadores.append(controleDeMarca(n, "fora"), controleDeMarca(n, "lido"), controleDeMarca(n, "essencial"), controleDeMarca(n, "fichado"));
  voltar.onclick = () => seleciona(n.id);
  ficha.append(voltar, html("h2", n.titulo), html("p", n.autores.join(", "), "dado"),
    html("p", `${n.veiculo || "Venue not given"}, ${n.ano ?? "no year"}`, "dado"),
    html("p", `Topic: ${grupoDe(n, "temas").nome}. Cited ${plural(n.citado, "time", "times")} in total.`, "s"),
    html("p", `Shared sources group: ${grupoDe(n, "linhas").nome}.`, "s"), links(n), marcadores, caixaDasEtiquetas(n), ...(foraDeUso(n) ? [motivoDeSair(n)] : []),
    ...(n.outros_dois ? [html("p", `Also covers the preprint ${n.outros_dois.join(", ")}.`, "s")] : []),
    ...avisoDeRedundancia(n), html("h3", "Abstract"), html("p", n.resumo || "The open databases do not have this article's abstract.", n.resumo ? "" : "s"));
  ficha.append(...metricasDoArtigo(n));
  mostraPerguntas(ficha, n);
  listaArtigos(ficha, "Cites, in this project", citacoes.filter(e => e.de === n.id).map(e => ({ id: e.para, depois: fraseDaCitacao(e.de, e.para) })));
  listaArtigos(ficha, "Cited by, in this project", citacoes.filter(e => e.para === n.id).map(e => ({ id: e.de, depois: fraseDaCitacao(e.de, e.para) })));
  const proximos = comuns.filter(e => e.de === n.id || e.para === n.id).sort((a, b) => b.peso - a.peso).slice(0, MAIS_PROXIMOS);
  listaArtigos(ficha, "Most shared references", proximos.map(e => (
    { id: e.de === n.id ? e.para : e.de, extra: ` (${e.peso})`, dica: e.titulos.join("\n") })));
}

function links(n) {
  const p = html("p");
  const link = (texto, url) => {
    const a = html("a", texto);
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    p.append(a, " ");
  };
  if (n.doi) link("Article page", "https://doi.org/" + encodeURI(n.doi));
  if (n.pdf) p.append(botao("Read the PDF", "", () => abreLeitor(chave(n))), " ");
  p.append(seloDoTexto(n));
  return p;
}

/** O que ja foi lido por inteiro nao gasta de novo; para refazer, apaga-se o arquivo salvo. */
function mostraBotaoDoTexto(ficha, n) {
  if (!n.doi || PERGUNTAS.every(p => classificacao(n)?.respostas[p.id]?.tipo === "completo")) return;
  const b = botao(ACOES.texto.nome, "usa-claude", () => confirma("texto", n));
  b.append(" ", html("span", "Claude", "selo"));
  b.disabled = !podeAgir();
  if (!temServidor) b.title = "To use this, run python3 -m mapa abrir.";
  ficha.append(b);
}

function mostraPerguntas(ficha, n) {
  const c = classificacao(n);
  if (!PERGUNTAS.length) return;
  ficha.append(html("h3", "Matrix questions"));
  if (!c) {
    ficha.append(html("p", n.resumo ? "No answers yet. Use \"Fill in the matrix\", in Matrix." : "No answers: the databases do not have the abstract.", "s"));
    mostraBotaoDoTexto(ficha, n);
    return;
  }
  ficha.append(html("p", `Answered by AI (${c.modelo}) reading ${c.tipo === "completo" ? "the full text" : "only the abstract"}. Check the excerpt before citing.`, "s"));
  PERGUNTAS.forEach(({ id, nome }) => {
    const r = c.respostas[id], linha = html("p", null, "pergunta-da-ficha");
    linha.append(html("b", nome), pilula(r ? VEREDITO[r.resposta] : "No answer", r?.resposta === "sim" ? "bom" : "neutro"));
    if (!r) {
      ficha.append(linha);
      return;
    }
    if (r.tipo !== c.tipo) linha.append(html("span", " (read only in the abstract)", "s"));
    ficha.append(linha, html("p", r.justificativa, "s"));
    if (r.trecho) ficha.append(html("blockquote", r.trecho));
    if (naoPassou(n, id))
      ficha.append(html("p", "Warning: this answer's excerpt failed the check against the text.", "erro"));
  });
  mostraBotaoDoTexto(ficha, n);
}

function listaArtigos(ficha, titulo, itens, descricao = []) {
  ficha.append(html("h3", `${titulo} (${itens.length})`), ...descricao);
  if (!itens.length) {
    ficha.append(html("p", "None.", "s"));
    return;
  }
  const ul = html("ul");
  itens.forEach(({ id, extra = "", dica, antes, depois = [] }) => {
    const li = html("li"), b = html("button", null, foraDeUso(nos[id]) ? "item fora" : "item");
    b.append(html("b", (antes ? antes + ". " : "") + nos[id].curto + extra), nos[id].titulo);
    b.style.setProperty("--cor", grupoDe(nos[id]).cor);
    if (dica) b.title = dica;
    b.onclick = () => { estado.selecionado = null; seleciona(id); };
    li.append(b, ...depois);
    ul.append(li);
  });
  ficha.append(ul);
}
