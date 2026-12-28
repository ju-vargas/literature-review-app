const VISTAS = {
  ini: { botao: "#mi", painel: "#capa", abre: montaCapa, atualiza: atualizaCapa },
  art: { botao: "#ma", painel: "#lista", abre: montaLista, atualiza: atualizaLista },
  cit: { botao: "#mc", abre: desenhaGrafo, atualiza: realcaGrafo },
  ref: { botao: "#mr", abre: desenhaGrafo, atualiza: realcaGrafo },
  tem: { botao: "#me", painel: "#tempo", abre: montaTempo, atualiza: atualizaTempo },
  ego: { botao: "#mv", painel: "#egos", abre: montaVizinhancas, atualiza: atualizaVizinhancas },
  mat: { botao: "#mt", painel: "#matriz", abre: montaTabela, atualiza: atualizaTabela },
};
const atualizaVista = () => VISTAS[estado.modo].atualiza();

function seleciona(id) {
  estado.selecionado = estado.selecionado === id ? null : id;
  mostraFicha();
  atualizaVista();
}

function trocaModo(modo) {
  estado.modo = modo;
  for (const [m, vista] of Object.entries(VISTAS)) {
    $(vista.botao).setAttribute("aria-pressed", m === modo);
    if (vista.painel) $(vista.painel).hidden = m !== modo;
  }
  $("#titulo").textContent = $(VISTAS[modo].botao).textContent;
  const semFiltros = modo === "ini";
  $("#q").hidden = $("#la").hidden = $("#temas").hidden = $("#explica").hidden = semFiltros;
  $("#lm").hidden = modo !== "ref";
  $("#lt").hidden = modo !== "tem";
  $("#lg").hidden = !!VISTAS[modo].painel;
  $("#nota").textContent = "";
  escondeDica();
  mostraAcoes(); // antes de abrir: os botoes mudam a altura que sobra para o desenho
  VISTAS[modo].abre();
  mostraFicha();
}

function botaoGrupo(grupo) {
  const b = html("button"), icone = svg("svg", { width: 18, height: 18, viewBox: "-9 -9 18 18" });
  b.setAttribute("aria-pressed", true);
  icone.append(simbolo(grupo, 6));
  b.append(icone, grupo.nome);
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
  temas: "Assunto: do que cada artigo trata. O Claude separou lendo títulos e resumos.",
  linhas: "Fontes em comum: artigos que citam as mesmas referências, mesmo que tratem de assuntos diferentes. É um cálculo, sem IA, e a divisão é aproximada.",
};

function mostraLegenda() {
  $("#temas").replaceChildren(...GRUPOS[estado.cores].map(botaoGrupo));
  $("#explica").textContent = EXPLICA[estado.cores];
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
  const { modo, cores, selecionado, duvida, mostrando } = estado, separar = $("#separar").checked;
  sessionStorage.setItem("estado", JSON.stringify({ modo, cores, separar, duvida, mostrando, artigo: selecionado == null ? null : chave(nos[selecionado]),
    paraBaixar: [...estado.paraBaixar].map(id => chave(nos[id])) }));
}

function retomaEstado() {
  const { modo, cores, artigo, separar = true, paraBaixar = [], duvida = "", mostrando = "novos" } = JSON.parse(sessionStorage.getItem("estado") || "{}");
  $("#separar").checked = separar;
  if (modo in VISTAS) estado.modo = modo;
  if (cores in GRUPOS) estado.cores = cores;
  estado.duvida = duvida;
  estado.mostrando = mostrando === "ultima" ? pesquisas[0]?.quando : mostrando;
  estado.selecionado = artigoDaChave.get(artigo)?.id ?? null;
  estado.paraBaixar = new Set(paraBaixar.filter(c => artigoDaChave.has(c)).map(c => artigoDaChave.get(c).id));
}

/** Depois de uma pergunta ou pesquisa, a pagina recarregada para no resultado. */
function rolaAteOResultado() {
  const onde = sessionStorage.getItem("rolarPara");
  sessionStorage.removeItem("rolarPara");
  if (onde) $("#" + onde).scrollIntoView();
}

retomaEstado();
addEventListener("pagehide", guardaEstado);
mostraLegenda();
$("#cores").value = estado.cores; // o navegador pode lembrar a escolha anterior ao recarregar
$("#vm").textContent = $("#min").value;
$("#todas").onchange = atualizaVista;
$("#separar").onchange = desenhaGrafo;
$("#cores").onchange = () => trocaCores($("#cores").value);
for (const m in VISTAS) $(VISTAS[m].botao).onclick = () => trocaModo(m);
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
