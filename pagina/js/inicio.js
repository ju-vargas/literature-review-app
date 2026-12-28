const VISTAS = {
  cit: { botao: "#mc", abre: desenhaGrafo, atualiza: realcaGrafo },
  ref: { botao: "#mr", abre: desenhaGrafo, atualiza: realcaGrafo },
  tem: { botao: "#me", abre: desenhaGrafo, atualiza: realcaGrafo },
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
  $("#lm").hidden = modo !== "ref";
  VISTAS[modo].abre();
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
for (const m in VISTAS) $(VISTAS[m].botao).onclick = () => trocaModo(m);
$("#min").oninput = () => { $("#vm").textContent = $("#min").value; desenhaGrafo(); };
$("#q").oninput = atualizaVista;
let esperaResize;
addEventListener("resize", () => {
  clearTimeout(esperaResize);
  esperaResize = setTimeout(() => { if (!VISTAS[estado.modo].painel) desenhaGrafo(); }, 150);
});
mostraFicha();
desenhaGrafo();
