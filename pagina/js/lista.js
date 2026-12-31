const OPCOES_USO = [["", "all"], ["sim", "in use"], ["nao", "not in use"]];
const OPCOES_LEITURA = [["", "all"], ["sim", "read"], ["nao", "to read"], ["essencial", "essential"], ["fichado", "with notes"]];
const OPCOES_TEXTO = [["", "all"], ["md", ".md"], ["pdf", "PDF only"], ["falta", "missing"]];

const SEM_ETIQUETA = "nenhuma";
/** As colunas que filtram: onde fica o valor escolhido, o nome, a explicacao e as opcoes. */
const FILTROS_DA_LISTA = [
  { onde: estado, campo: "filtroEtiqueta", nome: "Labels", explica: "", opcoes: () => [["", "all"], ...marcas.etiquetas.map(e => [e.id, e.nome]), [SEM_ETIQUETA, "no label"]] },
  { onde: estado, campo: "filtroTexto", nome: "Text", explica: "What is in the project folder", opcoes: () => OPCOES_TEXTO },
  { onde: estado, campo: "filtroUso", nome: "Use", explica: "Uncheck the ones that do not interest you: nothing is deleted, they are just dimmed and are not sent to Claude.", opcoes: () => OPCOES_USO },
  { onde: estado, campo: "filtroLeitura", nome: "Reading", explica: "", opcoes: () => OPCOES_LEITURA },
];

function montaLista() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr"), escolher = html("th", null, "para-escolher");
  const todos = caixaDeMarcar("", "Select every article shown, to download", marcada => {
    artigosDaLista().forEach(n => poeNoCsv(n, marcada));
    atualizaLista();
    mostraAcoes();
  });
  todos.caixa.id = "marca-todos";
  todos.rotulo.title = "Select every article shown, to download";
  escolher.append(todos.rotulo);
  linha.append(escolher, html("th", "Article"), html("th", "Topic"), html("th", "Citations"), html("th", "Venue scores"), ...FILTROS_DA_LISTA.map(f => cabecalhoComFiltro(f, atualizaLista)));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#lista").replaceChildren(html("div", null, "faixa-de-situacao"), tabela);
  atualizaLista();
}

/** As linhas ficam como estao enquanto a pessoa etiqueta; so um filtro que deixou de existir refaz a lista. */
function atualizaFiltroDeEtiqueta() {
  if (!estado.filtroEtiqueta || estado.filtroEtiqueta === SEM_ETIQUETA || marcas.etiquetas.some(e => e.id === estado.filtroEtiqueta)) return atualizaSituacaoDaLista(artigosDaLista());
  estado.filtroEtiqueta = "";
  atualizaLista();
}

/** Quantos aparecem e, para tirar com um clique, os filtros ligados. */
function atualizaSituacaoDaLista(visiveis) {
  atualizaFiltros("#lista", FILTROS_DA_LISTA);
  preencheFaixa($("#lista > .faixa-de-situacao"), plural(visiveis.length, "article", "articles"), visiveis.length < nos.length ? `of ${nos.length}` : "");
  $("#lista > .faixa-de-situacao").append(...botoesDosFiltros(FILTROS_DA_LISTA, atualizaLista), escolhaDe("ordem-da-lista", "Sort by", "ordemDaLista", ORDENS_DA_LISTA, atualizaLista), ...(nos.some(n => medida(n) === undefined) ? [botaoDaAcao("metricas")] : []));
}

const poeNoCsv = (n, marcada) => estado.paraBaixar[marcada ? "add" : "delete"](n.id);
const passa = (filtro, ligado) => !filtro || (filtro === "sim") === ligado;

const passaNaLeitura = n => ({ essencial, fichado: jaFichado })[estado.filtroLeitura]?.(n) ?? passa(estado.filtroLeitura, jaLido(n));

const passaNaEtiqueta = n => !estado.filtroEtiqueta || (estado.filtroEtiqueta === SEM_ETIQUETA ? !etiquetasDe(n).length : etiquetasDe(n).some(e => e.id === estado.filtroEtiqueta));

function artigosDaLista() {
  const busca = textoBuscado();
  return ordenaLista(porAno(nos)).filter(n => !estaOculto(n) && casaComBusca(n, busca) && passa(estado.filtroUso, !foraDeUso(n)) && passaNaLeitura(n)
    && passaNaEtiqueta(n) && (!estado.filtroTexto || textoDe(n) === estado.filtroTexto));
}

const porAno = artigos => [...artigos].sort((a, b) => b.ano - a.ano || a.curto.localeCompare(b.curto));

function atualizaLista() {
  const visiveis = artigosDaLista();
  atualizaSituacaoDaLista(visiveis);
  $("#lista tbody").replaceChildren(...visiveis.map(linhaDaLista));
  atualizaMarcaTodos(visiveis);
}

function atualizaMarcaTodos(visiveis) {
  const marcados = visiveis.filter(n => estado.paraBaixar.has(n.id)).length, todos = $("#marca-todos");
  todos.checked = marcados > 0 && marcados === visiveis.length;
  todos.indeterminate = marcados > 0 && marcados < visiveis.length;
}

function linhaDaLista(n) {
  const tr = html("tr", null, n.id === estado.selecionado ? "sel" : ""), csv = html("td"), nome = html("td"), uso = html("td"), texto = html("td"), assunto = html("td"), leitura = html("td"), etiquetas = html("td"), usar = controleDeMarca(n, "fora"), b = html("button", n.titulo, "titulo-do-artigo");
  nome.append(b, ...dadosDoArtigo({ ...n, citado: null })); // as citacoes tem a propria coluna
  csv.append(caixaDoCsv(n));
  assunto.append(nomeComSimbolo(grupoDe(n, "temas"), "s"));
  usar.lastChild.remove(); // o cabecalho ja diz "Use"
  uso.append(usar);
  etiquetas.append(caixaDasEtiquetas(n));
  leitura.append(...["lido", "essencial", "fichado"].map(qual => controleDeMarca(n, qual)));
  texto.append(textoDe(n) === "falta" && n.doi ? linkDoDoi(n) : seloDoTexto(n));
  tr.artigo = n;
  tr.classList.toggle("fora", foraDeUso(n));
  tr.append(csv, nome, assunto, celulaDeCitacoes(n), celulaDoVeiculo(n), etiquetas, texto, uso, leitura);
  tr.onclick = ev => { if (!ev.target.closest("label,input,a,.etiquetar")) seleciona(n.id); };
  return tr;
}

function linkDoDoi(n) {
  const a = html("a", "missing");
  a.href = "https://doi.org/" + encodeURI(n.doi);
  a.target = "_blank";
  a.rel = "noopener";
  a.title = "Opens the article page. Put the PDF or the .md in the project folder and use Add PDFs from the folder, in Search articles.";
  return a;
}

function caixaDoCsv(n) {
  const { rotulo, caixa } = caixaDeMarcar("", "Select to download: " + n.curto, marcada => {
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

function marcadosParaBaixar() {
  return porAno(nos).filter(n => estado.paraBaixar.has(n.id));
}

function botaoDoBib() {
  const comBibtex = marcadosParaBaixar().filter(n => n.latex?.bibtex), b = botao(`Download .bib (${comBibtex.length})`, "", () => baixaBib(comBibtex));
  b.disabled = !comBibtex.length;
  b.title = comBibtex.length ? "One BibTeX entry per article, ready for LaTeX. Articles already in your .bib keep their citation key." : "Select the articles you want to download, in the first column.";
  return b;
}

function botaoDoCsv() {
  const marcados = marcadosParaBaixar(), b = botao(`Download CSV (${marcados.length})`, "", () => baixaCsv(marcados));
  b.disabled = !marcados.length;
  b.title = marcados.length ? "Title, LaTeX citation, BibTeX, topic, marks and matrix answers." : "Select the articles you want to download, in the first column.";
  return b;
}
