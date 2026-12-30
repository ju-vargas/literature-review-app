const RESUMOS = "the title and abstract of each one";
/** Tudo o que os botoes fazem. Com "envia", a acao usa o Claude e pede confirmacao. No leitor nao ha janela: o painel ja diz o que vai ser enviado. */
const ACOES = {
  perguntar: { nome: "Ask my articles", envia: `your question and, for the articles in use, ${RESUMOS}` },
  consultar: { nome: "Ask the full texts", conta: true, envia: "your question and up to 24 excerpts of about 1,200 characters each, taken from the text of the articles in use", nada: "No article has text available.",
    explica: "The first call picks the words to look for; the search runs on this computer; the second call answers using only the excerpts found." },
  consultarLidos: { nome: "Ask only what I have read", conta: true, envia: "your question and up to 24 excerpts of about 1,200 characters each, taken from the text of the articles you have read or taken notes on", nada: "None of the articles you have read or taken notes on has text available." },
  intencoes: { nome: "See why articles are cited", conta: true, envia: "the titles and up to 5 sentences from each article that cites another one in this project", nada: "All the citations found have already been read.",
    explica: "Sorts them into support, extension, criticism or just background. Shown in each article's details." },
  comparar: { nome: "Compare with what I have read", conta: true, envia: "for each pair, the beginning and end of the text of both articles, up to 12 thousand characters each", nada: "No unread article seems to build on one you have read.",
    explica: "Tells whether the new article extends one you have read, and what changes in the method and results." },
  benchmarks: { nome: "See how articles are evaluated", conta: true, envia: "for each article, up to 6 excerpts about evaluation, about 1,200 characters each, and the names already found", nada: "All the articles with text have already been read.",
    explica: "Lists platforms (FPGA, GPU, ASIC), test scenarios and algorithms used for comparison." },
  sugerir: { nome: "Suggest terms", envia: "your research summary (the text on the Project screen), your question, if any, the titles of the articles in use and the terms already added",
    explica: "Claude suggests 3 to 8 terms. None is searched before you approve it." },
  sugerirColunas: { nome: "Suggest columns", envia: `your research summary (the text on the Project screen), the current, removed and suggested columns and, for the articles in use, ${RESUMOS}`,
    explica: "Claude suggests up to 6 yes or no questions to compare the articles. None enters the matrix before you add it, in Edit columns." },
  separar: { nome: "Group by topic", conta: true, envia: `for the articles waiting to be screened that have no group yet, ${RESUMOS}`, nada: "All the articles already have a group.",
    explica: "Puts articles on the same subject together, to screen them faster. Does not accept or reject any." },
  reseparar: { nome: "Redo the groups", conta: true, envia: `for the articles waiting to be screened, ${RESUMOS}`, nada: "No article is waiting to be screened.", explica: "Creates a new set of groups. The current groups are replaced, and comparisons with your research no longer appear in groups whose name changes." },
  confrontar: { nome: "Compare with my research", envia: `your research summary (the text on the Project screen) and, for the selected articles, ${RESUMOS}`,
    explica: "Shows what is close to your work, what challenges your choices, ideas for your limitations, recurring trends and which articles to look at first. It does not accept or reject anything." },
  explicar: { nome: "Ask about the article", envia: "your question, the title and abstract of the open article, and the selected excerpt or, without one, the article text" },
  classificar: { nome: "Fill in the matrix", conta: true, envia: `the unanswered questions and, for the articles, ${RESUMOS}`, nada: "The matrix is complete." },
  agrupar: { nome: "Sort new articles by topic", conta: true, envia: RESUMOS, nada: "All the articles have already been sorted by topic." },
  reclassificar: { nome: "Redo old answers", conta: true, envia: `the column questions and, for the articles, ${RESUMOS}`, nada: "All the answers come from the current version of the skill.",
    explica: "Repeats the ones that came from another version of the skill." },
  reagrupar: { nome: "Redo all topics", envia: RESUMOS, explica: "Creates a new set of topics for all the articles. The current topics are replaced." },
  avaliar: { nome: "Evaluate the skill", conta: true, envia: "open abstracts and one text from arXiv", nada: "The current version of the skill has already been evaluated.",
    explica: "Compares the answers to the six initial questions with the answer key. The result appears in the messages." },
  texto: { nome: "Classify the full text", envia: "the column questions and the text file you choose" },
  atualizar: { nome: "Add PDFs from the folder", explica: "Reads the project folder, identifies the new PDFs and downloads the abstract and references of each one. Does not use Claude." },
  coletar: { nome: "Add to the bibliography", principal: true },
  buscar: { nome: "Search approved terms", principal: true, explica: "Searches all years for the terms that have not been searched that way yet or are missing a database. With a period or a choice of the most relevant, repeats all the approved terms with it. Does not use Claude." },
  novidades: { nome: "Search for new articles", explica: "Repeats all the approved terms, only among articles from the last 12 months. Does not use Claude." },
  tendencias: { nome: "Count works per year", explica: "Sends the approved terms to OpenAlex. Does not use Claude." },
  metricas: { nome: "Update metrics", explica: "Asks OpenAlex for the citations of each article in each year, and for the scores of journals and conferences. Does not use Claude." },
  vigiar: { nome: "Check alerts now", explica: "Runs the weekly alert search now. Does not use Claude." },
  copiar: { nome: "Back up the data", explica: "Saves a copy of all the projects in another folder, without the PDFs." },
};
const INTERVALO = 1000;
const FINAIS = { pronta: "finished", erro: "ended with an error", cancelada: "was canceled" };
let situacao = { tarefa: null, previas: null, incluidos: [], termos: [], pendentes: [], recusados: [] }, semResposta = "", espera, desenhado = "";

const rodando = () => situacao.tarefa?.estado === "rodando";
const podeAgir = () => !!situacao.previas && !semResposta;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Acoes de cada vista. As de "novas" so aparecem quando ha algo a fazer; as de "mais" ficam no menu. */
const DA_DIVISAO = { novas: ["agrupar"], mais: ["reagrupar"] };
const ACOES_DA_VISTA = { imp: {}, ini: {}, pro: {}, bus: {}, pri: {}, ten: {}, equ: {}, lei: {}, tre: {}, fil: { novas: ["comparar"] }, cit: { novas: ["intencoes"] }, art: DA_DIVISAO, mat: { novas: ["sugerirColunas", "classificar"], mais: ["reclassificar", "avaliar"] } };
const VISTAS_COM_GRUPO = ["cit", "ref", "tem", "ego"];
const pendentes = acao => situacao.previas?.[acao]?.chamadas || 0;

const aDecidir = () => situacao.pendentes.length + (situacao.versoes?.duvidas.length || 0);

function mostraAcoes() {
  const daVista = ACOES_DA_VISTA[estado.modo] || {}, daDivisao = VISTAS_COM_GRUPO.includes(estado.modo) && estado.cores === "temas" ? DA_DIVISAO : {};
  const novas = [...(daVista.novas || []), ...(daDivisao.novas || [])], mais = [...(daVista.mais || []), ...(daDivisao.mais || [])];
  const editar = botao("Edit columns", "", () => editaColunas(true)), porAprovar = colunas.filter(c => c.sugerida).length;
  if (porAprovar) editar.append(" ", html("span", `${porAprovar} to review`, "selo"));
  editar.disabled = !podeAgir();
  if (estado.modo === "mat" && estado.editandoColunas) $("#acoes-vista").replaceChildren(botao("Back to the matrix", "", () => editaColunas(false)));
  else $("#acoes-vista").replaceChildren(...(estado.modo === "mat" ? [editar] : estado.modo === "art" ? [botaoDoBib(), botaoDoCsv()] : estado.modo === "pro" ? [botaoDeEditarProjeto()] : estado.modo === "tre" ? [botaoDoNovoGrupo()] : []), ...novas.filter(pendentes).map(botaoDaAcao), ...(mais.length ? [menu("Redo", mais.filter(a => !situacao.previas || a in situacao.previas))] : []));
  $("#mt").replaceChildren("Matrix", ...(pendentes("classificar") ? [html("span", `${pendentes("classificar")} to fill in`, "selo")] : []));
  $("#mb").replaceChildren("Search articles", ...(aDecidir() ? [html("span", `${aDecidir()} left`, "selo")] : []));
  $("#desligado").textContent = !temServidor ? "Buttons are off: the page was opened straight from disk. To use them, run python3 -m mapa abrir."
    : semResposta || (rodando() ? "The buttons come back when the current task ends." : "");
}

/** Com uma acao so, vira um botao direto. */
function menu(nome, acoes) {
  if (acoes.length === 1) return botaoDaAcao(acoes[0]);
  const m = html("details", null, "menu"), itens = html("div");
  itens.append(...acoes.map(acao => {
    const item = html("div");
    item.append(botaoDaAcao(acao), html("p", botaoDaAcao(acao).title, "s"));
    return item;
  }));
  m.append(html("summary", nome), itens);
  return m;
}

addEventListener("click", ev => document.querySelectorAll(".menu[open]").forEach(m => {
  if (!m.contains(ev.target) || ev.target.closest("button")) m.open = false;
}));
addEventListener("keydown", ev => {
  const aberto = ev.key === "Escape" && document.querySelector(".menu[open]");
  if (aberto) { aberto.open = false; aberto.querySelector("summary").focus(); }
});

function botaoDaAcao(acao) {
  const { nome, envia, conta, nada, explica, principal } = ACOES[acao], quantos = situacao.previas?.[acao]?.chamadas;
  const b = botao(nome, envia ? "usa-claude" : principal ? "principal" : "", () => envia ? confirma(acao) : roda(acao));
  if (conta && quantos) b.append(` (${situacao.previas[acao].artigos})`);
  if (acao === "atualizar" && situacao.pdfs_novos) b.append(` (${plural(situacao.pdfs_novos, "new", "new")})`);
  if (envia) b.append(" ", html("span", "Claude", "selo"));
  b.disabled = !podeAgir() || (conta && !quantos);
  b.title = conta && quantos === 0 ? nada : explica || "";
  return b;
}

/** Fora do leitor, nada vai ao Claude sem passar por aqui. O texto e o que a acao precisa: a duvida ou os artigos escolhidos, que chegam tambem em artigos. */
function confirma(acao, { doi, curto, texto: escrito, artigos: escolhidos, ancora } = {}) {
  const { nome, envia, explica } = ACOES[acao], { modelo, artigos, chamadas } = situacao.previas[acao];
  const erro = html("p", "", "erro"), entrada = acao === "texto" ? campoDeArquivo() : null, quantos = escolhidos?.length ?? artigos;
  erro.setAttribute("role", "alert");
  const gasto = html("dl", null, "gasto");
  [[quantos, quantos === 1 ? "article" : "articles"], [chamadas, chamadas === 1 ? "call" : "calls"], [modelo[0].toUpperCase() + modelo.slice(1), "model"]].forEach(([valor, rotulo]) => {
    const item = html("div");
    item.append(html("dt", rotulo), html("dd", valor));
    gasto.append(item);
  });
  const enviar = botao("Use Claude", "usa-claude", async () => {
    enviar.disabled = true;
    try {
      const texto = entrada ? await entrada.le() : escrito || "";
      if (entrada && !texto.trim()) throw new Error(entrada.vazio);
      if (ancora) sessionStorage.setItem("grupoComparado", ancora);
      await roda(acao, { texto, ...(doi && { doi }) });
    } catch (e) {
      erro.textContent = e.message;
      enviar.disabled = false;
    }
  });
  abreDialogo(nome, [...(explica ? [html("p", explica)] : []), ...(curto ? [parteDoPedido("Article", curto)] : []), ...(entrada ? [entrada.campo] : []), ...(escrito && !escolhidos ? [parteDoPedido("Question", escrito)] : []),
    gasto, ...(escolhidos ? [listaDeEscolhidos(escolhidos)] : []), parteDoPedido("What will be sent", envia[0].toUpperCase() + envia.slice(1) + "."),
    html("p", "Uses your Claude Code account's plan.", "s"), erro], [enviar], { fechar: "Cancel", claude: true });
  (entrada?.campo.querySelector("input") || $("#dialogo .pe button")).focus();
}

function parteDoPedido(nome, texto) {
  const parte = html("section");
  parte.append(html("h3", nome), html("p", texto));
  return parte;
}

function listaDeEscolhidos(artigos) {
  const caixa = html("details", null, "escolhidos"), lista = html("ul");
  lista.append(...artigos.map(a => html("li", a.titulo)));
  caixa.append(html("summary", artigos.length === 1 ? "See the selected article" : `See the ${artigos.length} selected articles`), lista);
  return caixa;
}

function campoDeArquivo() {
  const campo = html("label", "A .txt file with the article text "), controle = html("input");
  controle.type = "file";
  controle.accept = ".txt,text/plain";
  campo.append(controle);
  return { campo, vazio: "Choose a file that contains text.", le: async () => await controle.files[0]?.text() ?? "" };
}

async function roda(acao, corpo = {}) {
  try {
    situacao = { ...situacao, tarefa: await pede("rodar", { acao, ...corpo }), previas: null };
  } catch (e) {
    if (corpo.texto !== undefined) throw e;
    abreDialogo("Could not start", [html("p", e.message)]);
    return;
  }
  $("#dialogo").close();
  sessionStorage.removeItem("avisoFechado");
  mostraSituacao();
  acompanha();
}

/** Se a tarefa acabou de terminar, quem percebe e a consulta seguinte, que recarrega os dados. */
function recebe(nova) {
  situacao = rodando() ? { ...nova, tarefa: situacao.tarefa, previas: null } : nova;
}

function acompanha() {
  clearTimeout(espera);
  espera = setTimeout(consulta, INTERVALO);
}

async function consulta() {
  const antes = rodando();
  try {
    situacao = await pede("estado");
    semResposta = "";
  } catch (e) {
    semResposta = e.message;
    situacao.tarefa = null;
  }
  if (situacao.tarefa?.acao === "explicar" && !rodando()) recebeExplicacao(situacao.tarefa);
  if (antes && situacao.tarefa && !rodando()) return terminou(situacao.tarefa);
  mostraSituacao();
  if (rodando()) acompanha();
}

/** Recarrega para ler os dados novos, mas espera se houver uma janela aberta ou um PDF em leitura. */
function terminou({ acao, estado: fim }) {
  if (acao === "explicar" || estado.modo === "lei") {
    leitor.recarregar ||= acao !== "explicar";
    mostraSituacao();
    return;
  }
  let [modo, onde] = { perguntar: ["ini", "respostas"], consultar: ["ini", "respostas"], consultarLidos: ["ini", "respostas"], comparar: ["fil", "fila"], tendencias: ["ten", "tendencias"], benchmarks: ["ten", "tendencias"], sugerir: ["bus", "termos"], sugerirColunas: ["mat", "matriz"], ...Object.fromEntries(["buscar", "novidades", "separar", "reseparar", "vigiar"].map(a => [a, ["bus", "candidatos"]])) }[acao] || [];
  if (acao === "confrontar") [modo, onde] = ["bus", sessionStorage.getItem("grupoComparado") || "candidatos"];
  if (acao === "metricas" && estado.modo === "bus") [modo, onde] = ["bus", sessionStorage.getItem("origemDasMetricas") || "candidatos"];
  if (acao === "sugerir") estado.abas.termos = "sugeridos";
  if (acao === "sugerirColunas" && fim === "pronta") {
    estado.editandoColunas = true;
    estado.abas.colunas = "sugeridas";
  }
  if (onde && fim !== "cancelada") {
    trocaModo(modo); // monta a tela antes de mostraSituacao mexer nela
    sessionStorage.setItem("rolarPara", onde);
  }
  mostraSituacao();
  const recarrega = () => { guardaEstado(); location.reload(); };
  if ($("#dialogo").open) $("#dialogo").addEventListener("close", recarrega, { once: true });
  else recarrega();
}

/** So redesenha quando algo muda: a consulta e a cada segundo, e redesenhar tira o foco e a rolagem de quem esta lendo. */
function mostraSituacao() {
  const { tarefa, previas } = situacao, agora = JSON.stringify([tarefa?.id, tarefa?.estado, previas, semResposta]);
  if (agora === desenhado) {
    const ultima = $("#aviso .ultima");
    if (rodando() && ultima) ultima.textContent = tarefa.mensagens.at(-1) || "";
    return;
  }
  desenhado = agora;
  mostraAcoes();
  mostraAviso();
  ajustaAltura();
  if (estado.modo === "ini") atualizaCapa();
  if (estado.modo === "pro") montaProjeto();
  if (estado.modo === "bus") atualizaBusca();
  if (estado.modo === "pri") montaPrisma();
  if (estado.modo === "fil") montaFila();
  if (estado.modo === "ten") montaTendencias();
  if (estado.modo === "mat" && estado.editandoColunas) atualizaColunas();
  if (estado.selecionado != null || estado.modo === "lei") mostraFicha();
}

function mostraAviso() {
  const aviso = $("#aviso"), t = situacao.tarefa;
  aviso.hidden = !t || (t.acao === "explicar" && estado.modo === "lei") || (!rodando() && sessionStorage.getItem("avisoFechado") === `${CHAVE_DA_SESSAO}${t.id}`);
  if (aviso.hidden) return;
  const { nome } = ACOES[t.acao], mensagens = botao("See messages", "", () => abreDialogo(nome, [html("pre", situacao.tarefa?.mensagens.join("\n") || "No messages yet.")], [], { larga: true }));
  aviso.classList.toggle("claude", t.claude && rodando());
  if (rodando()) {
    const cancelar = botao("Cancel", "", async () => {
      cancelar.disabled = true;
      try { await pede("cancelar", {}); } finally { consulta(); }
    });
    aviso.replaceChildren(html("span", null, "bolinha"), html("b", t.claude ? "Claude in use" : "In progress, without using Claude"), html("span", nome),
      html("span", t.mensagens.at(-1) || "", "ultima s"), mensagens, cancelar);
    return;
  }
  const fechar = botao("Close", "", () => { sessionStorage.setItem("avisoFechado", `${CHAVE_DA_SESSAO}${t.id}`); mostraAviso(); ajustaAltura(); });
  aviso.replaceChildren(html("b", `"${nome}" ${FINAIS[t.estado]}`), html("span", t.estado === "pronta" ? "" : t.mensagens.at(-1) || "", "ultima s"), mensagens, fechar);
}
