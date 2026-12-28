const BOTOES_MODO = { cit: "#mc", ref: "#mr", mat: "#mt" };

function atualizaVista() {
  if (estado.modo === "mat") atualizaTabela();
  else realcaGrafo();
}

function seleciona(id) {
  estado.selecionado = estado.selecionado === id ? null : id;
  mostraFicha();
  atualizaVista();
}

function trocaModo(modo) {
  estado.modo = modo;
  for (const m in BOTOES_MODO) $(BOTOES_MODO[m]).setAttribute("aria-pressed", m === modo);
  $("#matriz").hidden = modo !== "mat";
  $("#lm").hidden = modo !== "ref";
  if (modo === "mat") montaTabela();
  else desenhaGrafo();
  mostraFicha();
}

function botaoTema(tema, i) {
  const b = html("button"), icone = svg("svg", { width: 18, height: 18, viewBox: "-9 -9 18 18" });
  b.setAttribute("aria-pressed", true);
  icone.append(svg("path", { d: formaDoTema(i, 6), fill: corDoTema(i) }));
  b.append(icone, nomeTema(tema));
  b.onclick = () => {
    const ocultos = estado.temasOcultos;
    if (!ocultos.delete(tema)) ocultos.add(tema);
    b.setAttribute("aria-pressed", !ocultos.has(tema));
    atualizaVista();
  };
  return b;
}

$("#temas").append(...TEMAS.map(botaoTema));
for (const m in BOTOES_MODO) $(BOTOES_MODO[m]).onclick = () => trocaModo(m);
$("#min").oninput = () => { $("#vm").textContent = $("#min").value; desenhaGrafo(); };
$("#q").oninput = atualizaVista;
let esperaResize;
addEventListener("resize", () => {
  clearTimeout(esperaResize);
  esperaResize = setTimeout(() => { if (estado.modo !== "mat") desenhaGrafo(); }, 150);
});
mostraFicha();
desenhaGrafo();
