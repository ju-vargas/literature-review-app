// candidatos.js, ao lado do index, so existe depois da primeira busca
const candidatos = typeof CANDIDATOS === "undefined" ? [] : CANDIDATOS;
const gruposDaBusca = typeof GRUPOS_DA_BUSCA === "undefined" ? { temas: [], artigos: {} } : GRUPOS_DA_BUSCA;
const BASES = "OpenAlex, Crossref e arXiv";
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
    parte("alertas", "Alertas"),
    parte("termos", "Termos de pesquisa", ladoALado(formularioDeTermos(), formularioDeSugestao())),
    parte("nas-bases", "Busca nas bases"),
    parte("candidatos", "Artigos para decidir"),
    parte("decididos", "Decisões"),
    parte("pdfs", "Baixar os PDFs"));
  atualizaBusca();
}

function formularioDeTermos() {
  const form = html("form", null, "nova-coluna"), campo = html("textarea"), enviar = html("button", "Cadastrar termos", "principal");
  campo.rows = 3;
  campo.required = true;
  campo.value = estado.rascunho;
  campo.placeholder = '"matrix inversion" AND MIMO AND (FPGA OR ASIC)';
  campo.setAttribute("aria-label", "Termos de pesquisa, um por linha");
  campo.oninput = () => { estado.rascunho = campo.value; };
  form.append(html("h4", "Cadastrar termos"), html("p", "Um termo por linha, de preferência em inglês. Dá para colar vários. Aceita AND, OR, aspas e parênteses.", "s"), campo, enviar);
  form.onsubmit = ev => {
    ev.preventDefault();
    tenta(async () => {
      await mudaTermos("cadastrar", [campo.value]);
      campo.value = estado.rascunho = "";
    });
  };
  return form;
}

function formularioDeSugestao() {
  const caixa = html("div", null, "nova-coluna"), campo = html("textarea"), acao = html("div");
  campo.rows = 3;
  campo.value = estado.duvida;
  campo.placeholder = "Dúvida (opcional). Sem ela, o Claude usa só o resumo da sua pesquisa.";
  campo.setAttribute("aria-label", "Dúvida para sugerir termos, opcional");
  campo.oninput = () => { estado.duvida = campo.value; };
  acao.id = "acao-sugerir";
  caixa.append(html("h4", "Pedir sugestões"), html("p", ACOES.sugerir.explica, "s"), campo, acao);
  return caixa;
}

function atualizaBusca() {
  const rolagem = $("#busca").scrollTop, sugerir = botaoDaAcao("sugerir");
  sugerir.onclick = () => confirma("sugerir", { texto: estado.duvida.trim() });
  $("#acao-sugerir").replaceChildren(sugerir);
  mostraPassos();
  $("#termos").replaceChildren(...(situacao.termos.length ? abas("termos", [{ id: "sugeridos", nome: "Sugestões do Claude", quantos: termosEm("sugerido").length, conteudo: termosSugeridos() },
    { id: "aprovados", nome: "Aprovados", quantos: termosEm("aprovado").length, conteudo: termosAprovados() },
    { id: "recusados", nome: "Recusados", quantos: termosEm("recusado").length, conteudo: termosRecusados() }]) : [html("p", "Nenhum termo cadastrado ainda.", "s")]));
  $("#nas-bases").replaceChildren(...buscaNasBases());
  $("#candidatos").replaceChildren(...versoesParaConferir(), ...listaDeCandidatos());
  $("#decididos").replaceChildren(...esperaDoMapa(), ...abas("decididos", [{ id: "aceitos", nome: "Aceitos", quantos: situacao.incluidos.length, conteudo: listaIncluidos() },
    { id: "recusados", nome: "Recusados", quantos: situacao.recusados.length, conteudo: listaRecusados() }]));
  $("#pdfs").replaceChildren(...pdfsParaBaixar());
  $("#alertas").replaceChildren(...secaoDosAlertas());
  $("#busca").querySelectorAll("#alertas :is(input, .termos button)").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll("#termos button:not([role=tab]), form button").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide-versao").forEach(b => { b.disabled = !podeAgir(); });
  $("#busca").querySelectorAll(".decide").forEach(b => { b.disabled = !podeDecidir(); });
  $("#busca").scrollTop = rolagem;
}

/** Passou por Buscar novidades ou pelos alertas, mas nao pela busca em todos os anos. */
const soRecentes = t => !t.buscado && t.recentes != null;

/** Uma linha por passo, com o que ja foi feito. O sinal fica cheio quando nao falta nada; a busca so entre os recentes tambem conta. */
function mostraPassos() {
  const aprovados = termosEm("aprovado"), porBuscar = aprovados.filter(t => t.faltam.length), faltam = porBuscar.length, sugeridos = termosEm("sugerido").length;
  const decidir = aDecidir(), decididos = situacao.incluidos.length + situacao.recusados.length, foraDoMapa = situacao.incluidos.filter(i => !i.no_mapa).length;
  const passos = {
    termos: [aprovados.length && !sugeridos, `${plural(aprovados.length, "aprovado", "aprovados")}${sugeridos ? `, ${plural(sugeridos, "sugestão", "sugestões")} para ver` : ""}`],
    "nas-bases": [aprovados.length && porBuscar.every(soRecentes), !aprovados.length ? "precisa de um termo aprovado" : faltam ? porBuscar.every(soRecentes) ? `${plural(faltam, "termo buscado", "termos buscados")} só entre os artigos recentes` : plural(faltam, "termo por buscar", "termos por buscar") : "todos os termos já foram buscados"],
    candidatos: [candidatos.length && !decidir, decidir ? `${decidir} a decidir` : candidatos.length ? "tudo decidido" : "nada encontrado ainda"],
    decididos: [decididos && !foraDoMapa, decididos ? `${plural(situacao.incluidos.length, "aceito", "aceitos")}, ${plural(situacao.recusados.length, "recusado", "recusados")}` : "nenhuma ainda"],
    pdfs: [situacao.incluidos.length && !semPdf().length && !situacao.pdfs_novos, situacaoDosPdfs()],
    alertas: [situacao.alertas?.ligados, situacao.alertas?.ligados ? "busca toda semana" : "desligados"],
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

const MOTIVOS = ["Fora do tema", "Método diferente", "Não é artigo revisado", "Sem resultados", "Outro idioma", "Trabalho repetido"];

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
  campo.placeholder = "Sem motivo";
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
  campo.placeholder = "Outro motivo";
  campo.setAttribute("aria-label", "Outro motivo");
  form.append(campo, html("button", "Recusar com este motivo"));
  form.onsubmit = ev => { ev.preventDefault(); if (campo.value.trim()) recusa(campo.value.trim()); };
  abreDialogo(dois.length > 1 ? `Por que recusar os ${dois.length} artigos?` : "Por que recusar este artigo?",
    [html("p", descricao), opcoes, form, html("p", "O motivo aparece no PRISMA. Dá para mudar depois, em Decisões.", "s")],
    [botao("Recusar sem motivo", "", () => recusa(""))], { fechar: "Cancelar" });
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
  const todos = botao("Aprovar todos", "", () => tenta(() => mudaTermos("aprovar", sugeridos.map(t => t.termo))));
  return [...sugeridos.map(({ termo, motivo, duvida }) => {
    const linha = html("div", null, "achado"), texto = html("div"), acoes = html("div", null, "acoes");
    texto.append(html("b", termo), html("div", motivo), ...(duvida ? [html("div", "Dúvida: " + duvida, "s")] : []));
    acoes.append(botao("Aprovar", "", () => tenta(() => mudaTermos("aprovar", [termo]))), botao("Recusar", "", () => tenta(() => mudaTermos("recusar", [termo]))));
    linha.append(texto, acoes);
    return linha;
  }), ...(sugeridos.length > 1 ? [todos] : [])];
}

function situacaoDoTermo({ buscado, faltam, achados, recentes }) {
  if (!buscado) return recentes == null ? "ainda não buscado" : `só artigos recentes: ${plural(recentes, "achado", "achados")}`;
  return plural(achados, "achado", "achados") + (faltam.length ? `, falta ${faltam.join(" e ")}` : "");
}

function termosAprovados() {
  const aprovados = termosEm("aprovado");
  if (!aprovados.length) return [];
  const lista = html("ul", null, "tabela-de-termos");
  lista.append(...aprovados.map(t => {
    const item = html("li"), tirar = botao("×", "", () => tenta(() => mudaTermos("recusar", [t.termo])));
    tirar.setAttribute("aria-label", "Tirar dos aprovados: " + t.termo);
    item.append(html("span", t.termo), pilula(situacaoDoTermo(t), soRecentes(t) ? "bom" : !t.buscado ? "neutro" : t.faltam.length ? "medio" : "bom"), tirar);
    return item;
  }));
  return [lista];
}

function termosRecusados() {
  const recusados = termosEm("recusado");
  return recusados.map(({ termo }) => {
    const linha = html("div", null, "achado");
    linha.append(html("div", termo), botao("Aprovar", "", () => tenta(() => mudaTermos("aprovar", [termo]))));
    return linha;
  });
}

function buscaNasBases() {
  const acoes = html("div", null, "manutencao"), aprovados = termosEm("aprovado"), faltam = aprovados.filter(t => t.faltam.length).length;
  acoes.append(...["buscar", "novidades"].map(acao => {
    const item = html("div", null, "cartao-de-acao"), b = botaoDaAcao(acao);
    b.disabled ||= acao === "buscar" ? !faltam : !aprovados.length;
    if (acao === "buscar" && faltam) b.append(` (${faltam})`);
    item.append(b, html("p", ACOES[acao].explica, "s"));
    return item;
  }));
  return [html("p", `Só os termos aprovados são enviados à ${BASES}. De cada base vêm até 25 artigos por termo, os mais relevantes primeiro.`, "s"), acoes];
}

function listaDeCandidatos() {
  if (!temServidor) return [html("p", "Para ver e decidir os artigos encontrados, rode python3 -m mapa abrir.", "s")];
  const pendentes = artigosPendentes().sort((a, b) => b.termos.length - a.termos.length);
  if (!pendentes.length) return [html("p", candidatos.length ? "Você já decidiu todos os artigos encontrados." : "Os artigos encontrados aparecem aqui depois da busca.", "s")];
  const acoes = html("div", null, "acoes"), { temas, artigos } = gruposDaBusca;
  acoes.append(...(pendentes.some(p => !(p.doi in artigos)) ? [botaoDaAcao("separar")] : []), ...(temas.length ? [menu("Refazer", ["reseparar"])] : []));
  const grupos = [...temas.map((t, i) => ({ id: i, ...t, tem: a => artigos[a.doi] === i })),
    { id: "nenhum", nome: "Não cabem em nenhum grupo", tem: a => artigos[a.doi] === null },
    { id: "novos", nome: temas.length ? "Ainda sem grupo" : "Ainda sem grupos", tem: a => !(a.doi in artigos) }];
  return [html("p", `${plural(pendentes.length, "artigo espera", "artigos esperam")} a sua decisão. Primeiro, os encontrados por mais termos. Só os aceitos entram na sua base.`), acoes,
    ...grupos.map(g => ({ ...g, itens: pendentes.filter(g.tem) })).filter(g => g.itens.length).map(blocoDoGrupo)];
}

function blocoDoGrupo(grupo) {
  const { id, nome, descricao, itens } = grupo;
  const acoes = html("div", null, "acoes"), dois = itens.map(a => a.doi);
  acoes.append(botaoDeDecisao(`Aceitar os ${itens.length}`, "aceitar", dois, nome), botaoDeDecisao(`Recusar os ${itens.length}`, "recusar", dois, nome));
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
  texto.append(bloco("escolha", caixaDeEscolha(a), link), ...dadosDoArtigo(a), html("div", `Em: ${a.bases.join(", ")}`, "dado"));
  termos.append(...a.termos.map(t => html("li", t)));
  acoes.append(botaoDeDecisao("Aceitar", "aceitar", [a.doi], a.titulo), botaoDeDecisao("Recusar", "recusar", [a.doi], a.titulo));
  acoes.prepend(pilula(`Achado por ${plural(a.termos.length, "termo", "termos")}`, a.termos.length > 1 ? "bom" : "neutro"));
  triagem.append(acoes, termos, a.resumo ? dobra("resumo-" + a.doi, "Ver o resumo", [html("p", a.resumo)]) : html("div", "Sem resumo nas bases.", "s"));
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
  return incluidos.length ? [...incluidos.map(i => linhaDecidida(i.doi, i.titulo, i.tem_pdf ? "no mapa, com PDF" : i.no_mapa ? "no mapa, sem PDF" : "ainda fora do mapa", "Retirar")),
    html("p", "Quem for retirado sai do mapa quando você usar Pôr no mapa ou Adicionar PDFs da pasta.", "s")] : [];
}

const semPdf = () => situacao.incluidos.filter(i => !i.tem_pdf);

function situacaoDosPdfs() {
  const faltam = semPdf().length, novos = situacao.pdfs_novos;
  return [faltam && `${faltam} por baixar`, novos && plural(novos, "PDF novo na pasta", "PDFs novos na pasta")].filter(Boolean).join(", ") || (situacao.incluidos.length ? "nenhum por baixar" : "nenhum aceito ainda");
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
  const pasta = html("p", "Baixe pelos links e guarde nesta pasta, em qualquer subpasta: ");
  pasta.append(html("b", PROJETO.pasta), ". Depois, use o botão abaixo.");
  const linhas = semPdf().map(({ doi, titulo, pdf_aberto }) => {
    const linha = html("div", null, "achado"), links = html("div", null, "acoes");
    links.append(...(pdf_aberto ? [linkExterno("PDF gratuito", pdf_aberto, titulo)] : []), linkExterno("Página do artigo", "https://doi.org/" + encodeURI(doi), titulo));
    linha.append(html("div", titulo), links);
    return linha;
  });
  const acao = bloco("manutencao", bloco("cartao-de-acao", botaoDaAcao("atualizar"), html("p", ACOES.atualizar.explica, "s")));
  return [pasta, ...(linhas.length ? linhas : [html("p", "Os artigos que você aceitar aparecem aqui, com os links para baixar.", "s")]), acao];
}

function esperaDoMapa() {
  const { incluidos, recusados } = situacao, faltam = incluidos.filter(i => !i.no_mapa).length;
  if (!incluidos.length && !recusados.length) return [html("p", "Os artigos que você aceitar ou recusar aparecem aqui.", "s")];
  if (!faltam) return [];
  const p = html("p", `${plural(faltam, "artigo aceito espera", "artigos aceitos esperam")} para entrar no mapa. `);
  p.append(botaoDaAcao("coletar"));
  return [p];
}

function listaRecusados() {
  const recusados = new Set(situacao.recusados), artigos = candidatos.filter(a => recusados.has(a.doi));
  return artigos.map(a => {
    const linha = linhaDecidida(a.doi, a.titulo, "", "Decidir de novo");
    linha.firstChild.append(html("br"), campoDeMotivo(situacao.motivos[a.doi] || "", "Motivo da recusa: " + a.titulo, valor => decideArtigos("recusar", [a.doi], valor)));
    return linha;
  });
}
