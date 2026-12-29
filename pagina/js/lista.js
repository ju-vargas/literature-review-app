const OPCOES_USO = [["", "all"], ["sim", "in use"], ["nao", "not in use"]];
const OPCOES_LEITURA = [["", "all"], ["sim", "read"], ["nao", "to read"], ["essencial", "essential"], ["fichado", "with notes"]];
const OPCOES_TEXTO = [["", "all"], ["md", ".md"], ["pdf", "PDF only"], ["falta", "missing"]];

const SEM_ETIQUETA = "nenhuma";
/** As colunas que filtram: o campo do estado, o nome, a explicacao e as opcoes. */
const FILTROS_DA_LISTA = [
  { campo: "filtroEtiqueta", nome: "Labels", explica: "", opcoes: () => [["", "all"], ...marcas.etiquetas.map(e => [e.id, e.nome]), [SEM_ETIQUETA, "no label"]] },
  { campo: "filtroTexto", nome: "Text", explica: "What is in the project folder", opcoes: () => OPCOES_TEXTO },
  { campo: "filtroUso", nome: "Use", explica: "Uncheck the ones that do not interest you: nothing is deleted, they are just dimmed and are not sent to Claude.", opcoes: () => OPCOES_USO },
  { campo: "filtroLeitura", nome: "Reading", explica: "", opcoes: () => OPCOES_LEITURA },
];

function montaLista() {
  const tabela = html("table"), cabecalho = html("thead"), linha = html("tr"), escolher = html("th", null, "para-escolher");
  const todos = caixaDeMarcar("", "Select every article shown, for the CSV", marcada => {
    artigosDaLista().forEach(n => poeNoCsv(n, marcada));
    atualizaLista();
    mostraAcoes();
  });
  todos.caixa.id = "marca-todos";
  todos.rotulo.title = "Select every article shown, for the CSV";
  escolher.append(todos.rotulo);
  linha.append(escolher, html("th", "Article"), html("th", "Topic"), ...FILTROS_DA_LISTA.map(cabecalhoComFiltro));
  cabecalho.append(linha);
  tabela.append(cabecalho, html("tbody"));
  $("#lista").replaceChildren(html("div", null, "faixa-de-situacao"), tabela);
  atualizaLista();
}

/** O nome da coluna e o proprio filtro: a lista de opcoes fica transparente, por cima dele. */
function cabecalhoComFiltro({ campo, nome, explica }) {
  const th = html("th"), caixa = html("label", nome, "filtro-da-coluna"), lista = html("select");
  caixa.title = explica;
  lista.dataset.campo = campo;
  lista.setAttribute("aria-label", "Filter: " + nome);
  lista.onchange = () => { estado[campo] = lista.value; atualizaLista(); };
  caixa.append(lista);
  th.append(caixa);
  return th;
}

function atualizaFiltros() {
  for (const { campo, opcoes } of FILTROS_DA_LISTA) {
    const lista = $(`#lista select[data-campo=${campo}]`);
    lista.replaceChildren(...opcoes().map(([valor, rotulo]) => new Option(rotulo, valor)));
    lista.value = estado[campo];
    lista.parentElement.classList.toggle("ligado", !!estado[campo]);
  }
}

/** As linhas ficam como estao enquanto a pessoa etiqueta; so um filtro que deixou de existir refaz a lista. */
function atualizaFiltroDeEtiqueta() {
  if (!estado.filtroEtiqueta || estado.filtroEtiqueta === SEM_ETIQUETA || marcas.etiquetas.some(e => e.id === estado.filtroEtiqueta)) return atualizaSituacaoDaLista(artigosDaLista());
  estado.filtroEtiqueta = "";
  atualizaLista();
}

/** Quantos aparecem e, para tirar com um clique, os filtros ligados. */
function atualizaSituacaoDaLista(visiveis) {
  atualizaFiltros();
  const ligados = FILTROS_DA_LISTA.filter(f => estado[f.campo]).map(({ campo, nome, opcoes }) => {
    const rotulo = opcoes().find(([valor]) => valor === estado[campo])[1], b = botao(`${nome}: ${rotulo} ×`, "filtro-ligado", () => { estado[campo] = ""; atualizaLista(); });
    b.setAttribute("aria-label", `Remove the filter ${nome}: ${rotulo}`);
    return b;
  });
  preencheFaixa($("#lista > .faixa-de-situacao"), plural(visiveis.length, "article", "articles"), visiveis.length < nos.length ? `of ${nos.length}, newest first` : "newest first");
  $("#lista > .faixa-de-situacao").append(...ligados);
}

const poeNoCsv = (n, marcada) => estado.paraBaixar[marcada ? "add" : "delete"](n.id);
const passa = (filtro, ligado) => !filtro || (filtro === "sim") === ligado;

const passaNaLeitura = n => ({ essencial, fichado: jaFichado })[estado.filtroLeitura]?.(n) ?? passa(estado.filtroLeitura, jaLido(n));

const passaNaEtiqueta = n => !estado.filtroEtiqueta || (estado.filtroEtiqueta === SEM_ETIQUETA ? !etiquetasDe(n).length : etiquetasDe(n).some(e => e.id === estado.filtroEtiqueta));

function artigosDaLista() {
  const busca = textoBuscado();
  return porAno(nos).filter(n => !estaOculto(n) && casaComBusca(n, busca) && passa(estado.filtroUso, !foraDeUso(n)) && passaNaLeitura(n)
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
  nome.append(b, ...dadosDoArtigo(n));
  csv.append(caixaDoCsv(n));
  assunto.append(nomeComSimbolo(grupoDe(n, "temas"), "s"));
  usar.lastChild.remove(); // o cabecalho ja diz "Use"
  uso.append(usar);
  etiquetas.append(caixaDasEtiquetas(n));
  leitura.append(...["lido", "essencial", "fichado"].map(qual => controleDeMarca(n, qual)));
  texto.append(textoDe(n) === "falta" && n.doi ? linkDoDoi(n) : seloDoTexto(n));
  tr.artigo = n;
  tr.classList.toggle("fora", foraDeUso(n));
  tr.append(csv, nome, assunto, etiquetas, texto, uso, leitura);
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
  const { rotulo, caixa } = caixaDeMarcar("", "Add to CSV: " + n.curto, marcada => {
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
  const marcados = porAno(nos).filter(n => estado.paraBaixar.has(n.id)), b = botao(`Download CSV (${marcados.length})`, "", () => baixaCsv(marcados));
  b.disabled = !marcados.length;
  b.title = marcados.length ? "Title, LaTeX citation, BibTeX, topic, marks and matrix answers." : "Select the articles you want to download, in the first column.";
  return b;
}
