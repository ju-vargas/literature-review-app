const OPCOES_FILTRO = [["", "todos"], ["sim", "sim"], ["nao", "não"], ["nao_informado", "não informado"], ["talvez", "sim ou não informado"], ["falta", "sem resposta"]];

const contaSim = n => PERGUNTAS.filter(p => resposta(n, p.id) === "sim").length;

function montaTabela() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr");
  linha.append(html("th", "Artigo"), html("th", "Lido"), ...PERGUNTAS.map(colunaComFiltro));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#matriz").replaceChildren(html("p", "", "s"), tabela);
  atualizaTabela();
}

function colunaComFiltro({ id, nome, texto }) {
  const th = html("th", nome), select = html("select");
  th.title = texto;
  select.setAttribute("aria-label", "Filtrar: " + nome);
  OPCOES_FILTRO.forEach(([valor, rotulo]) => {
    const o = html("option", rotulo);
    o.value = valor;
    select.append(o);
  });
  select.value = estado.filtros[id] || "";
  select.onchange = () => { estado.filtros[id] = select.value; atualizaTabela(); };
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
  const busca = textoBuscado();
  const visiveis = nos.filter(n => !estaOculto(n) && casaComBusca(n, busca) && passaNosFiltros(n))
    .sort((a, b) => contaSim(b) - contaSim(a) || b.ano - a.ano);
  $("#matriz > p").textContent = `${visiveis.length} de ${nos.length} artigos, dos que têm mais "sim" aos que têm menos. `
    + `"?" quer dizer que o texto lido não informa, não que a resposta é "não". "–": ainda sem resposta.`;
  $("#matriz tbody").replaceChildren(...visiveis.map(linhaDoArtigo));
}

function celulaResposta(r) {
  const td = html("td");
  td.append(marca(r));
  return td;
}

function linhaDoArtigo(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), nome = html("td"), b = html("button", n.curto);
  b.title = n.titulo;
  nome.append(b);
  tr.append(nome, html("td", classificacao(n)?.tipo || "nada", "s"), ...PERGUNTAS.map(p => celulaResposta(resposta(n, p.id))));
  tr.onclick = () => seleciona(n.id);
  return tr;
}
