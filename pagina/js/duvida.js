const EXPLICA_DUVIDA = {
  perguntar: "Lê os títulos e resumos dos artigos em uso, responde e diz quais deles ler.",
  pesquisar: "Transforma a dúvida em termos de pesquisa e busca cada um nas bases.",
};

function secaoDaDuvida() {
  const secao = html("section"), campo = html("textarea"), acoes = html("div", null, "manutencao"), respostas = html("div");
  campo.id = "duvida";
  campo.rows = 3;
  campo.required = true;
  campo.value = estado.duvida;
  campo.placeholder = "Ex.: qual método exige menos comunicação entre os nós?";
  campo.setAttribute("aria-label", "Sua dúvida");
  campo.oninput = () => { estado.duvida = campo.value; };
  acoes.id = "acoes-duvida";
  respostas.id = "respostas";
  secao.append(html("h3", "Qual é a sua dúvida?"), campo, acoes, respostas);
  return secao;
}

function atualizaDuvida() {
  if (situacao.limites) $("#duvida").maxLength = situacao.limites.pergunta;
  $("#acoes-duvida").replaceChildren(...Object.entries(EXPLICA_DUVIDA).map(([acao, explica]) => {
    const item = html("div"), b = botaoDaAcao(acao);
    b.onclick = () => {
      const texto = $("#duvida").value.trim();
      $("#duvida").setCustomValidity(texto ? "" : "Escreva a sua dúvida.");
      if ($("#duvida").reportValidity()) confirma(acao, { texto });
    };
    item.append(b, html("p", explica, "s"));
    return item;
  }));
  $("#respostas").replaceChildren(...respostasNaCapa());
}
