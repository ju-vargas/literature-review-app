const MAIS_PROXIMOS = 8;

function mostraFicha() {
  const ficha = $("#ficha");
  ficha.replaceChildren();
  ficha.scrollTop = 0;
  if (estado.selecionado != null) mostraArtigo(ficha, nos[estado.selecionado]);
  else if (estado.modo === "tem") mostraCaminho(ficha);
  else mostraIndice(ficha);
}

function mostraIndice(ficha) {
  ficha.append(html("h2", `${nos.length} artigos`), html("p", "Clique em um artigo para abrir a ficha.", "s"));
  if (estado.cores === "temas") ficha.append(html("p", "Temas criados por IA a partir dos títulos e resumos. Suas pastas não entram na divisão.", "s"));
  if (estado.cores === "linhas") ficha.append(html("p", "Cada linha de pesquisa reúne artigos que citam as mesmas fontes. "
    + "Ela mostra quem segue quem, não o assunto, e a divisão é aproximada.", "s"));
  GRUPOS[estado.cores].forEach(g => {
    const artigos = nos.filter(n => g.artigos.has(n.id)).sort((a, b) => b.ano - a.ano);
    listaArtigos(ficha, g.nome, artigos.map(n => ({ id: n.id })), descreveGrupo(g));
  });
}

function descreveGrupo({ artigos, autores = [], referencias = [], explica }) {
  const frases = explica ? [explica] : [];
  if (autores.length) frases.push(`Autores frequentes: ${autores.map(a => `${a.nome} (${a.artigos} de ${artigos.size})`).join(", ")}.`);
  if (referencias.length) frases.push(`Referências típicas: ${referencias.map(r => `${r.titulo} (${r.artigos})`).join("; ")}.`);
  return frases.map(f => html("p", f, "s"));
}

function mostraArtigo(ficha, n) {
  const voltar = html("button", "Voltar à lista");
  voltar.onclick = () => seleciona(n.id);
  ficha.append(voltar, html("p"), html("h2", n.titulo), html("p", n.autores.join(", ")),
    html("p", `${n.veiculo || "Veículo não informado"}, ${n.ano}`, "s"),
    html("p", `Tema: ${grupoDe(n, "temas").nome}. Citado ${n.citado} vezes no total.`, "s"),
    html("p", `Linha de pesquisa: ${grupoDe(n, "linhas").nome}.`, "s"), links(n),
    html("h3", "Resumo"), html("p", n.resumo || "As bases abertas não trazem o resumo deste artigo.", n.resumo ? "" : "s"));
  mostraPerguntas(ficha, classificacao(n));
  listaArtigos(ficha, "Cita, neste acervo", citacoes.filter(e => e.de === n.id).map(e => ({ id: e.para })));
  listaArtigos(ficha, "Citado por, neste acervo", citacoes.filter(e => e.para === n.id).map(e => ({ id: e.de })));
  const proximos = comuns.filter(e => e.de === n.id || e.para === n.id).sort((a, b) => b.peso - a.peso).slice(0, MAIS_PROXIMOS);
  listaArtigos(ficha, "Mais referências em comum", proximos.map(e => (
    { id: e.de === n.id ? e.para : e.de, extra: ` (${e.peso})`, dica: e.titulos.join("\n") })));
}

function links(n) {
  const p = html("p");
  const link = (texto, url) => {
    const a = html("a", texto);
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    p.append(a, " ");
  };
  if (n.doi) link("Página do artigo", "https://doi.org/" + encodeURI(n.doi));
  link("Abrir PDF", n.pdf);
  return p;
}

function mostraPerguntas(ficha, c) {
  ficha.append(html("h3", `As ${PERGUNTAS.length} perguntas`));
  if (!c) {
    ficha.append(html("p", "Não classificado: as bases não trazem o resumo.", "s"));
    return;
  }
  const lido = c.tipo === "completo" ? "o texto completo" : "só o resumo";
  ficha.append(html("p", `Respondido por IA (${c.modelo}) lendo ${lido}. Confira o trecho antes de citar.`, "s"));
  PERGUNTAS.forEach(({ id, nome }) => {
    const r = c.respostas[id], linha = html("p");
    linha.append(marca(r.resposta), " ", html("b", nome));
    ficha.append(linha, html("p", r.justificativa, "s"));
    if (r.trecho) ficha.append(html("blockquote", r.trecho));
    if (c.problemas.some(e => e.startsWith(id + ":")))
      ficha.append(html("p", "Atenção: esta resposta não passou na conferência do trecho."));
  });
}

function listaArtigos(ficha, titulo, itens, descricao = []) {
  ficha.append(html("h3", `${titulo} (${itens.length})`), ...descricao);
  if (!itens.length) {
    ficha.append(html("p", "Nenhum.", "s"));
    return;
  }
  const ul = html("ul");
  itens.forEach(({ id, extra = "", dica }) => {
    const li = html("li"), b = html("button", `${nos[id].curto}${extra}: ${nos[id].titulo}`);
    if (dica) b.title = dica;
    b.onclick = () => { estado.selecionado = null; seleciona(id); };
    li.append(b);
    ul.append(li);
  });
  ficha.append(ul);
}
