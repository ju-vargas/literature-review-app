// confrontos.js, ao lado do index, so existe depois da primeira comparacao de um grupo com a pesquisa
const confrontos = typeof CONFRONTOS === "undefined" ? {} : CONFRONTOS;
const candidatoDoDoi = new Map(candidatos.flatMap(a => [a.doi, ...(a.outros_dois || [])].map(doi => [doi, a])));
const PARTES_DO_CONFRONTO = [["proximos", "Close to your work"], ["pressiona", "Challenges one of your choices"], ["ideias", "Ideas for your limitations"], ["tendencias", "Trend"]];
const TIPOS_DE_PRESSAO = { contradiz: ["Contradicts", "ruim"], outro_caminho: ["Takes another path", "neutro"] };
const MINIMO_DA_TENDENCIA = 3;
const nomeDoConfronto = ({ id, nome }) => typeof id === "number" ? nome : id;

const paraComparar = itens => itens.filter(a => estado.paraComparar.has(a.doi));
const escolhe = (a, sim) => estado.paraComparar[sim ? "add" : "delete"](a.doi);

function botaoDeConfronto(grupo) {
  const b = botaoDaAcao("confrontar"), escolhidos = paraComparar(grupo.itens), temResumo = !!PROJETO.resumo.trim();
  b.onclick = () => confirma("confrontar", { texto: [grupo.id, ...escolhidos.map(a => a.doi)].join("\n"), artigos: escolhidos, ancora: "grupo-" + grupo.id });
  b.disabled ||= !temResumo || !escolhidos.length;
  if (!temResumo) b.title = "First write your research summary, on the Project screen.";
  else if (!escolhidos.length) b.title = "Select at least one article from the group.";
  return b;
}

/** Fica no alto enquanto a lista rola, para selecionar e comparar sem voltar ao comeco do grupo. */
function barraDeSelecao(grupo) {
  const barra = html("div", null, "barra-de-selecao"), quantos = html("span", null, "s"), lugar = html("span");
  const { rotulo, caixa } = caixaDeMarcar("Select all to compare", `Select all to compare: ${grupo.nome}`, sim => {
    grupo.itens.forEach(a => escolhe(a, sim));
    barra.closest(".grupo").querySelectorAll(".escolhe input").forEach(c => { c.checked = sim; });
    barra.atualiza();
  });
  quantos.setAttribute("role", "status");
  barra.atualiza = () => {
    const n = paraComparar(grupo.itens).length;
    caixa.checked = n === grupo.itens.length;
    caixa.indeterminate = n > 0 && n < grupo.itens.length;
    quantos.textContent = n ? `${n} of ${plural(grupo.itens.length, "selected", "selected")}` : "None selected";
    lugar.replaceChildren(botaoDeConfronto(grupo));
  };
  barra.append(rotulo, quantos, lugar);
  barra.atualiza();
  return barra;
}

function caixaDeEscolha(a) {
  const { rotulo, caixa } = caixaDeMarcar("", "Select to compare: " + a.titulo, sim => { escolhe(a, sim); rotulo.closest(".grupo").querySelector(".barra-de-selecao").atualiza(); });
  caixa.checked = estado.paraComparar.has(a.doi);
  rotulo.classList.add("escolhe");
  return rotulo;
}

/** O que mudou desde a comparacao. Quem ja foi decidido saiu do grupo por escolha da pessoa e nao conta. */
function avisosDoConfronto(r, itens) {
  const lidos = new Set(r.lidos.map(doi => candidatoDoDoi.get(doi)?.doi || doi)), fora = new Set((r.fora || []).map(doi => candidatoDoDoi.get(doi)?.doi || doi)), agora = new Set(itens.map(a => a.doi)), esperam = new Set(situacao.pendentes);
  const entraram = itens.filter(a => !lidos.has(a.doi) && !fora.has(a.doi)).length, sairam = [...lidos].filter(doi => esperam.has(doi) && !agora.has(doi)).length;
  return [entraram && `${plural(entraram, "article", "articles")} joined the group after this comparison.`,
    sairam && `${plural(sairam, "article read is", "articles read are")} now in another group.`,
    r.pesquisa !== PROJETO.resumo.trim() && "Your research summary changed after this comparison."].filter(Boolean);
}

function listaDeAchados(dois) {
  const lista = html("ul", null, "achados-do-grupo");
  lista.append(...dois.map(doi => { const li = html("li"); li.append(botaoDoAchado(doi)); return li; }));
  return lista;
}

/** Leva ate o artigo na lista. O que ja foi decidido nao esta mais nela, e abre pelo DOI. */
function botaoDoAchado(doi) {
  const a = candidatoDoDoi.get(doi);
  if (!a || !situacao.pendentes.includes(a.doi)) return linkExterno(a?.titulo || doi, "https://doi.org/" + encodeURI(doi), "opens the article page, already screened");
  return botao(a.titulo, "titulo-do-artigo", () => {
    const acha = () => [...document.querySelectorAll("#candidatos .cartao-do-artigo")].find(l => l.dataset.doi === a.doi);
    if (!acha()) { estado.filtroDaTriagem = "todos"; atualizaBusca(); }  // o filtro o escondia
    const linha = acha();
    linha.closest(".grupo").open = true;
    linha.scrollIntoView({ block: "center" });
    linha.querySelector("a").focus({ preventScroll: true });
  });
}

function itemDoConfronto({ texto, artigos, tipo, ponto }, total) {
  const item = html("div", null, "item-do-confronto");
  if (tipo) item.append(pilula(...TIPOS_DE_PRESSAO[tipo]));
  item.append(html("p", texto));
  if (ponto === undefined) item.append(html("div", `In ${artigos.length} of ${total} articles:`, "s"));
  else if (ponto) item.append(html("div", "In your summary:", "s"), html("blockquote", ponto));
  else item.append(html("div", "Claude did not point to a passage that exists in your summary. Check this relation.", "s"));
  item.append(listaDeAchados(artigos));
  return item;
}

function blocosDoConfronto(grupo) {
  const [ultima, ...antigas] = [confrontos[nomeDoConfronto(grupo)] || []].flat().map((r, i) => blocoDoConfronto(grupo, r, !i));
  if (!antigas.length) return ultima ? [ultima] : [];
  const caixa = dobra(`confrontos-antigos-${nomeDoConfronto(grupo)}`, `Earlier comparisons (${antigas.length})`, antigas);
  caixa.className = "confrontos-antigos";
  return [ultima, caixa];
}

function blocoDoConfronto(grupo, r, aberta) {
  const id = `confronto-${nomeDoConfronto(grupo)}-${r.quando}`, total = r.lidos.length + (r.fora || []).length;
  const parte = (qual, nome, conteudo) => { const d = dobra(`${id}-${qual}`, nome, conteudo); d.className = "parte-do-confronto"; return d; };
  const partes = PARTES_DO_CONFRONTO.map(([qual, nome]) => r[qual].length ? parte(qual, `${nome} (${r[qual].length})`, r[qual].map(i => itemDoConfronto(i, r.lidos.length))) : html("p", `${nome}: ${qual === "tendencias" && r.lidos.length < MINIMO_DA_TENDENCIA ? "only shown when comparing 3 or more articles." : "nothing found in the abstracts."}`, "s"));
  const olhar = html("ol", null, "leituras");
  olhar.append(...r.olhar.map(({ artigo, motivo }) => { const li = html("li"); li.append(botaoDoAchado(artigo), html("div", motivo, "s")); return li; }));
  const caixa = dobra(id, `Comparison with your research (${r.lidos.length < total ? `${r.lidos.length} of ${total}` : plural(total, "article", "articles")})`, [
    html("div", `${r.quando}. Made by AI (${r.modelo}) reading only the titles and abstracts of ${plural(r.lidos.length, "article", "articles")}. Check the articles before deciding.`, "s"),
    ...avisosDoConfronto(r, grupo.itens).map(aviso => html("div", aviso, "aviso-de-leitura")),
    html("p", r.visao), html("h4", "Look at these first"), r.olhar.length ? olhar : html("p", "None in particular.", "s"), ...partes,
    ...(r.limites ? [html("h4", "Limits"), html("p", r.limites, "s")] : []),
    ...(r.sem_resumo.length ? [parte("sem-resumo", `Read by title only, no abstract in the databases (${r.sem_resumo.length})`, [listaDeAchados(r.sem_resumo)])] : [])], aberta);
  caixa.className = "confronto";
  return caixa;
}
