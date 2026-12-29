const EXPLICA_DUVIDA = {
  perguntar: "Reads the titles and abstracts of the articles in use, answers and tells you which ones to read.",
  consultar: "Searches the full text of the articles and answers with the exact excerpts.",
  consultarLidos: "Searches the full text of only the articles you have read or taken notes on and answers with the exact excerpts.",
  sugerir: "Turns your question into search terms, which you approve before the search.",
};

function secaoDaDuvida() {
  const secao = html("section"), campo = html("textarea"), acoes = html("div", null, "pe-da-pergunta"), caixa = html("div", null, "caixa-da-pergunta");
  campo.id = "duvida";
  campo.rows = 3;
  campo.required = true;
  campo.value = estado.duvida;
  campo.placeholder = "E.g.: which method needs the least communication between nodes?";
  campo.setAttribute("aria-label", "Your question");
  campo.oninput = () => { estado.duvida = campo.value; };
  acoes.id = "acoes-duvida";
  caixa.append(modosDaDuvida(), campo, acoes);
  secao.append(html("h3", "What is your question?"), caixa);
  secao.id = "pergunta";
  return secao;
}

function modosDaDuvida() {
  const modos = html("div", null, "modos");
  modos.setAttribute("role", "radiogroup");
  modos.setAttribute("aria-label", "What to do with the question");
  modos.append(...Object.keys(EXPLICA_DUVIDA).map(acao => {
    const rotulo = html("label"), controle = html("input");
    controle.type = "radio";
    controle.name = "modo-da-duvida";
    controle.checked = estado.modoDaDuvida === acao;
    controle.onchange = () => { estado.modoDaDuvida = acao; atualizaAcaoDaDuvida(); };
    rotulo.append(controle, ACOES[acao].nome);
    return rotulo;
  }));
  return modos;
}

/** O nome do modo ja esta marcado em cima, entao o botao so diz "Enviar". */
function atualizaAcaoDaDuvida() {
  const acao = estado.modoDaDuvida, enviar = botaoDaAcao(acao), quantos = ACOES[acao].conta && situacao.previas?.[acao]?.artigos;
  enviar.replaceChildren("Send ", html("span", "Claude", "selo"));
  enviar.setAttribute("aria-label", `${ACOES[acao].nome}, using Claude`);
  enviar.onclick = () => {
    const texto = $("#duvida").value.trim();
    $("#duvida").setCustomValidity(texto ? "" : "Write your question.");
    if ($("#duvida").reportValidity()) confirma(acao, { texto });
  };
  const impede = podeAgir() && enviar.disabled ? ACOES[acao].nada : "";
  $("#acoes-duvida").replaceChildren(html("p", impede || EXPLICA_DUVIDA[acao] + (quantos ? ` ${plural(quantos, "article", "articles")}.` : ""), "s"), enviar);
}

function atualizaDuvida() {
  if (situacao.limites) $("#duvida").maxLength = situacao.limites.pergunta;
  atualizaAcaoDaDuvida();
  $("#respostas").replaceChildren(...respostasNaCapa());
}
