// metricas.js, em projeto/, so existe depois do primeiro Update metrics
const metricas = typeof METRICAS === "undefined" ? { artigos: {}, veiculos: {} } : METRICAS;
const PRIMEIRO_ANO_CONTADO = 2012; // a OpenAlex nao separa por ano as citacoes anteriores
const ANO_ATUAL = new Date().getFullYear();
const POUCOS_ARTIGOS = 100; // abaixo disso o Google Scholar nem publica o h5
const EXPLICA_AS_NOTAS = "h5: the number of articles from the last 5 full years with at least that many citations each. 2-year impact: average citations, in one year, of the articles from the two years before it. Both are calculated by OpenAlex, so they differ from Google Scholar and from the official Journal Impact Factor. Compare journals with journals and conferences with conferences.";

/** undefined: ainda nao foi medido. null: a OpenAlex nao tem o artigo. */
function medida(a) {
  const medidas = [a.doi, ...(a.outros_dois || [])].filter(doi => doi in metricas.artigos).map(doi => metricas.artigos[doi]);
  return medidas.length ? medidas.find(Boolean) || null : undefined;
}
const veiculoDe = a => metricas.veiculos[medida(a)?.veiculo];
const comTotalMedido = a => ({ ...a, citado: medida(a)?.total ?? a.citado });
const ligacoes = a => (medida(a)?.cita.length || 0) + (medida(a)?.citado_por.length || 0);

/** Um item por ano, da publicacao ate hoje, com zero nos anos sem citacao. "antes" sao as que vieram sem o ano. */
function citacoesPorAno(a) {
  const { total, anos } = medida(a), contados = Object.keys(anos).map(Number);
  const desde = Math.max(PRIMEIRO_ANO_CONTADO, Math.min(a.ano ?? ANO_ATUAL, ANO_ATUAL, ...contados));
  const serie = Array.from({ length: ANO_ATUAL - desde + 1 }, (_, i) => ({ ano: desde + i, quantas: anos[desde + i] || 0 }));
  return { serie, antes: Math.max(0, total - serie.reduce((soma, { quantas }) => soma + quantas, 0)) };
}

const nomeDoAno = ano => ano === ANO_ATUAL ? `${ano}, so far` : String(ano);

/** Uma linha por ano, com o numero escrito. */
function tabelaDeAnos(a) {
  const { serie, antes } = citacoesPorAno(a), maior = Math.max(1, ...serie.map(s => s.quantas)), lista = html("ul", null, "anos-de-citacao");
  lista.append(...[...serie].reverse().map(({ ano, quantas }) => {
    const li = html("li", null, ano === ANO_ATUAL ? "parcial" : ""), trilho = html("span", null, "trilho-do-ano"), barra = html("span");
    barra.style.width = 100 * quantas / maior + "%";
    trilho.append(barra);
    li.append(html("span", nomeDoAno(ano)), trilho, html("b", quantas));
    return li;
  }));
  return [lista, ...(antes ? [html("p", (a.ano ?? ANO_ATUAL) < PRIMEIRO_ANO_CONTADO ? `Plus ${antes} before ${PRIMEIRO_ANO_CONTADO}, which OpenAlex does not split by year.` : `Plus ${antes} without a year.`, "s")] : [])];
}

/** As mesmas barras, pequenas e sem numeros; o mouse ou o teclado mostram a tabela. */
function miniGrafico(a) {
  const { serie } = citacoesPorAno(a), maior = Math.max(1, ...serie.map(s => s.quantas)), grafico = html("span", null, "mini-grafico");
  grafico.append(...serie.map(({ ano, quantas }) => {
    const barra = html("span", null, ano === ANO_ATUAL ? "parcial" : "");
    barra.style.height = 100 * quantas / maior + "%";
    return barra;
  }));
  grafico.tabIndex = 0;
  grafico.setAttribute("role", "img");
  grafico.setAttribute("aria-label", "Citations per year: " + serie.map(({ ano, quantas }) => `${nomeDoAno(ano)}: ${quantas}`).join("; "));
  mostraTrechoEm(grafico, () => { const corpo = bloco("corpo", ...tabelaDeAnos(a)); return [bloco("cabeca", html("b", "Citations per year")), corpo]; });
  return grafico;
}

const ressalvaDasNotas = v => v.artigos_no_periodo < POUCOS_ARTIGOS ? ` (only ${plural(v.artigos_no_periodo, "article", "articles")} in 5 years)` : "";

function notasDoVeiculo(v) {
  const notas = [v.h5 != null && `h5 ${v.h5}`, v.media != null && `2-year impact ${v.media.toFixed(1)}`].filter(Boolean).join(", ");
  return notas && notas + ressalvaDasNotas(v);
}

const artigosDosDois = dois => dois.map(doi => artigoDaChave.get(doi)).filter(Boolean);

/** Duas colunas do cartao: citacoes e notas do veiculo. O numero que ordena a lista fica em negrito. */
function numerosDoArtigo(a, ordem) {
  const m = medida(a), v = veiculoDe(a), { citado } = comTotalMedido(a), citacoesDoArtigo = bloco("numero"), notas = bloco("numero");
  const parte = (texto, qual) => html(qual === ordem ? "b" : "span", texto);
  if (citado != null) {
    const contagem = bloco("contagem", parte(plural(citado, "citation", "citations"), "total"));
    if (m?.total && citacoesPorAno(a).serie.length > 1) contagem.append(miniGrafico(a));
    citacoesDoArtigo.append(contagem);
  }
  if (m?.total) citacoesDoArtigo.append(bloco("", parte(`${recentes(a)} in ${ANO_ATUAL - 1}`, "recentes")));
  if (m === null) citacoesDoArtigo.append(html("div", "Not on OpenAlex"));
  if (v?.h5 != null) notas.append(bloco("", parte(`h5 ${v.h5}`, "h5")));
  if (v?.media != null) notas.append(bloco("", parte(`impact ${v.media.toFixed(1)}`, "media")));
  if (notas.childElementCount) {
    notas.title = `${v.nome}. ${EXPLICA_AS_NOTAS}`;
    if (v.artigos_no_periodo < POUCOS_ARTIGOS) notas.append(html("div", `only ${plural(v.artigos_no_periodo, "article", "articles")}`));
  }
  return [citacoesDoArtigo, notas];
}

/** Os artigos do projeto que este cita e os que o citam: a contagem e, por extenso, quais sao. */
function ligacoesComOProjeto(a) {
  const m = medida(a), lados = m ? [["cites", m.cita], ["cited by", m.citado_por]].filter(([, dois]) => dois.length) : [];
  return { contagem: lados.length ? `${lados.map(([verbo, dois]) => `${verbo} ${dois.length}`).join(", ")} in your project` : "",
    quais: lados.map(([verbo, dois]) => `${verbo[0].toUpperCase()}${verbo.slice(1)}: ${nomes(artigosDosDois(dois))}`) };
}

/** Em cada ordem: o nome, o valor de cada artigo e se depende do Update metrics. */
const ORDENS_DA_TRIAGEM = {
  termos: ["Found by more terms", a => a.termos.length],
  novos: ["Newest first", a => a.ano],
  total: ["Total citations", a => comTotalMedido(a).citado],
  recentes: [`Citations in ${ANO_ATUAL - 1}`, a => recentes(a), true],
  ligacao: ["Linked to your articles", ligacoes, true],
  h5: ["Venue h5", a => veiculoDe(a)?.h5, true],
  media: ["Venue 2-year impact", a => veiculoDe(a)?.media, true],
};
const ORDENS_DAS_DECISOES = Object.fromEntries(Object.entries(ORDENS_DA_TRIAGEM).filter(([ordem]) => ordem !== "termos"));
const FILTROS_DA_TRIAGEM = {
  todos: ["All", () => true],
  ligados: ["Linked to your articles", a => ligacoes(a) > 0],
  revistas: ["In journals", a => veiculoDe(a)?.tipo === "journal"],
  conferencias: ["In conferences", a => veiculoDe(a)?.tipo === "conference"],
};
/** Sem nenhuma medida, um filtro guardado esconderia tudo. */
const filtroPossivel = () => semMedidas(artigosPendentes()) ? "todos" : estado.filtroDaTriagem;
const filtraTriagem = artigos => artigos.filter(FILTROS_DA_TRIAGEM[filtroPossivel()][1]);

const semMedidas = artigos => artigos.every(a => medida(a) === undefined);
/** Sem nenhuma medida, uma ordem que depende delas da lugar a primeira. */
const ordemPossivel = (ordens, escolhida, artigos) => ordens[escolhida][2] && semMedidas(artigos) ? Object.keys(ordens)[0] : escolhida;

/** Do maior para o menor. Quem nao tem o dado vai para o fim; o empate mantem a ordem recebida. */
function ordenaPor(valor, artigos) {
  const nota = a => valor(a) ?? -1;
  return [...artigos].sort((a, b) => nota(b) - nota(a));
}

/** No empate, os achados por mais termos. */
const ordenaTriagem = artigos => ordenaPor(ORDENS_DA_TRIAGEM[ordemPossivel(ORDENS_DA_TRIAGEM, estado.ordemDaTriagem, artigosPendentes())][1], ordenaPor(a => a.termos.length, artigos));

/** "artigos" sao todos os das Decisions, para as abas seguirem a mesma ordem. */
const ordenaDecisoes = (quais, artigos) => ordenaPor(ORDENS_DAS_DECISOES[ordemPossivel(ORDENS_DAS_DECISOES, estado.ordemDasDecisoes, artigos)][1], quais);

/** Duas partes na lista: o que ja veio com a busca e o que so vem com o Update metrics. */
function escolhaDaOrdemDe(id, campo, ordens, artigos, atualiza) {
  const rotulo = escolhaDe(id, "Sort by", campo, ordens, atualiza), lista = rotulo.querySelector("select"), opcoes = [...lista.options];
  const grupo = (nome, quais) => { const g = html("optgroup"); g.label = nome; g.append(...quais); return g; };
  const dasMetricas = grupo("From Update metrics", opcoes.filter(o => ordens[o.value][2]));
  dasMetricas.disabled = semMedidas(artigos);
  lista.replaceChildren(grupo("From the search", opcoes.filter(o => !ordens[o.value][2])), dasMetricas);
  lista.value = ordemPossivel(ordens, estado[campo], artigos);
  return rotulo;
}

function semONumero(ordens, ordem, artigos) {
  const quantos = artigos.filter(a => ordens[ordem][1](a) == null || (ordens[ordem][2] && !medida(a))).length;
  return quantos ? `${plural(quantos, "article", "articles")} without this number ${quantos === 1 ? "is" : "are"} at the end.` : "";
}

const dataPorExtenso = dia => new Date(dia + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const significadoDosNumeros = id => dobra("notas-dos-veiculos-" + id, "What the numbers mean", [html("p", EXPLICA_AS_NOTAS, "s")]);

/** As metricas sao outro passo, separado da ordem: em destaque enquanto falta alguma e, depois, so uma linha com a data. "onde" e a secao para onde a pessoa volta. */
function blocoDasMetricas(artigos, onde) {
  const faltam = artigos.filter(a => medida(a) === undefined).length, atualizar = botaoDaAcao("metricas");
  atualizar.onclick = () => { sessionStorage.setItem("origemDasMetricas", onde); roda("metricas"); };
  if (rodando() && situacao.tarefa.acao === "metricas") return bloco("estado-das-metricas", html("span", "Updating the metrics. The page reloads when it ends.", "s"));
  if (faltam) {
    atualizar.classList.add("principal");
    return cartaoDoQueFalta(atualizar, faltam === artigos.length ? "Metrics not downloaded yet" : `${plural(faltam, "article", "articles")} without metrics`,
      `Downloads from OpenAlex the citations of each year, the links with your articles and the venue scores (h5 and 2-year impact). ${faltam === artigos.length ? "You can then sort and filter by them." : "Until then, they stay at the end when you sort by these numbers."} Updates every article in the project. Does not use Claude.`);
  }
  const dias = artigos.map(a => medida(a)?.quando).filter(Boolean).sort();
  return bloco("estado-das-metricas", html("span", dias.length ? `Citations and venue scores from OpenAlex, updated on ${dataPorExtenso(dias[0])}.` : "OpenAlex does not have these articles.", "s"), atualizar);
}

/** Uma lista que muda a ordem ou o que aparece e devolve o foco depois de redesenhar. */
function escolhaDe(id, nome, campo, opcoes, atualiza) {
  const rotulo = html("label", nome + " "), lista = html("select");
  lista.id = id;
  lista.append(...Object.entries(opcoes).map(([valor, [texto]]) => new Option(texto, valor)));
  lista.value = estado[campo];
  lista.onchange = () => { estado[campo] = lista.value; atualiza(); $("#" + id).focus(); };
  rotulo.append(lista);
  return rotulo;
}

function controlesDaTriagem(artigos, visiveis, agrupar) {
  const ordem = ordemPossivel(ORDENS_DA_TRIAGEM, estado.ordemDaTriagem, artigos), filtro = escolhaDe("filtro-da-triagem", "Show", "filtroDaTriagem", FILTROS_DA_TRIAGEM, atualizaBusca), lista = filtro.querySelector("select");
  [...lista.options].forEach(o => { o.disabled = o.value !== "todos" && semMedidas(artigos); });
  lista.value = filtroPossivel();
  const quantos = visiveis.length < artigos.length ? `${visiveis.length} of ${artigos.length} articles` : plural(artigos.length, "article", "articles");
  const comoEsta = [gruposDaBusca.temas.length && "The order applies inside each group.", semONumero(ORDENS_DA_TRIAGEM, ordem, visiveis)].filter(Boolean).join(" ");
  return [bloco("acoes controles-da-triagem", html("b", quantos), escolhaDaOrdemDe("ordem-da-triagem", "ordemDaTriagem", ORDENS_DA_TRIAGEM, artigos, atualizaBusca), filtro, ...agrupar),
    ...(comoEsta ? [html("p", comoEsta, "s")] : []), ...(semMedidas(artigos) ? [] : [significadoDosNumeros("triagem")])];
}

const recentes = a => medida(a) ? medida(a).anos[ANO_ATUAL - 1] || 0 : null;
const ORDENS_DA_LISTA = {
  novos: ["Newest first"],
  total: ["Total citations", n => n.citado],
  recentes: [`Citations in ${ANO_ATUAL - 1}`, recentes],
  projeto: ["Cited in your project", n => citadoPor[n.id]],
  h5: ["Venue h5", n => veiculoDe(n)?.h5],
  media: ["Venue 2-year impact", n => veiculoDe(n)?.media],
};

/** Recebe os mais novos primeiro, que e a ordem no empate. Quem nao tem o dado vai para o fim. */
function ordenaLista(artigos) {
  const valor = ORDENS_DA_LISTA[estado.ordemDaLista][1];
  return valor ? ordenaPor(valor, artigos) : artigos;
}

function celulaDeCitacoes(n) {
  const td = html("td", null, "celula-de-citacoes"), m = medida(n), daqui = citadoPor[n.id];
  td.append(html("b", n.citado));
  if (m) {
    const { serie } = citacoesPorAno(n);
    if (m.total && serie.length > 1) td.append(miniGrafico(n));
    td.append(html("div", `${recentes(n)} in ${ANO_ATUAL - 1}`, "dado")); // o ano atual, incompleto, fica no grafico
  }
  if (daqui) td.append(html("div", `${daqui} in your project`, "dado ligado-ao-projeto"));
  return td;
}

function celulaDoVeiculo(n) {
  const td = html("td", null, "celula-do-veiculo"), v = veiculoDe(n), linhas = v ? [v.h5 != null && `h5 ${v.h5}`, v.media != null && `impact ${v.media.toFixed(1)}`].filter(Boolean) : [];
  td.append(...(linhas.length ? linhas.map(l => html("div", l)) : [html("span", "–", "s")]));
  if (linhas.length) td.title = `${v.nome}. ${EXPLICA_AS_NOTAS}`;
  return td;
}

/** Na ficha: as citacoes de cada ano e as notas do veiculo. */
function metricasDoArtigo(n) {
  const m = medida(n);
  if (m === undefined) return [html("h3", "Citations per year"), html("p", "Not checked yet. Use Update metrics, in Search articles, Articles to screen.", "s"), botaoDaAcao("metricas")];
  if (!m) return [html("h3", "Citations per year"), html("p", "OpenAlex does not have this article.", "s")];
  const v = veiculoDe(n), notas = v && notasDoVeiculo(v);
  return [html("h3", `Citations per year on OpenAlex (${m.total})`), ...tabelaDeAnos(n),
    ...(n.citado > m.total ? [html("p", `Another database counts ${n.citado} in total, without saying the years.`, "s")] : []),
    ...(m.fwci != null ? [html("p", `Impact in its field: ${m.fwci.toFixed(1)}. The world average for articles of the same field, year and type is 1.`, "s")] : []),
    html("p", `From OpenAlex, on ${m.quando}.`, "s"),
    ...(notas ? [html("h3", v.tipo === "conference" ? "Conference scores" : "Venue scores"), html("p", `${v.nome}: ${notas}.`), dobra("notas-na-ficha", "What the numbers mean", [html("p", EXPLICA_AS_NOTAS, "s")])] : [])];
}
