const LINHA_CHEIA = 55, TITULO_CURTO = 70;

function montaProjeto() {
  const resumo = PROJETO.resumo.trim(), painel = $("#projeto"), rolagem = painel.scrollTop;
  const texto = resumo ? resumoEmSecoes(resumo) : html("p", "This project has no summary yet. Write one in Edit project: Claude uses this text when it suggests search terms.", "s");
  painel.replaceChildren(arquivosDoProjeto(), html("h3", "Research summary"), texto);
  painel.scrollTop = rolagem;
}

function arquivosDoProjeto() {
  const cartao = (titulo, ...conteudo) => bloco("cartao-de-acao", html("b", titulo), ...conteudo);
  return bloco("arquivos", cartao("PDF folder", html("p", PROJETO.pasta), html("p", "Put the PDFs you download here, in any subfolder, and use the button. If the article did not come from the search, name the file after its title.", "s"), botaoDaAcao("atualizar")),
    cartao(".bib file", html("p", PROJETO.bib || "None chosen."), html("p", "Keeps your citation keys.", "s")),
    cartao("Backup", html("p", ACOES.copiar.explica, "s"), botaoDaAcao("copiar")));
}

/** So muda a exibicao: o texto guardado, que vai ao Claude, continua como a pessoa escreveu. */
function resumoEmSecoes(resumo) {
  const secoes = leSecoes(resumo), caixa = html("div", null, "resumo-do-projeto");
  caixa.append(...secoes.map(({ titulo, partes }) => {
    const secao = html("section");
    if (titulo) secao.append(html("h4", titulo));
    let lista = null;
    partes.forEach(({ item, texto }) => {
      if (!item) { lista = null; secao.append(html("p", texto)); return; }
      if (!lista) secao.append(lista = html("ul"));
      lista.append(html("li", texto));
    });
    return secao;
  }));
  return caixa;
}

/** Titulo: linha curta, sozinha e sem ponto no fim. As linhas quebradas no meio da frase sao juntadas; as curtas e as recuadas ficam como estao. */
function leSecoes(resumo) {
  const linhas = resumo.split(/\r?\n/).map(l => l.replaceAll("\t", "    ").trimEnd()), secoes = [{ partes: [] }];
  let parte = null;
  linhas.forEach((linha, i) => {
    const texto = linha.trim(), item = /^[-*•]\s+/.test(texto), recuo = linha.length - linha.trimStart().length;
    if (!texto) { parte = null; return; }
    if (!item && !recuo && !linhas[i - 1] && !linhas[i + 1] && texto.length <= TITULO_CURTO && !/[.,;:!?]$/.test(texto)) {
      secoes.push({ titulo: texto, partes: [] });
      parte = null;
    } else if (item || !parte) {
      parte = { item, texto: item ? texto.replace(/^[-*•]\s+/, "") : texto };
      secoes.at(-1).partes.push(parte);
    } else parte.texto += (recuo < 4 && linhas[i - 1].length >= LINHA_CHEIA ? " " : "\n") + texto;
  });
  return secoes.filter(s => s.titulo || s.partes.length);
}

function botaoDeEditarProjeto() {
  const editar = botao("Edit project", "", editaProjeto);
  editar.disabled = !temServidor;
  return editar;
}

function editaProjeto() {
  const { nome, resumo, acervo: pdfs, bib } = PROJETO;
  abreFormulario("Edit project", "Save", { nome, resumo, pdfs, bib }, async campos => {
    await pede("projeto", { acao: "editar", ...campos });
    guardaEstado();
    location.reload();
  });
}
