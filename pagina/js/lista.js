const OPCOES_USO = [["", "todos"], ["sim", "em uso"], ["nao", "fora de uso"]];
const OPCOES_LEITURA = [["", "todos"], ["sim", "já lidos"], ["nao", "por ler"], ["essencial", "essenciais"], ["fichado", "fichados"]];
const OPCOES_TEXTO = [["", "todos"], ["md", ".md"], ["pdf", "só PDF"], ["falta", "falta buscar"]];

function montaLista() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr"), csv = html("th");
  const todos = caixaDeMarcar("CSV", "Marcar para o CSV todos os que estão aparecendo", marcada => {
    artigosDaLista().forEach(n => poeNoCsv(n, marcada));
    atualizaLista();
    mostraAcoes();
  });
  todos.caixa.id = "marca-todos";
  csv.append(todos.rotulo);
  linha.append(csv, html("th", "Artigo"), html("th", "Assunto"),
    colunaComFiltro("Texto", "O que há na pasta do projeto", OPCOES_TEXTO, estado.filtroTexto, valor => { estado.filtroTexto = valor; atualizaLista(); }),
    colunaComFiltro("Uso", "Tire de Usar os que não interessam: nada é excluído, eles só aparecem apagados e não vão ao Claude.", OPCOES_USO, estado.filtroUso, valor => { estado.filtroUso = valor; atualizaLista(); }),
    colunaComFiltro("Leitura", "", OPCOES_LEITURA, estado.filtroLeitura, valor => { estado.filtroLeitura = valor; atualizaLista(); }));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#lista").replaceChildren(html("p", "", "faixa-de-situacao"), tabela);
  atualizaLista();
}

const poeNoCsv = (n, marcada) => estado.paraBaixar[marcada ? "add" : "delete"](n.id);
const passa = (filtro, ligado) => !filtro || (filtro === "sim") === ligado;

const passaNaLeitura = n => ({ essencial, fichado: jaFichado })[estado.filtroLeitura]?.(n) ?? passa(estado.filtroLeitura, jaLido(n));

function artigosDaLista() {
  const busca = textoBuscado();
  return porAno(nos).filter(n => !estaOculto(n) && casaComBusca(n, busca) && passa(estado.filtroUso, !foraDeUso(n)) && passaNaLeitura(n)
    && (!estado.filtroTexto || textoDe(n) === estado.filtroTexto));
}

const porAno = artigos => [...artigos].sort((a, b) => b.ano - a.ano || a.curto.localeCompare(b.curto));

function atualizaLista() {
  const visiveis = artigosDaLista();
  preencheFaixa($("#lista > p"), plural(visiveis.length, "artigo", "artigos"), `de ${nos.length}, dos mais novos aos mais antigos. Os que você tira de "Usar" não vão ao Claude.`);
  $("#lista tbody").replaceChildren(...visiveis.map(linhaDaLista));
  atualizaMarcaTodos(visiveis);
}

function atualizaMarcaTodos(visiveis) {
  const marcados = visiveis.filter(n => estado.paraBaixar.has(n.id)).length, todos = $("#marca-todos");
  todos.checked = marcados > 0 && marcados === visiveis.length;
  todos.indeterminate = marcados > 0 && marcados < visiveis.length;
}

function linhaDaLista(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), csv = html("td"), nome = html("td"), uso = html("td"), texto = html("td"), assunto = html("td"), leitura = html("td"), b = html("button", n.titulo, "titulo-do-artigo");
  nome.append(b, ...dadosDoArtigo(n));
  csv.append(caixaDoCsv(n));
  assunto.append(nomeComSimbolo(grupoDe(n, "temas"), "s"));
  uso.append(controleDeMarca(n, "fora"));
  leitura.append(...["lido", "essencial", "fichado"].map(qual => controleDeMarca(n, qual)));
  texto.append(textoDe(n) === "falta" && n.doi ? linkDoDoi(n) : seloDoTexto(n));
  tr.artigo = n;
  tr.classList.toggle("fora", foraDeUso(n));
  tr.append(csv, nome, assunto, texto, uso, leitura);
  tr.onclick = ev => { if (!ev.target.closest("label,input,a")) seleciona(n.id); };
  return tr;
}

function linkDoDoi(n) {
  const a = html("a", "falta buscar");
  a.href = "https://doi.org/" + encodeURI(n.doi);
  a.target = "_blank";
  a.rel = "noopener";
  a.title = "Abre a página do artigo. Ponha o PDF ou o .md na pasta do projeto e use Adicionar PDFs da pasta, em Buscar artigos.";
  return a;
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
  const marcados = porAno(nos).filter(n => estado.paraBaixar.has(n.id)), b = botao(`Baixar CSV (${marcados.length})`, "", () => baixaCsv(marcados));
  b.disabled = !marcados.length;
  b.title = marcados.length ? "Título, citação em LaTeX, BibTeX, assunto, marcas e respostas da matriz." : "Marque na coluna CSV os artigos que quer baixar.";
  return b;
}
