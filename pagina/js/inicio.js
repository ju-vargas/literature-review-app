// lei nao fica no menu: abre em Ler o PDF e nas citacoes
const VISTAS = {
  ini: { botao: "#mi", painel: "#capa", abre: montaCapa, atualiza: atualizaCapa },
  pro: { botao: "#mj", painel: "#projeto", abre: montaProjeto, atualiza: () => {} },
  bus: { botao: "#mb", painel: "#busca", abre: montaBusca, atualiza: atualizaBusca },
  pri: { botao: "#mp", painel: "#prisma", abre: montaPrisma, atualiza: () => {} },
  fil: { botao: "#mf", painel: "#fila", abre: montaFila, atualiza: montaFila },
  art: { botao: "#ma", painel: "#lista", abre: montaLista, atualiza: atualizaLista },
  lei: { painel: "#leitor", abre: montaLeitor, atualiza: () => {} },
  tre: { botao: "#mg", painel: "#trechos", abre: montaTrechos, atualiza: () => {} },
  cit: { botao: "#mc", abre: desenhaGrafo, atualiza: realcaGrafo },
  ref: { botao: "#mr", abre: desenhaGrafo, atualiza: realcaGrafo },
  tem: { botao: "#me", painel: "#tempo", abre: montaTempo, atualiza: atualizaTempo },
  ego: { botao: "#mv", painel: "#egos", abre: montaVizinhancas, atualiza: atualizaVizinhancas },
  imp: { botao: "#mo", painel: "#impacto", abre: montaImpacto, atualiza: montaImpacto },
  ten: { botao: "#mn", painel: "#tendencias", abre: montaTendencias, atualiza: () => {} },
  equ: { botao: "#mq", painel: "#equipes", abre: montaEquipes, atualiza: () => {} },
  mat: { botao: "#mt", painel: "#matriz", abre: () => estado.editandoColunas ? montaColunas() : montaTabela(), atualiza: () => estado.editandoColunas ? atualizaColunas() : atualizaTabela() },
};
const GUARDADO = "estado:" + PROJETO.id;
const atualizaVista = () => VISTAS[estado.modo].atualiza();

function seleciona(id) {
  estado.selecionado = estado.selecionado === id ? null : id;
  mostraFicha();
  atualizaVista();
  const escolhido = document.querySelector(".painel:not([hidden]) :is(tr, li).sel"), painel = escolhido?.closest(".painel"), lado = painel?.scrollLeft;
  if (!painel) return;
  escolhido.scrollIntoView({ block: "nearest" }); // a ficha muda a largura da lista
  painel.scrollLeft = lado; // a tabela larga nao anda para o lado
}

function trocaModo(modo) {
  estado.modo = modo;
  if ((leitor.recarregar && modo !== "lei") || (colunasMudaram && !estado.editandoColunas)) {
    guardaEstado();
    location.reload();
    return;
  }
  for (const [m, vista] of Object.entries(VISTAS)) {
    if (vista.botao) $(vista.botao).setAttribute("aria-pressed", m === modo);
    if (vista.painel) $(vista.painel).hidden = m !== modo;
  }
  if (VISTAS[modo].botao) $("#titulo").textContent = $(VISTAS[modo].botao).firstChild.textContent; // sem o selo
  const semFiltros = ["ini", "pro", "bus", "pri", "ten", "equ", "lei", "tre"].includes(modo) || (modo === "mat" && estado.editandoColunas);
  $(".controles").hidden = semFiltros;
  $("#lm").hidden = modo !== "ref";
  $("#lt").hidden = modo !== "tem";
  $("#lg").hidden = !!VISTAS[modo].painel && modo !== "mat";
  $("#nota").textContent = "";
  escondeDica();
  escondeTrecho();
  escondeBarraDoGrifo();
  mostraAviso();
  arrumaFicha(); // antes de abrir: a largura que sobra depende dela
  mostraAcoes(); // antes de abrir: os botoes mudam a altura que sobra para o desenho
  VISTAS[modo].abre();
  mostraFicha();
}

function botaoGrupo(grupo) {
  const b = html("button");
  b.setAttribute("aria-pressed", true);
  b.append(iconeDoGrupo(grupo, 18), grupo.nome);
  b.onclick = () => {
    const ocultos = estado.gruposOcultos;
    if (!ocultos.delete(grupo)) ocultos.add(grupo);
    b.setAttribute("aria-pressed", !ocultos.has(grupo));
    if (separaGrupos()) desenhaGrafo(); // os que ficam ocupam o espaco
    else atualizaVista();
  };
  return b;
}

const EXPLICA = {
  temas: "Topic: what each article is about. Claude sorted them by reading titles and abstracts.",
  linhas: "Shared sources: articles that cite the same references, even if they cover different topics. It is a calculation, without AI, and the division is approximate.",
};

function mostraLegenda() {
  $("#temas").replaceChildren(...GRUPOS[estado.cores].map(botaoGrupo));
  $("#la").title = EXPLICA[estado.cores];
}

function trocaCores(criterio) {
  estado.cores = criterio;
  estado.gruposOcultos.clear();
  mostraLegenda();
  mostraAcoes();
  VISTAS[estado.modo].abre();
  mostraFicha();
}

/** A pagina recarrega quando uma tarefa termina; vista, cores e artigo escolhido voltam como estavam. */
function guardaEstado() {
  const { modo, cores, selecionado, duvida, rascunho, periodo, abas: abertas, modoDaDuvida, leitor: aberto, antesDoLeitor, zoomDoLeitor, explicacao, grupoDoTrecho, editandoColunas, ordemDaTriagem, filtroDaTriagem, ordemDasDecisoes, ordemDaLista, ordemDoImpacto } = estado, separar = $("#separar").checked;
  sessionStorage.setItem(GUARDADO, JSON.stringify({ modo, cores, separar, duvida, rascunho, periodo, abas: abertas, modoDaDuvida, leitor: aberto, antesDoLeitor, zoomDoLeitor, explicacao, grupoDoTrecho, editandoColunas, ordemDaTriagem, filtroDaTriagem, ordemDasDecisoes, ordemDaLista, ordemDoImpacto, dobras: [...estado.dobras], artigo: selecionado == null ? null : chave(nos[selecionado]),
    paraBaixar: [...estado.paraBaixar].map(id => chave(nos[id])), paraComparar: [...estado.paraComparar] }));
}

function retomaEstado() {
  const { modo, cores, artigo, separar = true, paraBaixar = [], paraComparar: escolhidos = [], duvida = "", rascunho = "", periodo = estado.periodo, dobras = [], abas: abertas = {}, modoDaDuvida, leitor: aberto = null, antesDoLeitor = "art", zoomDoLeitor = "page-width", explicacao = null, grupoDoTrecho = "", editandoColunas = false, ordemDaTriagem, filtroDaTriagem, ordemDasDecisoes, ordemDaLista, ordemDoImpacto } = JSON.parse(sessionStorage.getItem(GUARDADO) || "{}");
  $("#separar").checked = separar;
  if (modo in VISTAS) estado.modo = modo;
  if (modo === "lei" && !(temServidor && artigoDaChave.get(aberto?.artigo)?.pdf)) estado.modo = antesDoLeitor in VISTAS ? antesDoLeitor : "art";
  if (cores in GRUPOS) estado.cores = cores;
  estado.duvida = duvida;
  estado.rascunho = rascunho;
  estado.periodo = { ...estado.periodo, ...periodo };
  if (ordemDaTriagem in ORDENS_DA_TRIAGEM) estado.ordemDaTriagem = ordemDaTriagem;
  if (filtroDaTriagem in FILTROS_DA_TRIAGEM) estado.filtroDaTriagem = filtroDaTriagem;
  if (ordemDasDecisoes in ORDENS_DAS_DECISOES) estado.ordemDasDecisoes = ordemDasDecisoes;
  if (ordemDoImpacto in MEDIDAS_DO_IMPACTO) estado.ordemDoImpacto = ordemDoImpacto;
  if (ordemDaLista in ORDENS_DA_LISTA) estado.ordemDaLista = ordemDaLista;
  Object.assign(estado, { leitor: artigoDaChave.has(aberto?.artigo) ? aberto : null, antesDoLeitor, zoomDoLeitor, explicacao, grupoDoTrecho: anotacoes.grupos.some(g => g.id === grupoDoTrecho) ? grupoDoTrecho : "" });
  estado.abas = abertas;
  estado.editandoColunas = editandoColunas && temServidor;
  if (modoDaDuvida in EXPLICA_DUVIDA) estado.modoDaDuvida = modoDaDuvida;
  estado.dobras = new Set(dobras);
  estado.selecionado = artigoDaChave.get(artigo)?.id ?? null;
  estado.paraComparar = new Set(escolhidos);
  estado.paraBaixar = new Set(paraBaixar.filter(c => artigoDaChave.has(c)).map(c => artigoDaChave.get(c).id));
}

/** Depois de uma pergunta ou pesquisa, a pagina recarregada para no resultado. */
function rolaAteOResultado() {
  const onde = sessionStorage.getItem("rolarPara");
  sessionStorage.removeItem("rolarPara");
  if (onde) vaiPara(onde);
}

/** Um passo fechado de Buscar artigos abre antes de rolar ate ele. */
function vaiPara(id) {
  const alvo = $("#" + id), passo = alvo.closest(".passo");
  if (passo) passo.open = true;
  (alvo.classList.contains("grupo") ? alvo : passo || alvo).scrollIntoView();
}

$("#nome-do-projeto").textContent = PROJETO.nome;
document.title = PROJETO.nome + " · Literature Review";
$("#trocar").hidden = !temServidor;
retomaEstado();
preparaLeitor();
addEventListener("pagehide", guardaEstado);
mostraLegenda();
$("#cores").value = estado.cores; // o navegador pode lembrar a escolha anterior ao recarregar
$("#vm").textContent = $("#min").value;
$("#todas").onchange = atualizaVista;
$("#separar").onchange = () => VISTAS[estado.modo].abre();
$("#cores").onchange = () => trocaCores($("#cores").value);
for (const m in VISTAS) if (VISTAS[m].botao) $(VISTAS[m].botao).onclick = () => { estado.editandoColunas = false; trocaModo(m); };
$("#min").oninput = () => { $("#vm").textContent = $("#min").value; desenhaGrafo(); };
$("#q").oninput = atualizaVista;
let esperaResize;
addEventListener("resize", () => {
  clearTimeout(esperaResize);
  esperaResize = setTimeout(() => { if (!VISTAS[estado.modo].painel) desenhaGrafo(); else if (estado.modo === "tem") atualizaTempo(); }, 150);
});
trocaModo(estado.modo);
if (temServidor) {
  consulta().then(rolaAteOResultado);
  addEventListener("focus", () => { if (!rodando() && !$("#dialogo").open) consulta(); });
}
document.fonts.ready.then(() => { if (estado.modo === "tem") atualizaTempo(); });
