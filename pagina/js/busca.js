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
    campo.oninput = () => { estado.periodo[ponta] = campo.value; $("#nas-bases").replaceChildren(...buscaNasBases()); };
    campo.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); $("#nas-bases .principal:enabled")?.click(); } };
    rotulo.append(campo);
    return rotulo;
  }), html("p", "Leave both blank to search all years.", "s"));
  return form;
}

/** Como o comando recebe: 2018-2022, 2018- ou -2022. Vazio: todos os anos. */
const periodoEscolhido = () => { const { de, ate } = estado.periodo; return de || ate ? `${de}-${ate}` : ""; };

function periodoPorExtenso(periodo) {
  const [de, ate] = periodo.split("-");
  return de === ate ? `only ${de}` : de && ate ? `only ${de} to ${ate}` : de ? `only since ${de}` : `only up to ${ate}`;
}

function buscaNoPeriodo() {
  if ($("#periodo").reportValidity()) tenta(() => roda("buscar", { texto: periodoEscolhido() }));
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
  const rolagem = $("#busca").scrollTop, sugerir = botaoDaAcao("sugerir");
  sugerir.onclick = () => confirma("sugerir", { texto: estado.duvida.trim() });
  $("#acao-sugerir").replaceChildren(sugerir);
  mostraPassos();
  $("#termos").replaceChildren(...(situacao.termos.length ? abas("termos", [{ id: "sugeridos", nome: "Claude's suggestions", quantos: termosEm("sugerido").length, conteudo: termosSugeridos() },
    { id: "aprovados", nome: "Approved", quantos: termosEm("aprovado").length, conteudo: termosAprovados() },
    { id: "recusados", nome: "Rejected", quantos: termosEm("recusado").length, conteudo: termosRecusados() }]) : [html("p", "No terms added yet.", "s")]));
  $("#nas-bases").replaceChildren(...buscaNasBases());
  $("#candidatos").replaceChildren(...versoesParaConferir(), ...listaDeCandidatos());
  $("#decididos").replaceChildren(...esperaDoMapa(), ...abas("decididos", [{ id: "aceitos", nome: "Accepted", quantos: situacao.incluidos.length, conteudo: listaIncluidos() },
    { id: "recusados", nome: "Rejected", quantos: situacao.recusados.length, conteudo: listaRecusados() }]));
  $("#pdfs").replaceChildren(...pdfsParaBaixar());
  $("#alertas").replaceChildren(...secaoDosAlertas());
  $("#busca").querySelectorAll("#alertas :is(input, .termos button)").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll("#termos button:not([role=tab]), form button").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide-versao").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide").forEach(b => { b.disabled = !podeDecidir(); });
  $("#busca").scrollTop = rolagem;
}

/** Passou por um periodo, por Buscar novidades ou pelos alertas, mas nao pela busca em todos os anos. */
const soParte = t => !t.buscado && t.recentes != null;

/** Uma linha por passo, com o que ja foi feito. O sinal fica cheio quando nao falta nada; a busca so em parte dos anos tambem conta. */
function mostraPassos() {
  const aprovados = termosEm("aprovado"), porBuscar = aprovados.filter(t => t.faltam.length), faltam = porBuscar.length, sugeridos = termosEm("sugerido").length;
  const decidir = aDecidir(), decididos = situacao.incluidos.length + situacao.recusados.length, foraDoMapa = situacao.incluidos.filter(i => !i.no_mapa).length;
  const passos = {
    termos: [aprovados.length && !sugeridos, `${plural(aprovados.length, "approved", "approved")}${sugeridos ? `, ${plural(sugeridos, "suggestion", "suggestions")} to review` : ""}`],
    "nas-bases": [aprovados.length && porBuscar.every(soParte), !aprovados.length ? "needs an approved term" : faltam ? porBuscar.every(soParte) ? `${plural(faltam, "term searched", "terms searched")} only in some years` : plural(faltam, "term to search", "terms to search") : "all the terms have been searched"],
    candidatos: [candidatos.length && !decidir, decidir ? `${decidir} to screen` : candidatos.length ? "all screened" : "nothing found yet"],
    decididos: [decididos && !foraDoMapa, decididos ? `${plural(situacao.incluidos.length, "accepted", "accepted")}, ${plural(situacao.recusados.length, "rejected", "rejected")}` : "none yet"],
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

function situacaoDoTermo({ buscado, faltam, achados, recentes, periodo }) {
  if (!buscado) return recentes == null ? "not searched yet" : `${periodo ? periodoPorExtenso(periodo) : "recent articles only"}: ${plural(recentes, "found", "found")}`;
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
  const aBuscar = periodoEscolhido() ? aprovados.length : faltam;
  acoes.append(...["buscar", "novidades"].map(acao => {
    const item = html("div", null, "cartao-de-acao"), b = botaoDaAcao(acao);
    b.disabled ||= acao === "buscar" ? !aBuscar : !aprovados.length;
    if (acao === "buscar") b.onclick = buscaNoPeriodo;
    if (acao === "buscar" && aBuscar) b.append(` (${aBuscar})`);
    item.append(b, html("p", ACOES[acao].explica, "s"));
    return item;
  }));
  return [html("p", `Only the approved terms are sent to ${BASES}. Each database returns up to 25 articles per term, most relevant first.`, "s"), acoes];
}

function listaDeCandidatos() {
  if (!temServidor) return [html("p", "To see and screen the articles found, run python3 -m mapa abrir.", "s")];
  const pendentes = artigosPendentes().sort((a, b) => b.termos.length - a.termos.length);
  if (!pendentes.length) return [html("p", candidatos.length ? "You have screened all the articles found." : "The articles found appear here after the search.", "s")];
  const acoes = html("div", null, "acoes"), { temas, artigos } = gruposDaBusca;
  acoes.append(...(pendentes.some(p => !(p.doi in artigos)) ? [botaoDaAcao("separar")] : []), ...(temas.length ? [menu("Redo", ["reseparar"])] : []));
  const grupos = [...temas.map((t, i) => ({ id: i, ...t, tem: a => artigos[a.doi] === i })),
    { id: "nenhum", nome: "Do not fit any group", tem: a => artigos[a.doi] === null },
    { id: "novos", nome: temas.length ? "No group yet" : "No groups yet", tem: a => !(a.doi in artigos) }];
  return [html("p", `${plural(pendentes.length, "article is", "articles are")} waiting for your decision. The ones found by more terms come first. Only accepted articles enter your collection.`), acoes,
    ...grupos.map(g => ({ ...g, itens: pendentes.filter(g.tem) })).filter(g => g.itens.length).map(blocoDoGrupo)];
}

function blocoDoGrupo(grupo) {
  const { id, nome, descricao, itens } = grupo;
  const acoes = html("div", null, "acoes"), dois = itens.map(a => a.doi);
  acoes.append(botaoDeDecisao(`Accept all ${itens.length}`, "aceitar", dois, nome), botaoDeDecisao(`Reject all ${itens.length}`, "recusar", dois, nome));
  const caixa = dobra("grupo-" + id, `${nome} (${itens.length})`, [...(descricao ? [html("p", descricao, "s")] : []), ...(itens.length > 1 ? [acoes] : []), ...blocosDoConfronto(grupo), barraDeSelecao(grupo), ...itens.map(linhaDoCandidato)], true);
  caixa.id = "grupo-" + id;
  caixa.className = "grupo";
  return caixa;
}

function linhaDoCandidato(a) {
  const linha = html("div", null, "candidato"), texto = html("div"), triagem = html("div", null, "triagem"), acoes = html("div", null, "acoes"), termos = html("ul", null, "criterios"), link = html("a", a.titulo, "titulo-do-artigo");
  linha.dataset.doi = a.doi;
  link.href = "https://doi.org/" + a.doi;
  link.target = "_blank";
  link.rel = "noreferrer";
  texto.append(bloco("escolha", caixaDeEscolha(a), link), ...dadosDoArtigo(a), html("div", `In: ${a.bases.join(", ")}`, "dado"));
  termos.append(...a.termos.map(t => html("li", t.replace(/^autor: /, "author: "))));
  acoes.append(botaoDeDecisao("Accept", "aceitar", [a.doi], a.titulo), botaoDeDecisao("Reject", "recusar", [a.doi], a.titulo));
  acoes.prepend(pilula(`Found by ${plural(a.termos.length, "term", "terms")}`, a.termos.length > 1 ? "bom" : "neutro"));
  triagem.append(acoes, termos, a.resumo ? dobra("resumo-" + a.doi, "See the abstract", [html("p", a.resumo)]) : html("div", "No abstract in the databases.", "s"));
  linha.append(texto, triagem);
  return linha;
}

function linhaDecidida(doi, titulo, detalhe, nome) {
  const linha = html("div", null, "achado"), texto = html("div", titulo);
  if (detalhe) texto.append(html("div", detalhe, "s"));
  linha.append(texto, botaoDeDecisao(nome, "reabrir", [doi], titulo));
  return linha;
}

function listaIncluidos() {
  const { incluidos } = situacao;
  return incluidos.length ? [...incluidos.map(i => linhaDecidida(i.doi, i.titulo, i.tem_pdf ? "on the map, with PDF" : i.no_mapa ? "on the map, without PDF" : "not on the map yet", "Remove")),
    html("p", "Removed articles leave the map when you use Add to the map or Add PDFs from the folder.", "s")] : [];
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

/** Os aceitos sem PDF, com os links, e a pasta onde guardar o que for baixado. */
function pdfsParaBaixar() {
  const pasta = html("p", "Download them from the links and save them in this folder, in any subfolder: ");
  pasta.append(html("b", PROJETO.pasta), ". Then use the button below.");
  const linhas = semPdf().map(({ doi, titulo, pdf_aberto }) => {
    const linha = html("div", null, "achado"), links = html("div", null, "acoes");
    links.append(...(pdf_aberto ? [linkExterno("Free PDF", pdf_aberto, titulo)] : []), linkExterno("Article page", "https://doi.org/" + encodeURI(doi), titulo));
    linha.append(html("div", titulo), links);
    return linha;
  });
  const acao = bloco("manutencao", bloco("cartao-de-acao", botaoDaAcao("atualizar"), html("p", ACOES.atualizar.explica, "s")));
  return [pasta, ...(linhas.length ? linhas : [html("p", "The articles you accept appear here, with links to download them.", "s")]), acao];
}

function esperaDoMapa() {
  const { incluidos, recusados } = situacao, faltam = incluidos.filter(i => !i.no_mapa).length;
  if (!incluidos.length && !recusados.length) return [html("p", "The articles you accept or reject appear here.", "s")];
  if (!faltam) return [];
  const p = html("p", `${plural(faltam, "accepted article is", "accepted articles are")} waiting to be added to the map. `);
  p.append(botaoDaAcao("coletar"));
  return [p];
}

function listaRecusados() {
  const recusados = new Set(situacao.recusados), artigos = candidatos.filter(a => recusados.has(a.doi));
  return artigos.map(a => {
    const linha = linhaDecidida(a.doi, a.titulo, "", "Decide again");
    linha.firstChild.append(html("br"), campoDeMotivo(situacao.motivos[a.doi] || "", "Reason for rejecting: " + a.titulo, valor => decideArtigos("recusar", [a.doi], valor)));
    return linha;
  });
}
