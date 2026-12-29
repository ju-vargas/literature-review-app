const comparacoes = typeof COMPARACOES === "undefined" ? [] : COMPARACOES;
const PESOS = { essencialCita: 3, citaEssencial: 1, ponte: 2, lidoCita: 1 };
const RELACOES = { extensao: "É uma extensão do que você já leu", parcial: "Tem uma parte em comum com o que você já leu", independente: "Só o assunto é parecido" };
const porLer = n => !foraDeUso(n) && !jaLido(n) && !jaFichado(n);
const nomes = artigos => artigos.map(n => n.curto).join(", ");

/** O que o artigo acrescenta a leitura, com o motivo de cada ponto. */
function ganhoDeLer(n) {
  const citam = citacoes.filter(c => c.para === n.id).map(c => nos[c.de]), cita = citacoes.filter(c => c.de === n.id).map(c => nos[c.para]);
  const deEssenciais = citam.filter(essencial), aEssenciais = cita.filter(essencial), deLidos = citam.filter(a => (jaLido(a) || jaFichado(a)) && !essencial(a));
  const assuntos = new Set([...citam, ...cita].filter(a => !foraDeUso(a)).map(a => grupoDe(a, "temas")));
  assuntos.delete(grupoDe(n, "temas"));
  const motivos = [];
  if (deEssenciais.length) motivos.push(`Citado por ${plural(deEssenciais.length, "essencial", "essenciais")}: ${nomes(deEssenciais)}.`);
  if (aEssenciais.length) motivos.push(`Cita ${plural(aEssenciais.length, "essencial", "essenciais")}: ${nomes(aEssenciais)}.`);
  if (deLidos.length) motivos.push(`Citado por ${plural(deLidos.length, "artigo que você já leu", "artigos que você já leu")}.`);
  if (assuntos.size) motivos.push(`Liga "${grupoDe(n, "temas").nome}" a ${[...assuntos].map(g => `"${g.nome}"`).join(" e ")}.`);
  const pontos = PESOS.essencialCita * deEssenciais.length + PESOS.citaEssencial * aEssenciais.length + PESOS.ponte * assuntos.size + PESOS.lidoCita * deLidos.length;
  const ligacao = deEssenciais.length || aEssenciais.length ? ["Ligado aos seus essenciais", "bom"] : deLidos.length ? ["Citado pelo que você já leu", "medio"]
    : assuntos.size ? ["Liga assuntos", "medio"] : ["Sem ligação com o que você já leu", "neutro"];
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
  preencheFaixa(faixa, plural(fila.length, "artigo por ler", "artigos por ler"), "Primeiro os citados pelos seus essenciais ou que ligam dois assuntos. É um cálculo com as citações desta pesquisa, sem IA, e não mede qualidade.");
  painel.replaceChildren(faixa,
    ...(nos.some(essencial) ? [] : [html("p", "Marque alguns artigos como essenciais, na ficha ou em Artigos, para a fila partir deles.")]),
    fila.length ? lista : html("p", "Nenhum artigo por ler com estes filtros."));
  if (faltam.length) {
    const ul = html("ul", null, "faltam");
    ul.append(...faltam.map(({ titulo, ids }) => { const li = html("li", titulo); li.append(html("div", `Citado por ${nomes(ids.map(i => nos[i]))}.`, "s")); return li; }));
    painel.append(html("h3", "Fora da sua pesquisa, citados por mais de um essencial"), ul);
  }
  painel.scrollTop = rolagem;
}

function itemDaFila({ n, motivos, ligacao }, i) {
  const li = html("li", null, n.id === estado.selecionado ? "sel" : ""), porQue = html("p", null, "por-que"), b = html("button", n.titulo, "titulo-do-artigo"), marcas = html("div", null, "marcadores");
  b.onclick = () => { estado.selecionado = null; seleciona(n.id); };
  marcas.append(controleDeMarca(n, "lido"), controleDeMarca(n, "essencial"), seloDoTexto(n));
  porQue.append(html("b", "Por que ler: "), motivos.join(" ") || "nenhuma citação liga este artigo aos seus essenciais ou a outro assunto.");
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
      ...[["O que muda no método", c.metodo], ["O que muda nos resultados", c.resultados], ["Leia só", c.relacao === "independente" ? "" : c.ler.join("; ")]].filter(([, texto]) => texto).map(([nome, texto]) => html("div", `${nome}: ${texto}`)),
      ...(c.trecho ? [html("blockquote", c.trecho)] : []), html("div", "Comparado por IA. Confira antes de pular a leitura.", "s"));
    return caixa;
  }), ...pares.map(p => html("div", `Parece continuar ${artigoDaChave.get(p.lido)?.curto}, que você já leu. Use Comparar com o que já li para ver só a diferença.`, "aviso-de-leitura"))];
}
