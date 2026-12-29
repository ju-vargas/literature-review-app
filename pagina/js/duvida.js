const EXPLICA_DUVIDA = {
  perguntar: "Lê os títulos e resumos dos artigos em uso, responde e diz quais deles ler.",
  consultar: "Procura no texto completo dos artigos e responde com os trechos exatos.",
  consultarLidos: "Procura no texto completo só dos artigos que você já leu ou fichou e responde com os trechos exatos.",
  sugerir: "Transforma a dúvida em termos de pesquisa, que você aprova antes da busca.",
};

function secaoDaDuvida() {
  const secao = html("section"), campo = html("textarea"), acoes = html("div", null, "pe-da-pergunta"), caixa = html("div", null, "caixa-da-pergunta");
  campo.id = "duvida";
  campo.rows = 3;
  campo.required = true;
  campo.value = estado.duvida;
  campo.placeholder = "Ex.: qual método exige menos comunicação entre os nós?";
  campo.setAttribute("aria-label", "Sua dúvida");
  campo.oninput = () => { estado.duvida = campo.value; };
  acoes.id = "acoes-duvida";
  caixa.append(modosDaDuvida(), campo, acoes);
  secao.append(html("h3", "Qual é a sua dúvida?"), caixa);
  secao.id = "pergunta";
  return secao;
}

function modosDaDuvida() {
  const modos = html("div", null, "modos");
  modos.setAttribute("role", "radiogroup");
  modos.setAttribute("aria-label", "O que fazer com a dúvida");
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
  enviar.replaceChildren("Enviar ", html("span", "Claude", "selo"));
  enviar.setAttribute("aria-label", `${ACOES[acao].nome}, usando o Claude`);
  enviar.onclick = () => {
    const texto = $("#duvida").value.trim();
    $("#duvida").setCustomValidity(texto ? "" : "Escreva a sua dúvida.");
    if ($("#duvida").reportValidity()) confirma(acao, { texto });
  };
  const impede = podeAgir() && enviar.disabled ? ACOES[acao].nada : "";
  $("#acoes-duvida").replaceChildren(html("p", impede || EXPLICA_DUVIDA[acao] + (quantos ? ` ${plural(quantos, "artigo", "artigos")}.` : ""), "s"), enviar);
}

function atualizaDuvida() {
  if (situacao.limites) $("#duvida").maxLength = situacao.limites.pergunta;
  atualizaAcaoDaDuvida();
  $("#respostas").replaceChildren(...respostasNaCapa());
}
