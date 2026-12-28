// pesquisas.js, ao lado do index, so existe depois da primeira pesquisa a partir de uma duvida
const pesquisas = typeof PESQUISAS === "undefined" ? [] : PESQUISAS;
const BASES = "OpenAlex, Crossref e arXiv";
let digitada = null; // a ultima busca digitada: { termo, artigos, avisos }

async function buscaTermo(termo) {
  digitada = { termo, ...await pede("buscar?termo=" + encodeURIComponent(termo)) };
  situacao = await pede("estado");
  estado.mostrando = "busca";
}

function formularioDaBusca(tenta) {
  const form = html("form", null, "linha-busca"), campo = html("input");
  campo.type = "search";
  campo.required = true;
  campo.placeholder = "Assunto, título ou autor, de preferência em inglês";
  campo.setAttribute("aria-label", "O que buscar nas bases");
  form.append(campo, html("button", "Buscar nas bases", "sem-claude"));
  form.onsubmit = ev => {
    ev.preventDefault();
    tenta(() => buscaTermo(campo.value.trim()));
  };
  return form;
}

function termosPesquisados(tenta) {
  const { termos } = situacao.buscas;
  if (!termos.length) return [];
  const lista = html("div", null, "termos");
  lista.append(...termos.map(({ termo, origem }) => {
    const item = html("span", null, "termo"), repetir = botao(termo, "", () => tenta(() => buscaTermo(termo)));
    const tirar = botao("×", "", () => tenta(async () => { situacao = await pede("esquecer", { termo }); }));
    repetir.title = "Buscar de novo";
    tirar.setAttribute("aria-label", "Tirar da lista: " + termo);
    item.append(repetir, ...(origem === "claude" ? [html("span", "sugerido", "selo")] : []), tirar);
    return item;
  }));
  return [html("h4", "Termos pesquisados"), html("p", "Clique em um termo para buscar de novo. \"Sugerido\": criado pelo Claude a partir de uma dúvida.", "s"), lista,
    botaoDaAcao("novidades"), html("p", ACOES.novidades.explica, "s")];
}

function fontesDeResultados() {
  const { novos, hoje } = situacao.buscas;
  return [
    ...(novos.length ? [{ id: "novos", nome: `${hoje ? "Novos de hoje" : "Novos da última busca"} (${novos.length})`, artigos: novos }] : []),
    ...(digitada ? [{ id: "busca", nome: `Busca: ${digitada.termo} (${digitada.artigos.length})`, artigos: digitada.artigos, avisos: digitada.avisos }] : []),
    ...pesquisas.map(p => ({ id: p.quando, nome: `Dúvida: ${p.duvida}`, artigos: p.artigos, avisos: p.avisos, pesquisa: p })),
  ];
}

function resultadosDaBusca(tenta) {
  const fontes = fontesDeResultados(), atual = fontes.find(f => f.id === estado.mostrando) || fontes[0];
  if (!atual) return [];
  const escolha = html("div", null, "fontes-resultado");
  escolha.append(...fontes.map(f => {
    const b = botao(f.nome, "", () => { estado.mostrando = f.id; atualizaCapa(); });
    b.title = f.nome;
    b.setAttribute("aria-pressed", f === atual);
    return b;
  }));
  return [html("h4", "Artigos encontrados"), escolha, ...(atual.pesquisa ? [resumoDaPesquisa(atual.pesquisa)] : []),
    ...(atual.avisos?.length ? [html("p", "Buscas incompletas. " + atual.avisos.join("; ") + ".", "erro")] : []), ...listaAchados(atual, tenta)];
}

function resumoDaPesquisa({ duvida, quando, modelo, termos, artigos }) {
  const caixa = html("div", null, "pesquisa"), lista = html("ul");
  lista.append(...termos.map(t => {
    const item = html("li");
    item.append(html("b", t.termo), ` ${t.motivo} `, html("span", t.achados == null ? "" : `${plural(t.achados, "achado", "achados")}, ${t.na_pesquisa} já na sua pesquisa.`, "s"));
    return item;
  }));
  caixa.append(html("p", duvida), html("p", `${quando.slice(0, 16)}. Termos criados pelo Claude (${modelo}) e buscados na ${BASES}:`, "s"), lista,
    html("p", `${plural(artigos.length, "artigo", "artigos")} fora da sua pesquisa. Primeiro, os encontrados por mais termos.`, "s"));
  return caixa;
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

function listaAchados({ id, artigos }, tenta) {
  if (!artigos.length) return [html("p", "Nada encontrado. Tente outras palavras.")];
  const dois = new Set([...nos.map(n => n.doi), ...situacao.incluidos.map(i => i.doi)]);
  const novos = new Set(situacao.buscas.novos.map(a => a.doi));
  return artigos.map(a => {
    const linha = html("div", null, "achado"), texto = html("div"), tem = a.doi && dois.has(a.doi);
    const autores = a.autores.slice(0, 3).join(", ") + (a.autores.length > 3 ? " e outros" : "");
    const titulo = html("b", a.titulo);
    if (id !== "novos" && novos.has(a.doi)) titulo.append(" ", html("span", "novo", "selo"));
    texto.append(titulo, html("div", [autores, a.veiculo, a.ano, a.citado != null && `citado ${plural(a.citado, "vez", "vezes")}`].filter(Boolean).join(". "), "s"),
      html("div", `Em: ${a.bases.join(", ")}.` + (a.termos ? ` Termos: ${a.termos.join("; ")}.` : ""), "s"));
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
