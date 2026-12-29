const OPCOES_FILTRO = [["", "all"], ["sim", "yes"], ["nao", "no"], ["nao_informado", "not stated"], ["talvez", "yes or not stated"], ["falta", "unanswered"]];
const VEREDITO = { sim: "Yes", nao: "No", nao_informado: "Not stated", falta: "–" };

const contaSim = n => PERGUNTAS.filter(p => resposta(n, p.id) === "sim").length;
const naoPassou = (n, pergunta) => !!classificacao(n)?.problemas.some(e => e.startsWith(pergunta + ":"));

const FILTROS_DA_MATRIZ = PERGUNTAS.map(p => ({ onde: estado.filtros, campo: p.id, nome: p.nome, explica: p.texto, opcoes: () => OPCOES_FILTRO }));

function montaTabela() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr");
  linha.append(html("th", "Article"), ...FILTROS_DA_MATRIZ.map(f => cabecalhoComFiltro(f, atualizaTabela)));
  cabecalho.append(linha);
  tabela.style.setProperty("--perguntas", PERGUNTAS.length);
  tabela.append(cabecalho, html("tbody"));
  $("#matriz").replaceChildren(html("div", null, "faixa-de-situacao"), tabela);
  $("#nota").textContent = 'Hover over an answer to see the excerpt. "Not stated": the text read does not say, which is not a "no". "–": not answered yet.';
  atualizaTabela();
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
  atualizaFiltros("#matriz", FILTROS_DA_MATRIZ);
  const ordem = `most "yes" first${separados ? " in each group" : ""}, articles not in use last`;
  preencheFaixa($("#matriz > .faixa-de-situacao"), plural(visiveis.length, "article", "articles"), visiveis.length < nos.length ? `of ${nos.length}, ${ordem}` : ordem);
  $("#matriz > .faixa-de-situacao").append(...botoesDosFiltros(FILTROS_DA_MATRIZ, atualizaTabela));
  const grupos = separados ? GRUPOS[estado.cores].map(g => ({ g, itens: visiveis.filter(n => g.artigos.has(n.id)) })).filter(({ itens }) => itens.length) : [{ itens: visiveis }];
  $("#matriz tbody").replaceChildren(...grupos.flatMap(({ g, itens }) => [...(g ? [linhaDoGrupo(g, itens.length)] : []), ...itens.map(linhaDoArtigo)]));
}

function linhaDoGrupo(g, quantos) {
  const tr = html("tr", null, "linha-do-grupo"), th = html("th"), nome = html("span");
  th.colSpan = PERGUNTAS.length + 1;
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
  tr.append(nome, ...PERGUNTAS.map(p => celulaResposta(n, p)));
  tr.onclick = () => seleciona(n.id);
  return tr;
}
