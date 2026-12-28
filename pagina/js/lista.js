const OPCOES_USO = [["", "todos"], ["sim", "em uso"], ["nao", "fora de uso"]];
const OPCOES_LEITURA = [["", "todos"], ["sim", "já lidos"], ["nao", "por ler"]];

function montaLista() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr"), csv = html("th");
  const todos = caixaDeMarcar("CSV", "Marcar para o CSV todos os que estão aparecendo", marcada => {
    artigosDaLista().forEach(n => poeNoCsv(n, marcada));
    atualizaLista();
    mostraAcoes();
  });
  todos.caixa.id = "marca-todos";
  csv.append(todos.rotulo);
  linha.append(csv, html("th", "Artigo"), html("th", "Ano"), html("th", "Assunto"),
    colunaComFiltro("Uso", "Fora de uso: aparece apagado e não vai ao Claude", OPCOES_USO, estado.filtroUso, valor => { estado.filtroUso = valor; atualizaLista(); }),
    colunaComFiltro("Leitura", "", OPCOES_LEITURA, estado.filtroLeitura, valor => { estado.filtroLeitura = valor; atualizaLista(); }));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#lista").replaceChildren(html("p", "", "s"), tabela);
  atualizaLista();
}

const poeNoCsv = (n, marcada) => estado.paraBaixar[marcada ? "add" : "delete"](n.id);
const passa = (filtro, ligado) => !filtro || (filtro === "sim") === ligado;

function artigosDaLista() {
  const busca = textoBuscado();
  return porAno(nos).filter(n => !estaOculto(n) && casaComBusca(n, busca) && passa(estado.filtroUso, !foraDeUso(n)) && passa(estado.filtroLeitura, jaLido(n)));
}

const porAno = artigos => [...artigos].sort((a, b) => b.ano - a.ano || a.curto.localeCompare(b.curto));

function atualizaLista() {
  const visiveis = artigosDaLista();
  $("#lista > p").textContent = `${visiveis.length} de ${nos.length} artigos. Tire de "Usar" os que não interessam: nada é apagado, `
    + "eles só ficam apagados nas outras vistas e não vão ao Claude.";
  $("#lista tbody").replaceChildren(...visiveis.map(linhaDaLista));
  atualizaMarcaTodos(visiveis);
}

function atualizaMarcaTodos(visiveis) {
  const marcados = visiveis.filter(n => estado.paraBaixar.has(n.id)).length, todos = $("#marca-todos");
  todos.checked = marcados > 0 && marcados === visiveis.length;
  todos.indeterminate = marcados > 0 && marcados < visiveis.length;
}

function linhaDaLista(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), csv = html("td"), nome = html("td"), uso = html("td"), leitura = html("td"), b = html("button", n.titulo);
  nome.append(b, html("div", [n.curto, n.veiculo].filter(Boolean).join(". "), "s"));
  csv.append(caixaDoCsv(n));
  uso.append(controleDeMarca(n, "fora"));
  leitura.append(controleDeMarca(n, "lido"));
  tr.artigo = n;
  tr.classList.toggle("fora", foraDeUso(n));
  tr.append(csv, nome, html("td", n.ano ?? "–"), html("td", grupoDe(n, "temas").nome, "s"), uso, leitura);
  tr.onclick = ev => { if (!ev.target.closest("label,input")) seleciona(n.id); };
  return tr;
}

function caixaDoCsv(n) {
  const { rotulo, caixa } = caixaDeMarcar("", "Pôr no CSV: " + n.curto, marcada => {
    poeNoCsv(n, marcada);
    atualizaMarcaTodos(artigosDaLista());
    mostraAcoes();
  });
  caixa.checked = estado.paraBaixar.has(n.id);
  return rotulo;
}

function apagaForaDeUso() {
  document.querySelectorAll("#lista tbody tr").forEach(tr => tr.classList.toggle("fora", foraDeUso(tr.artigo)));
}

function botaoDoCsv() {
  const marcados = porAno(nos).filter(n => estado.paraBaixar.has(n.id)), b = botao(`Baixar CSV (${marcados.length})`, "sem-claude", () => baixaCsv(marcados));
  b.disabled = !marcados.length;
  b.title = marcados.length ? "Título, citação em LaTeX, BibTeX, assunto, marcas e respostas da matriz." : "Marque na coluna CSV os artigos que quer baixar.";
  return b;
}
