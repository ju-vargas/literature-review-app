const LINHA_CHEIA = 55, TITULO_CURTO = 70;

function montaProjeto() {
  const resumo = PROJETO.resumo.trim(), painel = $("#projeto"), rolagem = painel.scrollTop;
  const texto = resumo ? resumoEmSecoes(resumo) : html("p", "Este projeto ainda não tem resumo. Escreva em Editar projeto: o Claude usa esse texto quando sugere termos de pesquisa.", "s");
  painel.replaceChildren(arquivosDoProjeto(), html("h3", "Resumo da pesquisa"), texto);
  painel.scrollTop = rolagem;
}

function arquivosDoProjeto() {
  const cartao = (titulo, ...conteudo) => bloco("cartao-de-acao", html("b", titulo), ...conteudo);
  return bloco("arquivos", cartao("Pasta dos PDFs", html("p", PROJETO.pasta), html("p", "Ponha aqui os PDFs que baixar, em qualquer subpasta, e use o botão. Se o artigo não veio da busca, dê ao arquivo o nome do título.", "s"), botaoDaAcao("atualizar")),
    cartao("Arquivo .bib", html("p", PROJETO.bib || "Nenhum escolhido."), html("p", "Mantém as suas chaves de citação.", "s")),
    cartao("Cópia de segurança", html("p", ACOES.copiar.explica, "s"), botaoDaAcao("copiar")));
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
  const editar = botao("Editar projeto", "", editaProjeto);
  editar.disabled = !temServidor;
  return editar;
}

function editaProjeto() {
  const { nome, resumo, acervo: pdfs, bib } = PROJETO;
  abreFormulario("Editar projeto", "Guardar", { nome, resumo, pdfs, bib }, async campos => {
    await pede("projeto", { acao: "editar", ...campos });
    guardaEstado();
    location.reload();
  });
}
