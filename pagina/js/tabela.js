const OPCOES_FILTRO = [["", "all"], ["sim", "yes"], ["nao", "no"], ["nao_informado", "not stated"], ["talvez", "yes or not stated"], ["falta", "unanswered"]];
const VEREDITO = { sim: "Yes", nao: "No", nao_informado: "Not stated", falta: "–" };

const contaSim = n => PERGUNTAS.filter(p => resposta(n, p.id) === "sim").length;
const naoPassou = (n, pergunta) => !!classificacao(n)?.problemas.some(e => e.startsWith(pergunta + ":"));

function montaTabela() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr"), mais = html("th", null, "mais-colunas"), b = botao("+", "", abreColunas);
  b.title = "Edit columns";
  b.setAttribute("aria-label", "Edit columns");
  b.disabled = !podeAgir();
  mais.append(b);
  linha.append(html("th", "Article"),
    ...PERGUNTAS.map(p => colunaComFiltro(p.nome, p.texto, OPCOES_FILTRO, estado.filtros[p.id] || "", valor => { estado.filtros[p.id] = valor; atualizaTabela(); })), mais);
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#matriz").replaceChildren(html("p", "", "faixa-de-situacao"), tabela);
  $("#nota").textContent = 'Hover over an answer to see the excerpt. "Not stated": the text read does not say, which is not a "no". "–": not answered yet.';
  atualizaTabela();
}

function colunaComFiltro(nome, explica, opcoes, atual, aoMudar) {
  const th = html("th", nome), select = html("select");
  th.title = explica;
  select.setAttribute("aria-label", "Filter: " + nome);
  opcoes.forEach(([valor, rotulo]) => {
    const o = html("option", rotulo);
    o.value = valor;
    select.append(o);
  });
  select.value = atual;
  select.onchange = () => aoMudar(select.value);
  th.append(select);
  return th;
}

function passaNosFiltros(n) {
  return Object.entries(estado.filtros).every(([pergunta, filtro]) => {
    if (!filtro) return true;
    const r = resposta(n, pergunta);
    return filtro === "talvez" ? r === "sim" || r === "nao_informado" : r === filtro;
  });
}

function atualizaTabela() {
  escondeTrecho();
  const busca = textoBuscado(), separados = $("#separar").checked;
  const visiveis = nos.filter(n => !estaOculto(n) && casaComBusca(n, busca) && passaNosFiltros(n))
    .sort((a, b) => foraDeUso(a) - foraDeUso(b) || contaSim(b) - contaSim(a) || b.ano - a.ano);
  preencheFaixa($("#matriz > p"), plural(visiveis.length, "article", "articles"),
    `of ${nos.length}. ${separados ? "In each group, the ones" : "The ones"} with the most "yes" come first; articles not in use go last.`);
  const grupos = separados ? GRUPOS[estado.cores].map(g => ({ g, itens: visiveis.filter(n => g.artigos.has(n.id)) })).filter(({ itens }) => itens.length) : [{ itens: visiveis }];
  $("#matriz tbody").replaceChildren(...grupos.flatMap(({ g, itens }) => [...(g ? [linhaDoGrupo(g, itens.length)] : []), ...itens.map(linhaDoArtigo)]));
}

function linhaDoGrupo(g, quantos) {
  const tr = html("tr", null, "linha-do-grupo"), th = html("th"), nome = html("span");
  th.colSpan = PERGUNTAS.length + 2;
  th.scope = "colgroup";
  nome.append(iconeDoGrupo(g), html("b", g.nome), html("span", quantos, "s"));
  th.append(nome);
  tr.append(th);
  return tr;
}

/** A celula inteira leva a cor da resposta; a palavra continua escrita, para a cor nao ser o unico sinal. */
function celulaResposta(n, pergunta) {
  const td = html("td"), r = classificacao(n)?.respostas[pergunta.id], qual = r?.resposta || "falta";
  td.className = "resposta-" + qual;
  if (!r) {
    td.append(html("span", VEREDITO.falta, "veredito"));
    return td;
  }
  const b = html("button");
  b.append(html("span", VEREDITO[qual], "veredito"), ...(naoPassou(n, pergunta.id) ? [html("span", "check", "selo atencao")] : []),
    ...(qual === "nao_informado" ? [] : [html("span", r.justificativa, "justificativa")]));
  mostraTrechoEm(b, () => trechoDaResposta(n, pergunta, r));
  td.append(b);
  return td;
}

function trechoDaResposta(n, pergunta, r) {
  const cabeca = html("div", null, "cabeca"), corpo = html("div", null, "corpo");
  cabeca.append(html("span", n.curto, "s"), " ", html("b", pergunta.nome), " ", pilula(VEREDITO[r.resposta], r.resposta === "sim" ? "bom" : "neutro"));
  corpo.append(html("p", r.justificativa), r.trecho ? html("blockquote", r.trecho) : html("p", "No excerpt to show.", "s"),
    ...(naoPassou(n, pergunta.id) ? [html("p", "Warning: this answer's excerpt failed the check against the text.", "erro")] : []),
    html("p", `Answered by AI reading ${r.tipo === "completo" ? "the full text" : "only the abstract"}.`, "s"));
  return [cabeca, corpo];
}

function linhaDoArtigo(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), nome = html("td"), b = html("button", null, "nome-do-artigo"), tipo = classificacao(n)?.tipo;
  tr.classList.toggle("fora", foraDeUso(n));
  b.append(iconeDoGrupo(grupoDe(n)), n.curto);
  b.title = grupoDe(n).nome;
  nome.append(b, html("div", n.titulo, "titulo-na-matriz"), html("div", tipo ? `Read: ${TIPOS_DE_LEITURA[tipo]}` : "Not read by AI yet", "dado"));
  tr.append(nome, ...PERGUNTAS.map(p => celulaResposta(n, p)), html("td"));
  tr.onclick = () => seleciona(n.id);
  return tr;
}
