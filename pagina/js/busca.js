let termoBuscado = "", achados = null;

function abreBusca() {
  const campo = html("input"), linha = html("form", null, "linha-busca"), lista = html("div"), aviso = html("p", "", "erro");
  campo.type = "search";
  campo.value = termoBuscado;
  campo.placeholder = "Assunto, título ou autor, de preferência em inglês";
  campo.setAttribute("aria-label", "O que buscar na OpenAlex");
  const buscar = html("button", "Buscar", "sem-claude");
  linha.append(campo, buscar);
  const mostra = () => lista.replaceChildren(...listaIncluidos(tenta), ...listaAchados(tenta));
  const tenta = async acao => {
    aviso.textContent = "";
    try { await acao(); } catch (e) { aviso.textContent = e.message; }
    mostra();
    mostraAcoes();
  };
  linha.onsubmit = async ev => {
    ev.preventDefault();
    termoBuscado = campo.value;
    buscar.disabled = true;
    buscar.textContent = "Buscando...";
    await tenta(async () => { achados = await pede("buscar?termo=" + encodeURIComponent(termoBuscado)); });
    buscar.disabled = false;
    buscar.textContent = "Buscar";
  };
  mostra();
  abreDialogo("Buscar artigos novos", [html("p", "A busca envia só o texto digitado à OpenAlex. Não usa o Claude.", "s"), linha, aviso, lista], [], { larga: true });
  campo.focus();
}

const muda = (rota, doi) => async () => { situacao = await pede(rota, { doi }); };

function listaIncluidos(tenta) {
  const { incluidos } = situacao, faltam = incluidos.filter(i => !i.no_mapa).length;
  if (!incluidos.length) return [];
  const caixa = html("details"), partes = incluidos.map(i => {
    const linha = html("div", null, "achado"), texto = html("div", i.titulo);
    texto.append(html("div", i.no_mapa ? "no mapa, sem PDF" : "ainda fora do mapa", "s"));
    linha.append(texto, botao("Retirar", "", () => tenta(muda("retirar", i.doi))));
    return linha;
  });
  caixa.append(html("summary", `Incluídos pela busca (${incluidos.length})`), ...partes, html("p", "Quem for retirado sai do mapa na próxima atualização dos artigos.", "s"));
  if (!faltam) return [caixa];
  const p = html("p", `${plural(faltam, "artigo incluído espera", "artigos incluídos esperam")} para entrar no mapa. `);
  p.append(botao(ACOES.coletar.nome, "sem-claude", () => roda("coletar")));
  return [p, caixa];
}

function listaAchados(tenta) {
  if (!achados) return [];
  if (!achados.length) return [html("p", "Nada encontrado. Tente outras palavras.")];
  const dois = new Set([...nos.map(n => n.doi), ...situacao.incluidos.map(i => i.doi)]);
  return achados.map(a => {
    const linha = html("div", null, "achado"), texto = html("div"), tem = a.doi && dois.has(a.doi);
    const autores = a.autores.slice(0, 3).join(", ") + (a.autores.length > 3 ? " e outros" : "");
    texto.append(html("b", a.titulo), html("div", [autores, a.veiculo, a.ano, `citado ${plural(a.citado, "vez", "vezes")}`].filter(Boolean).join(". "), "s"));
    const incluir = botao(tem ? "Já na pesquisa" : a.doi ? "Incluir" : "Sem DOI", "sem-claude", () => tenta(muda("incluir", a.doi)));
    incluir.disabled = tem || !a.doi;
    linha.append(texto, incluir);
    if (a.resumo) {
      const resumo = html("details");
      resumo.append(html("summary", "Resumo"), html("p", a.resumo));
      linha.append(resumo);
    }
    return linha;
  });
}
