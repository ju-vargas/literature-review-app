const comparacoes = typeof COMPARACOES === "undefined" ? [] : COMPARACOES;
const PESOS = { essencialCita: 3, citaEssencial: 1, ponte: 2, lidoCita: 1 };
const RELACOES = { extensao: "Extends what you have read", parcial: "Partly overlaps with what you have read", independente: "Only the topic is similar" };
const porLer = n => !foraDeUso(n) && !jaLido(n) && !jaFichado(n);
const nomes = artigos => artigos.map(n => n.curto).join(", ");

/** O que o artigo acrescenta a leitura, com o motivo de cada ponto. */
function ganhoDeLer(n) {
  const citam = citacoes.filter(c => c.para === n.id).map(c => nos[c.de]), cita = citacoes.filter(c => c.de === n.id).map(c => nos[c.para]);
  const deEssenciais = citam.filter(essencial), aEssenciais = cita.filter(essencial), deLidos = citam.filter(a => (jaLido(a) || jaFichado(a)) && !essencial(a));
  const assuntos = new Set([...citam, ...cita].filter(a => !foraDeUso(a)).map(a => grupoDe(a, "temas")));
  assuntos.delete(grupoDe(n, "temas"));
  const motivos = [];
  if (deEssenciais.length) motivos.push(`Cited by ${plural(deEssenciais.length, "essential article", "essential articles")}: ${nomes(deEssenciais)}.`);
  if (aEssenciais.length) motivos.push(`Cites ${plural(aEssenciais.length, "essential article", "essential articles")}: ${nomes(aEssenciais)}.`);
  if (deLidos.length) motivos.push(`Cited by ${plural(deLidos.length, "article you have read", "articles you have read")}.`);
  if (assuntos.size) motivos.push(`Links "${grupoDe(n, "temas").nome}" to ${[...assuntos].map(g => `"${g.nome}"`).join(" and ")}.`);
  const pontos = PESOS.essencialCita * deEssenciais.length + PESOS.citaEssencial * aEssenciais.length + PESOS.ponte * assuntos.size + PESOS.lidoCita * deLidos.length;
  const ligacao = deEssenciais.length || aEssenciais.length ? ["Connected to your essential articles", "bom"] : deLidos.length ? ["Cited by what you have read", "medio"]
    : assuntos.size ? ["Links topics", "medio"] : ["Not connected to what you have read", "neutro"];
  return { n, pontos, motivos, ligacao };
}

/** Trabalhos fora da pesquisa que mais de um essencial cita. */
function faltamNaPesquisa() {
  const quem = new Map(), titulos = new Set(nos.map(n => n.titulo.toLowerCase()));
  comuns.filter(c => essencial(nos[c.de]) && essencial(nos[c.para])).forEach(c => c.titulos.forEach(t => {
    if (!titulos.has(t.toLowerCase())) quem.set(t, new Set([...(quem.get(t) || []), c.de, c.para]));
  }));
  return [...quem].map(([titulo, ids]) => ({ titulo, ids: [...ids] })).sort((a, b) => b.ids.length - a.ids.length || a.titulo.localeCompare(b.titulo)).slice(0, 15);
}

function montaFila() {
  const busca = textoBuscado(), fila = nos.filter(n => porLer(n) && !estaOculto(n) && casaComBusca(n, busca)).map(ganhoDeLer).sort((a, b) => b.pontos - a.pontos || b.n.citado - a.n.citado);
  const lista = html("ol", null, "fila"), faltam = faltamNaPesquisa(), painel = $("#fila"), rolagem = painel.scrollTop;
  lista.append(...fila.map(itemDaFila));
  const faixa = html("p", null, "faixa-de-situacao");
  preencheFaixa(faixa, plural(fila.length, "article to read", "articles to read"), "First come the ones cited by your essential articles or that link two topics. It is a calculation based on the citations in this project, without AI, and does not measure quality.");
  painel.replaceChildren(faixa,
    ...(nos.some(essencial) ? [] : [html("p", "Mark some articles as essential, in the details or in Articles, so the queue starts from them.")]),
    fila.length ? lista : html("p", "No unread article matches these filters."));
  if (faltam.length) {
    const ul = html("ul", null, "faltam");
    ul.append(...faltam.map(({ titulo, ids }) => { const li = html("li", titulo); li.append(html("div", `Cited by ${nomes(ids.map(i => nos[i]))}.`, "s")); return li; }));
    painel.append(html("h3", "Outside your project, cited by more than one essential article"), ul);
  }
  painel.scrollTop = rolagem;
}

function itemDaFila({ n, motivos, ligacao }, i) {
  const li = html("li", null, n.id === estado.selecionado ? "sel" : ""), porQue = html("p", null, "por-que"), b = html("button", n.titulo, "titulo-do-artigo"), marcas = html("div", null, "marcadores");
  b.onclick = () => { estado.selecionado = null; seleciona(n.id); };
  marcas.append(controleDeMarca(n, "lido"), controleDeMarca(n, "essencial"), seloDoTexto(n));
  porQue.append(html("b", "Why read it: "), motivos.join(" ") || "no citation links this article to your essential articles or to another topic.");
  li.append(html("span", i + 1, "ordem"), bloco("", b, ...dadosDoArtigo(n), nomeComSimbolo(grupoDe(n), "dado"), marcas), bloco("", pilula(...ligacao), porQue, ...avisoDeRedundancia(n)));
  return li;
}

/** So avisa quando a pessoa ja leu ou fichou o outro artigo. */
function avisoDeRedundancia(n) {
  const minha = chave(n);
  const feitas = comparacoes.filter(c => c.novo === minha), pares = (situacao.parecidos || []).filter(p => p.novo === minha && !feitas.some(c => c.lido === p.lido));
  return [...feitas.map(c => {
    const caixa = html("div", null, "aviso-de-leitura"), lido = artigoDaChave.get(c.lido);
    caixa.append(html("b", `${RELACOES[c.relacao]}${lido ? `: ${lido.curto}` : ""}.`),
      ...[["What changes in the method", c.metodo], ["What changes in the results", c.resultados], ["Read only", c.relacao === "independente" ? "" : c.ler.join("; ")]].filter(([, texto]) => texto).map(([nome, texto]) => html("div", `${nome}: ${texto}`)),
      ...(c.trecho ? [html("blockquote", c.trecho)] : []), html("div", "Compared by AI. Check before skipping the article.", "s"));
    return caixa;
  }), ...pares.map(p => html("div", `Seems to build on ${artigoDaChave.get(p.lido)?.curto}, which you have read. Use Compare with what I have read to see only the difference.`, "aviso-de-leitura"))];
}
