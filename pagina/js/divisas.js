const PAINEIS = {
  esquerda: { painel: "#lateral", menor: 150, maior: 420, sentido: 1 },
  direita: { painel: "#ficha", menor: 220, maior: 760, sentido: -1 },
};
const MEIO_MINIMO = 420, PASSO_TECLADO = 20;

function larguras() {
  try { return JSON.parse(localStorage.getItem("larguras")) || {}; } catch { return {}; }
}

const larguraDe = lado => $(PAINEIS[lado].painel).getBoundingClientRect().width;

/** Aplica a largura sem espremer o meio da tela. Sem valor, volta ao padrao. */
function aplicaLargura(lado, valor) {
  const { menor, maior } = PAINEIS[lado], outro = larguraDe(lado === "esquerda" ? "direita" : "esquerda");
  const limite = Math.max(menor, Math.min(maior, innerWidth - outro - MEIO_MINIMO));
  if (valor == null) document.body.style.removeProperty("--" + lado);
  else document.body.style.setProperty("--" + lado, Math.round(Math.min(limite, Math.max(menor, valor))) + "px");
  const divisa = $("#divisa-" + lado);
  divisa.setAttribute("aria-valuemin", menor);
  divisa.setAttribute("aria-valuemax", limite);
  divisa.setAttribute("aria-valuenow", Math.round(larguraDe(lado)));
}

function mudaLargura(lado, valor) {
  aplicaLargura(lado, valor);
  localStorage.setItem("larguras", JSON.stringify({ ...larguras(), [lado]: valor == null ? null : Math.round(larguraDe(lado)) }));
  dispatchEvent(new Event("resize")); // o desenho do meio se ajusta
}

for (const lado in PAINEIS) {
  const divisa = $("#divisa-" + lado), { sentido } = PAINEIS[lado];
  let inicio = null;
  const mostraArrasto = ligado => [divisa, document.body].forEach(e => e.classList.toggle("puxando", ligado));
  const solta = () => {
    if (!inicio) return;
    const { moveu } = inicio;
    inicio = null;
    mostraArrasto(false);
    if (moveu) mudaLargura(lado, larguraDe(lado));
  };
  divisa.onpointerdown = ev => {
    divisa.setPointerCapture(ev.pointerId);
    inicio = { x: ev.clientX, largura: larguraDe(lado), moveu: false };
    mostraArrasto(true);
  };
  divisa.onpointermove = ev => {
    if (!inicio || ev.clientX === inicio.x && !inicio.moveu) return;
    inicio.moveu = true;
    aplicaLargura(lado, inicio.largura + sentido * (ev.clientX - inicio.x));
  };
  divisa.onpointerup = divisa.onpointercancel = solta;
  divisa.ondblclick = () => mudaLargura(lado, null);
  divisa.onkeydown = ev => {
    const passo = { ArrowRight: PASSO_TECLADO, ArrowLeft: -PASSO_TECLADO }[ev.key];
    if (!passo) return;
    ev.preventDefault();
    mudaLargura(lado, larguraDe(lado) + sentido * passo);
  };
}

/** O menu fica como a pessoa deixou, tambem depois de recarregar. */
const mostraMenu = aberto => document.body.classList.toggle("sem-menu", !aberto);

function mudaMenu(aberto) {
  mostraMenu(aberto);
  $(aberto ? "#fecha-menu" : "#abre-menu").focus(); // o botao usado some
  localStorage.setItem("menu", aberto ? "aberto" : "fechado");
  dispatchEvent(new Event("resize"));
}

$("#fecha-menu").onclick = () => mudaMenu(false);
$("#abre-menu").onclick = () => mudaMenu(true);
mostraMenu(localStorage.getItem("menu") !== "fechado");

const aplicaSalvas = () => Object.keys(PAINEIS).forEach(lado => aplicaLargura(lado, larguras()[lado]));
aplicaSalvas();
addEventListener("resize", aplicaSalvas); // em janela menor, o meio continua com espaco
