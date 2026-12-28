const OPCOES_FILTRO = [["", "todos"], ["sim", "sim"], ["nao", "não"], ["nao_informado", "não informado"], ["talvez", "sim ou não informado"]];

const contaSim = n => PERGUNTAS.filter(p => resposta(n, p.id) === "sim").length;

function montaTabela() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr");
  linha.append(html("th", "Artigo"), html("th", "Lido"), ...PERGUNTAS.map(colunaComFiltro));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#matriz").replaceChildren(html("p", "", "s"), tabela);
  atualizaTabela();
}

function colunaComFiltro({ id, nome }) {
  const th = html("th", nome), select = html("select");
  select.setAttribute("aria-label", "Filtrar: " + nome);
  OPCOES_FILTRO.forEach(([valor, texto]) => {
    const o = html("option", texto);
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
    return filtro === "talvez" ? r !== "nao" : r === filtro;
  });
}

function atualizaTabela() {
  const busca = textoBuscado();
  const visiveis = nos.filter(n => !estado.temasOcultos.has(n.tema) && casaComBusca(n, busca) && passaNosFiltros(n))
    .sort((a, b) => contaSim(b) - contaSim(a) || b.ano - a.ano);
  $("#matriz > p").textContent = `${visiveis.length} de ${nos.length} artigos, dos que têm mais "sim" aos que têm menos. `
    + `"?" quer dizer que o texto lido não informa, não que a resposta é "não".`;
  $("#matriz tbody").replaceChildren(linhaDoTcc(), ...visiveis.map(linhaDoArtigo));
}

function celulaResposta(r) {
  const td = html("td");
  td.append(marca(r));
  return td;
}

function linhaDoTcc() {
  const tr = html("tr", null, "tcc");
  tr.append(html("td", "Seu TCC"), html("td", ""), ...PERGUNTAS.map(p => celulaResposta(p.tcc)));
  return tr;
}

function linhaDoArtigo(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), nome = html("td"), b = html("button", n.curto);
  b.title = n.titulo;
  nome.append(b);
  tr.append(nome, html("td", classificacao(n)?.tipo || "nada", "s"), ...PERGUNTAS.map(p => celulaResposta(resposta(n, p.id))));
  tr.onclick = () => seleciona(n.id);
  return tr;
}
