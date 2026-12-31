// candidatos.js, ao lado do index, so existe depois da primeira busca
const candidatos = typeof CANDIDATOS === "undefined" ? [] : CANDIDATOS;
const gruposDaBusca = typeof GRUPOS_DA_BUSCA === "undefined" ? { temas: [], artigos: {} } : GRUPOS_DA_BUSCA;
const BASES = "OpenAlex, Crossref and arXiv";
const termosEm = condicao => situacao.termos.filter(t => t.estado === condicao);
const artigosPendentes = () => { const dois = new Set(situacao.pendentes); return candidatos.filter(a => dois.has(a.doi)); };

/** Os campos ficam fora do que e redesenhado, para nao perder o que esta sendo digitado. */
function montaBusca() {
  const parte = (id, titulo, ...conteudo) => {
    const corpo = html("div"), cabeca = html("span", null, "cabeca-do-passo"), situacaoDoPasso = html("span", null, "s");
    corpo.id = id;
    situacaoDoPasso.id = "situacao-" + id;
    cabeca.append(html("span", null, "sinal"), html("h3", titulo), situacaoDoPasso);
    const passo = dobra("passo-" + id, "", [...conteudo, corpo], true);
    passo.className = "passo";
    passo.firstChild.append(cabeca);
    return passo;
  };
  const erro = html("p", "", "erro");
  erro.id = "erro-da-busca";
  erro.setAttribute("role", "alert");
  $("#busca").replaceChildren(erro,
    parte("alertas", "Alerts"),
    parte("termos", "Search terms", ladoALado(formularioDeTermos(), formularioDeSugestao())),
    parte("nas-bases", "Database search", formularioDoPeriodo()),
    parte("candidatos", "Articles to screen"),
    parte("decididos", "Decisions"),
    parte("pdfs", "Download the PDFs"));
  atualizaBusca();
}

function formularioDeTermos() {
  const form = html("form", null, "nova-coluna"), campo = html("textarea"), enviar = html("button", "Add terms", "principal");
  campo.rows = 3;
  campo.required = true;
  campo.value = estado.rascunho;
  campo.placeholder = '"matrix inversion" AND MIMO AND (FPGA OR ASIC)';
  campo.setAttribute("aria-label", "Search terms, one per line");
  campo.oninput = () => { estado.rascunho = campo.value; };
  form.append(html("h4", "Add terms"), html("p", "One term per line, preferably in English. You can paste several. Accepts AND, OR, quotes and parentheses.", "s"), campo, enviar);
  form.onsubmit = ev => {
    ev.preventDefault();
    tenta(async () => {
      await mudaTermos("cadastrar", [campo.value]);
      campo.value = estado.rascunho = "";
    });
  };
  return form;
}

/** Fica fora de #nas-bases, que e redesenhado enquanto a pessoa digita. */
function formularioDoPeriodo() {
  const form = html("form", null, "periodo");
  form.id = "periodo";
  form.append(...[["de", "From year"], ["ate", "To year"]].map(([ponta, nome]) => {
    const rotulo = html("label", nome), campo = html("input");
    Object.assign(campo, { type: "number", min: 1900, max: 2099, placeholder: "Any", value: estado.periodo[ponta] });
    campo.oninput = () => { estado.periodo[ponta] = campo.value; redesenhaBuscaNasBases(); };
    campo.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#nas-bases .principal:enabled")?.click(); } };
    rotulo.append(campo);
    return rotulo;
  }), campoDoCriterio("quantos", "Articles per term", { type: "number", min: 1, max: MAIS_POR_TERMO, placeholder: "All" }), escolhaDaOrdem(),
    campoDoCriterio("minimo", "Minimum citations", { type: "number", min: 0, max: 100000, placeholder: "None" }));
  return form;
}

const redesenhaBuscaNasBases = () => $("#nas-bases").replaceChildren(...buscaNasBases());

function campoDoCriterio(qual, nome, atributos) {
  const rotulo = html("label", nome), campo = html("input");
  Object.assign(campo, atributos, { value: estado.periodo[qual] });
  campo.oninput = () => { estado.periodo[qual] = campo.value; redesenhaBuscaNasBases(); };
  campo.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#nas-bases .principal:enabled")?.click(); } };
  rotulo.append(campo);
  return rotulo;
}

const MAIS_POR_TERMO = 100, POR_TERMO = 25, VEZES = 3; // iguais aos de mapa/bases.py
const ORDENS_DA_BUSCA = { proximos: ["Closest to the term", "closest to the term"], citados: ["Most cited", "most cited"], por_ano: ["Most cited per year", "most cited per year of publication"] };

function escolhaDaOrdem() {
  const rotulo = html("label", "Most relevant means"), lista = html("select");
  lista.append(...Object.entries(ORDENS_DA_BUSCA).map(([valor, [nome]]) => new Option(nome, valor)));
  lista.value = estado.periodo.ordem;
  lista.onchange = () => { estado.periodo.ordem = lista.value; redesenhaBuscaNasBases(); };
  rotulo.append(lista);
  return rotulo;
}

/** null: a busca de sempre, com tudo o que as bases devolvem. */
function criterioEscolhido() {
  const { quantos, ordem, minimo } = estado.periodo;
  return quantos || ordem !== "proximos" || Number(minimo) ? { quantos: Number(quantos) || POR_TERMO, ordem, minimo: Number(minimo) || 0 } : null;
}

const criterioPorExtenso = ({ quantos, ordem, minimo }) => `the ${quantos} ${ORDENS_DA_BUSCA[ordem][1]}${minimo ? `, with at least ${plural(minimo, "citation", "citations")}` : ""}`;

function explicaCriterio(criterio, periodo) {
  const anos = periodo ? `, ${periodoPorExtenso(periodo)}` : "";
  if (!criterio) return `Keeps up to ${POR_TERMO} articles per term from each database${anos || ", from all years"}. Fill in Articles per term to keep only the most relevant.`;
  return [`For each term, keeps ${criterioPorExtenso(criterio)}${anos}.`,
    criterio.ordem !== "proximos" && `They come from the ${Math.min(VEZES * criterio.quantos, MAIS_POR_TERMO)} articles closest to the term in each database, to avoid famous articles off topic.`,
    criterio.minimo && "arXiv does not report citations: its articles only stay if another database also found them.",
    (criterio.ordem === "citados" || criterio.minimo) && "Recent articles have had little time to be cited and may be left out."].filter(Boolean).join(" ");
}

/** Como o comando recebe: 2018-2022, 2018- ou -2022. Vazio: todos os anos. */
const periodoEscolhido = () => { const { de, ate } = estado.periodo; return de || ate ? `${de}-${ate}` : ""; };

function periodoPorExtenso(periodo) {
  const [de, ate] = periodo.split("-");
  return de === ate ? `only ${de}` : de && ate ? `only ${de} to ${ate}` : de ? `only since ${de}` : `only up to ${ate}`;
}

function buscaNoPeriodo() {
  const { quantos, ordem, minimo } = estado.periodo;
  if ($("#periodo").reportValidity()) tenta(() => roda("buscar", { texto: JSON.stringify({ periodo: periodoEscolhido(), quantos, ordem, minimo }) }));
}

function formularioDeSugestao() {
  const caixa = html("div", null, "nova-coluna"), campo = html("textarea"), acao = html("div");
  campo.rows = 3;
  campo.value = estado.duvida;
  campo.placeholder = "Question (optional). Without one, Claude uses only your research summary.";
  campo.setAttribute("aria-label", "Question for suggesting terms, optional");
  campo.oninput = () => { estado.duvida = campo.value; };
  acao.id = "acao-sugerir";
  caixa.append(html("h4", "Get suggestions"), html("p", ACOES.sugerir.explica, "s"), campo, acao);
  return caixa;
}

function atualizaBusca() {
  const rolagem = $("#busca").scrollTop, listas = rolagemDasListas(), sugerir = botaoDaAcao("sugerir");
  sugerir.onclick = () => confirma("sugerir", { texto: estado.duvida.trim() });
  $("#acao-sugerir").replaceChildren(sugerir);
  mostraPassos();
  $("#termos").replaceChildren(...(situacao.termos.length ? abas("termos", [{ id: "sugeridos", nome: "Claude's suggestions", quantos: termosEm("sugerido").length, conteudo: termosSugeridos() },
    { id: "aprovados", nome: "Approved", quantos: termosEm("aprovado").length, conteudo: termosAprovados() },
    { id: "recusados", nome: "Rejected", quantos: termosEm("recusado").length, conteudo: termosRecusados() }]) : [html("p", "No terms added yet.", "s")]));
  $("#nas-bases").replaceChildren(...buscaNasBases());
  $("#candidatos").replaceChildren(...versoesParaConferir(), ...listaDeCandidatos());
  $("#decididos").replaceChildren(...caminhoDosAceitos(), ...listasDasDecisoes());
  $("#pdfs").replaceChildren(...pdfsParaBaixar());
  $("#alertas").replaceChildren(...secaoDosAlertas());
  $("#busca").querySelectorAll("#alertas :is(input, .termos button)").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll("#termos button:not([role=tab]), form button").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide-versao").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide").forEach(b => { b.disabled = !podeDecidir(); });
  document.querySelectorAll("#busca .lista-de-artigos").forEach(l => { l.scrollTop = listas.get(l.dataset.lista) || 0; });
  $("#busca").scrollTop = rolagem;
}

/** Decidir sobre um artigo redesenha as listas; cada uma volta para onde estava. */
const rolagemDasListas = () => new Map([...document.querySelectorAll("#busca .lista-de-artigos")].map(l => [l.dataset.lista, l.scrollTop]));

function listaDeArtigos(id, linhas) {
  const lista = bloco("lista-de-artigos", ...linhas);
  lista.dataset.lista = id;
  return lista;
}

const cartaoDoQueFalta = (acao, titulo, ...textos) => bloco("cartao-de-acao o-que-falta", bloco("", html("h4", titulo), ...textos.map(t => typeof t === "string" ? html("p", t) : t)), acao);

/** Passou por um periodo, por Buscar novidades ou pelos alertas, mas nao pela busca em todos os anos. */
const soParte = t => !t.buscado && t.recentes != null;

/** Uma linha por passo, com o que ja foi feito. O sinal fica cheio quando nao falta nada; a busca so em parte dos anos tambem conta. */
function mostraPassos() {
  const aprovados = termosEm("aprovado"), porBuscar = aprovados.filter(t => t.faltam.length), faltam = porBuscar.length, sugeridos = termosEm("sugerido").length;
  const decidir = aDecidir(), decididos = situacao.incluidos.length + situacao.recusados.length;
  const passos = {
    termos: [aprovados.length && !sugeridos, `${plural(aprovados.length, "approved", "approved")}${sugeridos ? `, ${plural(sugeridos, "suggestion", "suggestions")} to review` : ""}`],
    "nas-bases": [aprovados.length && porBuscar.every(soParte), !aprovados.length ? "needs an approved term" : faltam ? porBuscar.every(soParte) ? `${plural(faltam, "term searched", "terms searched")} only in part` : plural(faltam, "term to search", "terms to search") : "all the terms have been searched"],
    candidatos: [candidatos.length && !decidir, decidir ? `${decidir} to screen` : candidatos.length ? "all screened" : "nothing found yet"],
    decididos: [decididos && !foraDaBibliografia().length && !situacao.faltas?.faltam, decididos ? `${situacao.incluidos.length} accepted${situacao.incluidos.length ? ` (${naBibliografia().length} in the bibliography${foraDaBibliografia().length ? `, ${foraDaBibliografia().length} not yet` : ""})` : ""}, ${plural(situacao.recusados.length, "rejected", "rejected")}${situacao.faltas?.faltam ? ", citation data incomplete" : ""}` : "none yet"],
    pdfs: [situacao.incluidos.length && !semPdf().length && !situacao.pdfs_novos, situacaoDosPdfs()],
    alertas: [situacao.alertas?.ligados, situacao.alertas?.ligados ? "searches every week" : "off"],
  };
  for (const [id, [feito, texto]] of Object.entries(passos)) {
    const alvo = $("#situacao-" + id);
    alvo.textContent = temServidor ? texto : "";
    alvo.closest(".passo").classList.toggle("feito", !!feito);
  }
}

/** As decisoes podem ser tomadas enquanto uma tarefa roda; os termos, nao. */
const podeDecidir = () => temServidor && !semResposta;

async function tenta(acao) {
  $("#erro-da-busca").textContent = "";
  try { await acao(); } catch (e) {
    $("#erro-da-busca").textContent = e.message;
    $("#busca").scrollTop = 0;
  }
  mostraSituacao();
  atualizaBusca();
}

const mudaTermos = async (acao, termos) => { recebe(await pede("termos", { acao, termos: termos.join("\n") })); };
const decideArtigos = (decisao, dois, motivo = "") => tenta(async () => { recebe(await pede("decidir", { decisao, dois: dois.join("\n"), ...(decisao === "recusar" && { motivo }) })); });

const MOTIVOS = ["Off topic", "Different method", "Not peer reviewed", "No results reported", "Another language", "Duplicate work"];

/** Campo livre com sugestoes. O motivo aparece no PRISMA. */
function campoDeMotivo(valor, descricao, aoMudar) {
  const campo = html("input"), sugestoes = $("#motivos") || html("datalist");
  if (!sugestoes.id) {
    sugestoes.id = "motivos";
    sugestoes.append(...MOTIVOS.map(m => { const o = html("option"); o.value = m; return o; }));
    document.body.append(sugestoes);
  }
  campo.value = valor;
  campo.maxLength = 120;
  campo.placeholder = "No reason";
  campo.disabled = !temServidor;
  campo.setAttribute("list", "motivos");
  campo.setAttribute("aria-label", descricao);
  campo.onchange = () => aoMudar(campo.value.trim());
  return campo;
}

/** Pergunta o motivo na hora de recusar. Escolher um ja recusa; vale para todos os artigos da vez. */
function perguntaMotivo(dois, descricao) {
  const recusa = motivo => { $("#dialogo").close(); decideArtigos("recusar", dois, motivo); };
  const opcoes = bloco("acoes", ...MOTIVOS.map(m => botao(m, "", () => recusa(m)))), form = html("form", null, "acoes outro-motivo"), campo = html("input");
  campo.maxLength = 120;
  campo.required = true;
  campo.placeholder = "Another reason";
  campo.setAttribute("aria-label", "Another reason");
  form.append(campo, html("button", "Reject with this reason"));
  form.onsubmit = ev => { ev.preventDefault(); if (campo.value.trim()) recusa(campo.value.trim()); };
  abreDialogo(dois.length > 1 ? `Why reject these ${dois.length} articles?` : "Why reject this article?",
    [html("p", descricao), opcoes, form, html("p", "The reason appears in PRISMA. You can change it later, in Decisions.", "s")],
    [botao("Reject without a reason", "", () => recusa(""))], { fechar: "Cancel" });
}

function botaoDeDecisao(nome, decisao, dois, descricao) {
  const b = botao(nome, (decisao === "aceitar" ? "aceita " : "") + "decide", () => decisao === "recusar" ? perguntaMotivo(dois, descricao) : decideArtigos(decisao, dois));
  b.setAttribute("aria-label", `${nome}: ${descricao}`);
  return b;
}

/** Um bloco que abre e fecha e continua como estava quando a lista e redesenhada. */
function dobra(id, titulo, conteudo, aberta = false) {
  const caixa = html("details");
  caixa.open = estado.dobras.has(id) !== aberta;
  caixa.append(html("summary", titulo), ...conteudo);
  caixa.ontoggle = () => estado.dobras[caixa.open !== aberta ? "add" : "delete"](id);
  return caixa;
}

function termosSugeridos() {
  const sugeridos = termosEm("sugerido");
  if (!sugeridos.length) return [];
  const todos = botao("Approve all", "", () => tenta(() => mudaTermos("aprovar", sugeridos.map(t => t.termo))));
  return [...sugeridos.map(({ termo, motivo, duvida }) => {
    const linha = html("div", null, "achado"), texto = html("div"), acoes = html("div", null, "acoes");
    texto.append(html("b", termo), html("div", motivo), ...(duvida ? [html("div", "Question: " + duvida, "s")] : []));
    acoes.append(botao("Approve", "", () => tenta(() => mudaTermos("aprovar", [termo]))), botao("Reject", "", () => tenta(() => mudaTermos("recusar", [termo]))));
    linha.append(texto, acoes);
    return linha;
  }), ...(sugeridos.length > 1 ? [todos] : [])];
}

function situacaoDoTermo({ buscado, faltam, achados, recentes, periodo, criterio }) {
  if (!buscado) return recentes == null ? "not searched yet" : `${[criterio && criterioPorExtenso(criterio), periodo ? periodoPorExtenso(periodo) : !criterio && "recent articles only"].filter(Boolean).join(", ")}: ${plural(recentes, "found", "found")}`;
  return plural(achados, "found", "found") + (faltam.length ? `, missing ${faltam.join(" and ")}` : "");
}

function termosAprovados() {
  const aprovados = termosEm("aprovado");
  if (!aprovados.length) return [];
  const lista = html("ul", null, "tabela-de-termos");
  lista.append(...aprovados.map(t => {
    const item = html("li"), tirar = botao("×", "", () => tenta(() => mudaTermos("recusar", [t.termo])));
    tirar.setAttribute("aria-label", "Remove from approved: " + t.termo);
    item.append(html("span", t.termo), pilula(situacaoDoTermo(t), soParte(t) ? "bom" : !t.buscado ? "neutro" : t.faltam.length ? "medio" : "bom"), tirar);
    return item;
  }));
  return [lista];
}

function termosRecusados() {
  const recusados = termosEm("recusado");
  return recusados.map(({ termo }) => {
    const linha = html("div", null, "achado");
    linha.append(html("div", termo), botao("Approve", "", () => tenta(() => mudaTermos("aprovar", [termo]))));
    return linha;
  });
}

function buscaNasBases() {
  const acoes = html("div", null, "manutencao"), aprovados = termosEm("aprovado"), faltam = aprovados.filter(t => t.faltam.length).length;
  const criterio = criterioEscolhido(), periodo = periodoEscolhido(), aBuscar = periodo || criterio ? aprovados.length : faltam;
  acoes.append(...["buscar", "novidades"].map(acao => {
    const item = html("div", null, "cartao-de-acao"), b = botaoDaAcao(acao);
    b.disabled ||= acao === "buscar" ? !aBuscar : !aprovados.length;
    if (acao === "buscar") b.onclick = buscaNoPeriodo;
    if (acao === "buscar" && aBuscar) b.append(` (${aBuscar})`);
    item.append(b, html("p", ACOES[acao].explica, "s"));
    return item;
  }));
  return [html("p", `Only the approved terms are sent to ${BASES}. ${explicaCriterio(criterio, periodo)}`, "s"), acoes];
}

function listaDeCandidatos() {
  if (!temServidor) return [html("p", "To see and screen the articles found, run python3 -m mapa abrir.", "s")];
  const pendentes = artigosPendentes(), visiveis = ordenaTriagem(filtraTriagem(pendentes));
  if (!pendentes.length) return [html("p", candidatos.length ? "You have screened all the articles found." : "The articles found appear here after the search.", "s")];
  const { temas, artigos } = gruposDaBusca;
  const agrupar = [...(pendentes.some(p => !(p.doi in artigos)) ? [botaoDaAcao("separar")] : []), ...(temas.length ? [menu("Redo", ["reseparar"])] : [])];
  const grupos = [...temas.map((t, i) => ({ id: i, ...t, tem: a => artigos[a.doi] === i })),
    { id: "nenhum", nome: "Do not fit any group", tem: a => artigos[a.doi] === null },
    { id: "novos", nome: temas.length ? "No group yet" : "All articles", tem: a => !(a.doi in artigos) }];
  const mostraTodos = botao("Show all", "", () => { estado.filtroDaTriagem = "todos"; atualizaBusca(); });
  return [html("p", "Only accepted articles enter your collection. You can undo any decision below, in Decisions."), blocoDasMetricas(pendentes, "candidatos"), ...controlesDaTriagem(pendentes, visiveis, agrupar), ...(visiveis.length ? [] : [bloco("acoes", html("span", "No article matches this filter.", "s"), mostraTodos)]),
    ...grupos.map(g => ({ ...g, itens: visiveis.filter(g.tem), todos: pendentes.filter(g.tem) })).filter(g => g.itens.length).map(blocoDoGrupo)];
}

function blocoDoGrupo(grupo) {
  const { id, nome, descricao, itens, todos } = grupo, quais = itens.length < todos.length ? `the ${itens.length} shown` : `all ${itens.length}`;
  const acoes = html("div", null, "acoes"), dois = itens.map(a => a.doi), ordem = ordemPossivel(ORDENS_DA_TRIAGEM, estado.ordemDaTriagem, artigosPendentes());
  acoes.append(botaoDeDecisao(`Accept ${quais}`, "aceitar", dois, nome), botaoDeDecisao(`Reject ${quais}`, "recusar", dois, nome));
  const caixa = dobra("grupo-" + id, `${nome} (${itens.length < todos.length ? `${itens.length} of ${todos.length}` : itens.length})`, [...(descricao ? [html("p", descricao, "s")] : []), ...(itens.length > 1 ? [acoes] : []), ...blocosDoConfronto({ ...grupo, itens: todos }), barraDeSelecao(grupo), ...itens.map(a => cartaoDoCandidato(a, ordem))], true);
  caixa.id = "grupo-" + id;
  caixa.className = "grupo";
  return caixa;
}

/** O mesmo cartao em Articles to screen e em Decisions: identidade, numeros, acoes e um rodape que abre. So a caixa de escolha e as acoes mudam. */
function cartaoDoArtigo(a, ordem, acoes, escolha) {
  const link = linkExterno(a.titulo, "https://doi.org/" + encodeURI(a.doi), "opens the article page");
  link.className = "titulo-do-artigo";
  const cartao = bloco("cartao-do-artigo", bloco("identidade", bloco("escolha", ...(escolha ? [escolha] : []), link), ...dadosDoArtigo({ ...a, citado: null })),
    ...numerosDoArtigo(a, ordem), bloco("decisao", ...acoes), ...rodapeDoArtigo(a, ordem));
  cartao.classList.toggle("com-escolha", !!escolha);
  cartao.dataset.doi = a.doi;
  return cartao;
}

/** Fechado, diz o que ha para ver; aberto, traz o resumo, os termos, as ligacoes e as bases por extenso. */
function rodapeDoArtigo(a, ordem) {
  const { resumo, termos = [], bases = [] } = a, { contagem, quais } = ligacoesComOProjeto(a), v = veiculoDe(a), notas = v && notasDoVeiculo(v), lista = html("ul", null, "criterios");
  lista.append(...termos.map(t => html("li", t.replace(/^autor: /, "author: "))));
  const conteudo = [...(resumo ? [html("p", resumo)] : []), ...(termos.length ? [lista] : []), ...quais.map(texto => html("div", texto, "ligado-ao-projeto")),
    ...(notas ? [html("div", `${v.tipo === "conference" ? "Conference" : "Venue"}: ${notas}`)] : []), ...(bases.length ? [html("div", `Databases: ${bases.join(", ")}`)] : [])];
  if (!conteudo.length) return [];
  const rodape = dobra("detalhes-" + a.doi, "", conteudo), parte = (texto, qual) => html(qual === ordem ? "b" : "span", texto);
  const ligado = parte(contagem, "ligacao");
  ligado.className = "ligado-ao-projeto";
  rodape.className = "rodape";
  rodape.firstChild.append(html("span", resumo ? "Abstract" : "No abstract"), ...(termos.length ? [parte(`found by ${plural(termos.length, "term", "terms")}`, "termos")] : []), ...(contagem ? [ligado] : []));
  return [rodape];
}

const cartaoDoCandidato = (a, ordem) => cartaoDoArtigo(a, ordem, [botaoDeDecisao("Accept", "aceitar", [a.doi], a.titulo), botaoDeDecisao("Reject", "recusar", [a.doi], a.titulo)], caixaDeEscolha(a));

/** Um PDF na pasta mantem o artigo na bibliografia: esse nao tem como voltar. */
function cartaoDecidido(a, detalhe, ordem) {
  const voltar = botaoDeDecisao("Back to screening", "reabrir", [a.doi], a.titulo);
  voltar.classList.add("discreto");
  return cartaoDoArtigo(a, ordem, [...(detalhe ? [detalhe] : []), ...(a.tem_pdf ? [] : [voltar])]);
}

/** Pergunta antes, porque refazer as decisoes e trabalho. */
function voltarTodos(artigos, consequencia) {
  const dois = artigos.filter(a => !a.tem_pdf).map(a => a.doi);
  if (dois.length < 2) return [];
  const nome = `Move all ${dois.length} back to screening`;
  const b = botao(nome, "decide", () => abreDialogo(`Move ${dois.length} articles back to screening?`,
    [html("p", "They return to Articles to screen, where you can group them by topic and compare them with your research."), html("p", consequencia, "s")],
    [botao(nome, "principal", () => { $("#dialogo").close(); decideArtigos("reabrir", dois); })], { fechar: "Cancel" }));
  b.setAttribute("aria-label", `Back to screening: all ${dois.length} articles in this list`);
  return [bloco("acoes voltar-todos", b)];
}

const naBibliografia = () => situacao.incluidos.filter(i => i.no_mapa);
const foraDaBibliografia = () => situacao.incluidos.filter(i => !i.no_mapa);

/** O aviso vem antes da lista, que e longa. Quem volta para a triagem so sai da bibliografia na proxima coleta. */
function listaIncluidos(id, artigos, ordem) {
  if (!artigos.length) return [];
  const faltaPdf = id === "dentro" && artigos.filter(i => !i.tem_pdf).length;
  const aviso = id === "dentro" ? `Back to screening returns the article to Articles to screen right away. It leaves the bibliography the next time you update it, unless you accept it again.${artigos.some(i => i.tem_pdf) ? " Articles with a PDF stay in the bibliography while the PDF is in the folder." : ""}` : "Back to screening returns the article to Articles to screen.";
  const pdfs = faltaPdf && `${faltaPdf === artigos.length ? "None has a PDF yet" : `${faltaPdf} of ${artigos.length} without a PDF`}: see Download the PDFs.`;
  const situacaoDaLista = [semONumero(ORDENS_DAS_DECISOES, ordem, artigos), pdfs].filter(Boolean).join(" ");
  return [...(situacaoDaLista ? [html("p", situacaoDaLista, "s")] : []), html("p", aviso, "s"),
    ...voltarTodos(artigos, id === "dentro" ? "They are no longer accepted. They leave the bibliography the next time you update it, unless you accept them again." : "They are no longer accepted."),
    listaDeArtigos(id, artigos.map(i => cartaoDecidido(i, i.no_mapa && i.tem_pdf && pilula("With PDF", "bom"), ordem)))];
}

const semPdf = () => situacao.incluidos.filter(i => !i.tem_pdf);

function situacaoDosPdfs() {
  const faltam = semPdf().length, novos = situacao.pdfs_novos;
  return [faltam && `${faltam} to download`, novos && plural(novos, "new PDF in the folder", "new PDFs in the folder")].filter(Boolean).join(", ") || (situacao.incluidos.length ? "none to download" : "none accepted yet");
}

function linkExterno(nome, endereco, descricao) {
  const a = html("a", nome);
  a.href = endereco;
  a.target = "_blank";
  a.rel = "noreferrer";
  a.setAttribute("aria-label", `${nome}: ${descricao}`);
  return a;
}

function linhaParaBaixar({ doi, titulo, pdf_aberto }) {
  const linha = html("div", null, "achado");
  linha.append(html("div", titulo), ...(pdf_aberto ? [linkExterno("Free PDF", pdf_aberto, titulo)] : []), linkExterno("Article page", "https://doi.org/" + encodeURI(doi), titulo));
  return linha;
}

/** Os aceitos sem PDF, com os links, e a pasta onde guardar o que for baixado. */
function pdfsParaBaixar() {
  if (!situacao.incluidos.length && !situacao.pdfs_novos) return [html("p", "The articles you accept appear here, with links to download them.", "s")];
  const livres = semPdf().filter(i => i.pdf_aberto), outros = semPdf().filter(i => !i.pdf_aberto), adicionar = botaoDaAcao("atualizar");
  adicionar.classList.toggle("principal", !!situacao.pdfs_novos);
  const parte = (id, nome, artigos) => ({ id, nome, quantos: artigos.length, conteudo: artigos.length ? [listaDeArtigos(id, artigos.map(linhaParaBaixar))] : [] });
  return [cartaoDoQueFalta(adicionar, "Save the PDFs in this folder", html("p", PROJETO.pasta, "caminho"), html("p", "Any subfolder works. Then add them: the program identifies each PDF. Does not use Claude.", "s")),
    ...abas("pdfs", [parte("livres", "Free PDF", livres), parte("so-pagina", "Only on the article page", outros)])];
}

/** Hora do dia, com a data so quando nao e hoje. */
function quandoVolta(iso) {
  const volta = new Date(iso), hora = volta.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  return volta.toDateString() === new Date().toDateString() ? hora : `${hora} on ${volta.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

function topoDaEtapa(nome, situacaoDaEtapa, tom) {
  const topo = html("span", null, "topo-da-etapa");
  topo.append(nome, pilula(situacaoDaEtapa, tom));
  return topo;
}

const comMilhar = n => n.toLocaleString("en-US");

function etapaDasCitacoes({ faltas }) {
  if (!faltas) return [topoDaEtapa("Citation data", "Not checked yet", "neutro"), "–", "cited references", "checked the next time you add articles or PDFs"];
  const { faltam, total } = faltas;
  return [topoDaEtapa("Citation data", ...(faltam ? ["Incomplete", "medio"] : ["Complete", "bom"])), comMilhar(total - faltam), "cited references", faltam ? `${comMilhar(faltam)} of ${comMilhar(total)} missing` : "none missing"];
}

function avisoDasCitacoes(volta, destaque) {
  const espera = volta && new Date(volta) > new Date(), completar = botaoDaAcao("coletar");
  completar.textContent = "Download the missing data";
  completar.classList.toggle("principal", destaque && !espera);
  return cartaoDoQueFalta(completar, espera ? `Download the rest after ${quandoVolta(volta)}` : "Download the rest of the citation data",
    `OpenAlex reached its request limit${espera ? ", which resets at that time" : ""}. No article was left out, but Citations and Shared references may lack some links. What is already here is kept.`);
}

/** Sem aceitos novos nao haveria outro botao para tirar da bibliografia quem perdeu o aceite. */
function avisoDosQueSaem(quantos) {
  const atualizar = botaoDaAcao("coletar");
  atualizar.textContent = "Update the bibliography";
  atualizar.classList.toggle("principal", !situacao.pendentes.length);
  return cartaoDoQueFalta(atualizar, `${plural(quantos, "article is", "articles are")} still in the bibliography without being accepted`,
    "Moved back to screening or rejected. Finish screening first: what you accept again stays, and updating takes out the rest. Does not use Claude.");
}

function caminhoDosAceitos() {
  const { incluidos, recusados, faltas, de_saida: saem } = situacao, faltam = foraDaBibliografia().length, dentro = naBibliografia().length;
  if (!incluidos.length && !recusados.length && !faltas?.faltam && !saem) return [html("p", "The articles you accept or reject appear here.", "s")];
  const numeros = incluidos.length ? [cascata([
    [topoDaEtapa("Accepted", ...(aDecidir() ? [`${aDecidir()} left to screen`, "medio"] : ["Done", "bom"])), incluidos.length, incluidos.length === 1 ? "article" : "articles", `${recusados.length} rejected`],
    [topoDaEtapa("Bibliography", ...(faltam ? ["Waiting for you", "medio"] : ["Done", "bom"])), dentro, "in the bibliography", faltam ? `${faltam} not yet` : "none left out"],
    etapaDasCitacoes(situacao)])] : [];
  return [...numeros,
    ...(faltam ? [cartaoDoQueFalta(botaoDaAcao("coletar"), `Add ${plural(faltam, "accepted article", "accepted articles")}`, `Downloads their abstracts and references.${saem ? ` Also takes out ${plural(saem, "article that is", "articles that are")} no longer accepted.` : ""} Does not use Claude.`)] : []),
    ...(saem && !faltam ? [avisoDosQueSaem(saem)] : []),
    ...(faltas?.faltam ? [avisoDasCitacoes(faltas.volta, !faltam)] : [])];
}

/** O servidor manda so o DOI e o titulo dos aceitos; o resto vem do que a busca guardou. */
function listasDasDecisoes() {
  const recusados = new Set(situacao.recusados), completa = i => ({ ...candidatoDoDoi.get(i.doi), ...i });
  const fora = foraDaBibliografia().map(completa), dentro = naBibliografia().map(completa), rejeitados = candidatos.filter(a => recusados.has(a.doi)), todos = [...fora, ...dentro, ...rejeitados];
  const ordem = ordemPossivel(ORDENS_DAS_DECISOES, estado.ordemDasDecisoes, todos), faltamMetricas = todos.some(a => medida(a) === undefined);
  const [barra, ...corpos] = abas("decididos", [{ id: "fora", nome: "Not in the bibliography yet", quantos: fora.length, conteudo: listaIncluidos("fora", ordenaDecisoes(fora, todos), ordem) },
    { id: "dentro", nome: "In the bibliography", quantos: dentro.length, conteudo: listaIncluidos("dentro", ordenaDecisoes(dentro, todos), ordem) },
    { id: "recusados", nome: "Rejected", quantos: rejeitados.length, conteudo: listaRecusados(ordenaDecisoes(rejeitados, todos), ordem) }]);
  const doComeco = () => { document.querySelectorAll("#decididos .lista-de-artigos").forEach(l => { l.scrollTop = 0; }); atualizaBusca(); };
  return barra ? [...(faltamMetricas ? [blocoDasMetricas(todos, "decididos")] : []), bloco("abas-com-ordem", barra, escolhaDaOrdemDe("ordem-das-decisoes", "ordemDasDecisoes", ORDENS_DAS_DECISOES, todos, doComeco)), ...corpos, ...(semMedidas(todos) ? [] : [significadoDosNumeros("decisoes")])] : [];
}

function listaRecusados(artigos, ordem) {
  const semNumero = semONumero(ORDENS_DAS_DECISOES, ordem, artigos);
  return artigos.length ? [...(semNumero ? [html("p", semNumero, "s")] : []), ...voltarTodos(artigos, "They are no longer rejected, and the reasons you gave are erased."), listaDeArtigos("recusados", artigos.map(a => cartaoDecidido(a,
    campoDeMotivo(situacao.motivos[a.doi] || "", "Reason for rejecting: " + a.titulo, valor => decideArtigos("recusar", [a.doi], valor)), ordem)))] : [];
}
