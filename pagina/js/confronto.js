// confrontos.js, ao lado do index, so existe depois da primeira comparacao de um grupo com a pesquisa
const confrontos = typeof CONFRONTOS === "undefined" ? {} : CONFRONTOS;
const candidatoDoDoi = new Map(candidatos.flatMap(a => [a.doi, ...(a.outros_dois || [])].map(doi => [doi, a])));
const PARTES_DO_CONFRONTO = [["proximos", "Perto do que você fez"], ["pressiona", "Pressiona uma escolha sua"], ["ideias", "Ideias para as suas limitações"], ["tendencias", "Tendência"]];
const TIPOS_DE_PRESSAO = { contradiz: ["Contradiz", "ruim"], outro_caminho: ["Segue outro caminho", "neutro"] };
const MINIMO_DA_TENDENCIA = 3;
const nomeDoConfronto = ({ id, nome }) => typeof id === "number" ? nome : id;

const paraComparar = itens => itens.filter(a => estado.paraComparar.has(a.doi));
const escolhe = (a, sim) => estado.paraComparar[sim ? "add" : "delete"](a.doi);

function botaoDeConfronto(grupo) {
  const b = botaoDaAcao("confrontar"), escolhidos = paraComparar(grupo.itens), temResumo = !!PROJETO.resumo.trim();
  b.onclick = () => confirma("confrontar", { texto: [grupo.id, ...escolhidos.map(a => a.doi)].join("\n"), artigos: escolhidos, ancora: "grupo-" + grupo.id });
  b.disabled ||= !temResumo || !escolhidos.length;
  if (!temResumo) b.title = "Escreva antes o resumo da pesquisa, na tela Projeto.";
  else if (!escolhidos.length) b.title = "Selecione pelo menos um artigo do grupo.";
  return b;
}

/** Fica no alto enquanto a lista rola, para selecionar e comparar sem voltar ao comeco do grupo. */
function barraDeSelecao(grupo) {
  const barra = html("div", null, "barra-de-selecao"), quantos = html("span", null, "s"), lugar = html("span");
  const { rotulo, caixa } = caixaDeMarcar("Selecionar todos", `Selecionar todos para comparar: ${grupo.nome}`, sim => {
    grupo.itens.forEach(a => escolhe(a, sim));
    barra.closest(".grupo").querySelectorAll(".escolhe input").forEach(c => { c.checked = sim; });
    barra.atualiza();
  });
  quantos.setAttribute("role", "status");
  barra.atualiza = () => {
    const n = paraComparar(grupo.itens).length;
    caixa.checked = n === grupo.itens.length;
    caixa.indeterminate = n > 0 && n < grupo.itens.length;
    quantos.textContent = n ? `${n} de ${plural(grupo.itens.length, "selecionado", "selecionados")}` : "Nenhum selecionado";
    lugar.replaceChildren(botaoDeConfronto(grupo));
  };
  barra.append(rotulo, quantos, lugar);
  barra.atualiza();
  return barra;
}

function caixaDeEscolha(a) {
  const { rotulo, caixa } = caixaDeMarcar("", "Selecionar para comparar: " + a.titulo, sim => { escolhe(a, sim); rotulo.closest(".grupo").querySelector(".barra-de-selecao").atualiza(); });
  caixa.checked = estado.paraComparar.has(a.doi);
  rotulo.classList.add("escolhe");
  return rotulo;
}

/** O que mudou desde a comparacao. Quem ja foi decidido saiu do grupo por escolha da pessoa e nao conta. */
function avisosDoConfronto(r, itens) {
  const lidos = new Set(r.lidos.map(doi => candidatoDoDoi.get(doi)?.doi || doi)), fora = new Set((r.fora || []).map(doi => candidatoDoDoi.get(doi)?.doi || doi)), agora = new Set(itens.map(a => a.doi)), esperam = new Set(situacao.pendentes);
  const entraram = itens.filter(a => !lidos.has(a.doi) && !fora.has(a.doi)).length, sairam = [...lidos].filter(doi => esperam.has(doi) && !agora.has(doi)).length;
  return [entraram && `${plural(entraram, "artigo entrou", "artigos entraram")} no grupo depois desta comparação.`,
    sairam && `${plural(sairam, "artigo lido está", "artigos lidos estão")} agora em outro grupo.`,
    r.pesquisa !== PROJETO.resumo.trim() && "O resumo da sua pesquisa mudou depois desta comparação."].filter(Boolean);
}

function listaDeAchados(dois) {
  const lista = html("ul", null, "achados-do-grupo");
  lista.append(...dois.map(doi => { const li = html("li"); li.append(botaoDoAchado(doi)); return li; }));
  return lista;
}

/** Leva ate o artigo na lista. O que ja foi decidido nao esta mais nela, e abre pelo DOI. */
function botaoDoAchado(doi) {
  const a = candidatoDoDoi.get(doi);
  if (!a || !situacao.pendentes.includes(a.doi)) return linkExterno(a?.titulo || doi, "https://doi.org/" + encodeURI(doi), "abre a página do artigo, já decidido");
  return botao(a.titulo, "titulo-do-artigo", () => {
    const linha = [...document.querySelectorAll("#candidatos .candidato")].find(l => l.dataset.doi === a.doi);
    linha.closest(".grupo").open = true;
    linha.scrollIntoView({ block: "center" });
    linha.querySelector("a").focus({ preventScroll: true });
  });
}

function itemDoConfronto({ texto, artigos, tipo, ponto }, total) {
  const item = html("div", null, "item-do-confronto");
  if (tipo) item.append(pilula(...TIPOS_DE_PRESSAO[tipo]));
  item.append(html("p", texto));
  if (ponto === undefined) item.append(html("div", `Em ${artigos.length} de ${total} artigos:`, "s"));
  else if (ponto) item.append(html("div", "No seu resumo:", "s"), html("blockquote", ponto));
  else item.append(html("div", "O Claude não indicou um trecho que exista no seu resumo. Confira esta relação.", "s"));
  item.append(listaDeAchados(artigos));
  return item;
}

function blocosDoConfronto(grupo) {
  const [ultima, ...antigas] = [confrontos[nomeDoConfronto(grupo)] || []].flat().map((r, i) => blocoDoConfronto(grupo, r, !i));
  if (!antigas.length) return ultima ? [ultima] : [];
  const caixa = dobra(`confrontos-antigos-${nomeDoConfronto(grupo)}`, `Comparações anteriores (${antigas.length})`, antigas);
  caixa.className = "confrontos-antigos";
  return [ultima, caixa];
}

function blocoDoConfronto(grupo, r, aberta) {
  const id = `confronto-${nomeDoConfronto(grupo)}-${r.quando}`, total = r.lidos.length + (r.fora || []).length;
  const parte = (qual, nome, conteudo) => { const d = dobra(`${id}-${qual}`, nome, conteudo); d.className = "parte-do-confronto"; return d; };
  const partes = PARTES_DO_CONFRONTO.map(([qual, nome]) => r[qual].length ? parte(qual, `${nome} (${r[qual].length})`, r[qual].map(i => itemDoConfronto(i, r.lidos.length))) : html("p", `${nome}: ${qual === "tendencias" && r.lidos.length < MINIMO_DA_TENDENCIA ? "só aparece ao comparar 3 artigos ou mais." : "nada encontrado nos resumos."}`, "s"));
  const olhar = html("ol", null, "leituras");
  olhar.append(...r.olhar.map(({ artigo, motivo }) => { const li = html("li"); li.append(botaoDoAchado(artigo), html("div", motivo, "s")); return li; }));
  const caixa = dobra(id, `Comparação com a sua pesquisa (${r.lidos.length < total ? `${r.lidos.length} de ${total}` : plural(total, "artigo", "artigos")})`, [
    html("div", `${r.quando}. Feita por IA (${r.modelo}) lendo só os títulos e resumos de ${plural(r.lidos.length, "artigo", "artigos")}. Confira nos artigos antes de decidir.`, "s"),
    ...avisosDoConfronto(r, grupo.itens).map(aviso => html("div", aviso, "aviso-de-leitura")),
    html("p", r.visao), html("h4", "Olhar primeiro"), r.olhar.length ? olhar : html("p", "Nenhum em especial.", "s"), ...partes,
    ...(r.limites ? [html("h4", "Limites"), html("p", r.limites, "s")] : []),
    ...(r.sem_resumo.length ? [parte("sem-resumo", `Lidos só pelo título, sem resumo nas bases (${r.sem_resumo.length})`, [listaDeAchados(r.sem_resumo)])] : [])], aberta);
  caixa.className = "confronto";
  return caixa;
}
