const MAIS_PROXIMOS = 8;

// nestas vistas o indice repetiria a propria lista: a ficha so abre com um artigo escolhido
const COM_INDICE = ["cit", "ref", "tem", "ego"];

function arrumaFicha() {
  const fechada = estado.modo !== "lei" && estado.selecionado == null && !COM_INDICE.includes(estado.modo);
  if (document.body.classList.contains("sem-ficha") === fechada) return;
  document.body.classList.toggle("sem-ficha", fechada);
  aplicaSalvas();
}

function mostraFicha() {
  arrumaFicha();
  const ficha = $("#ficha");
  if (estado.modo === "lei") return mostraPainelDoLeitor(ficha);
  ficha.replaceChildren();
  ficha.scrollTop = 0;
  if (estado.selecionado != null) mostraArtigo(ficha, nos[estado.selecionado]);
  else if (estado.modo === "tem") mostraCaminho(ficha);
  else mostraIndice(ficha);
}

function mostraIndice(ficha) {
  ficha.append(html("h2", `${nos.length} artigos`), html("p", "Clique em um artigo para abrir a ficha.", "s"));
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
  const voltar = html("button", COM_INDICE.includes(estado.modo) ? "Voltar" : "Fechar ficha", "discreto fecha"), marcadores = html("p", null, "marcadores");
  marcadores.append(controleDeMarca(n, "fora"), controleDeMarca(n, "lido"), controleDeMarca(n, "essencial"), controleDeMarca(n, "fichado"));
  voltar.onclick = () => seleciona(n.id);
  ficha.append(voltar, html("h2", n.titulo), html("p", n.autores.join(", "), "dado"),
    html("p", `${n.veiculo || "Veículo não informado"}, ${n.ano ?? "sem ano"}`, "dado"),
    html("p", `Assunto: ${grupoDe(n, "temas").nome}. Citado ${plural(n.citado, "vez", "vezes")} no total.`, "s"),
    html("p", `Grupo por fontes em comum: ${grupoDe(n, "linhas").nome}.`, "s"), links(n), marcadores, ...(foraDeUso(n) ? [motivoDeSair(n)] : []),
    ...(n.outros_dois ? [html("p", `Reúne também o preprint ${n.outros_dois.join(", ")}.`, "s")] : []),
    ...avisoDeRedundancia(n), html("h3", "Resumo"), html("p", n.resumo || "As bases abertas não trazem o resumo deste artigo.", n.resumo ? "" : "s"));
  mostraPerguntas(ficha, n);
  listaArtigos(ficha, "Cita, nesta pesquisa", citacoes.filter(e => e.de === n.id).map(e => ({ id: e.para, depois: fraseDaCitacao(e.de, e.para) })));
  listaArtigos(ficha, "Citado por, nesta pesquisa", citacoes.filter(e => e.para === n.id).map(e => ({ id: e.de, depois: fraseDaCitacao(e.de, e.para) })));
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
  if (n.pdf) p.append(botao("Ler o PDF", "", () => abreLeitor(chave(n))), " ");
  p.append(seloDoTexto(n));
  return p;
}

/** O que ja foi lido por inteiro nao gasta de novo; para refazer, apaga-se o arquivo salvo. */
function mostraBotaoDoTexto(ficha, n) {
  if (!n.doi || PERGUNTAS.every(p => classificacao(n)?.respostas[p.id]?.tipo === "completo")) return;
  const b = botao(ACOES.texto.nome, "usa-claude", () => confirma("texto", n));
  b.append(" ", html("span", "Claude", "selo"));
  b.disabled = !podeAgir();
  if (!temServidor) b.title = "Para usar, rode python3 -m mapa abrir.";
  ficha.append(b);
}

function mostraPerguntas(ficha, n) {
  const c = classificacao(n);
  if (!PERGUNTAS.length) return;
  ficha.append(html("h3", "Perguntas da matriz"));
  if (!c) {
    ficha.append(html("p", n.resumo ? "Ainda sem respostas. Use \"Preencher a matriz\", na Matriz." : "Sem respostas: as bases não trazem o resumo.", "s"));
    mostraBotaoDoTexto(ficha, n);
    return;
  }
  ficha.append(html("p", `Respondido por IA (${c.modelo}) lendo ${c.tipo === "completo" ? "o texto completo" : "só o resumo"}. Confira o trecho antes de citar.`, "s"));
  PERGUNTAS.forEach(({ id, nome }) => {
    const r = c.respostas[id], linha = html("p", null, "pergunta-da-ficha");
    linha.append(html("b", nome), pilula(r ? VEREDITO[r.resposta] : "Sem resposta", r?.resposta === "sim" ? "bom" : "neutro"));
    if (!r) {
      ficha.append(linha);
      return;
    }
    if (r.tipo !== c.tipo) linha.append(html("span", " (lido só no resumo)", "s"));
    ficha.append(linha, html("p", r.justificativa, "s"));
    if (r.trecho) ficha.append(html("blockquote", r.trecho));
    if (naoPassou(n, id))
      ficha.append(html("p", "Atenção: esta resposta não passou na conferência do trecho.", "erro"));
  });
  mostraBotaoDoTexto(ficha, n);
}

function listaArtigos(ficha, titulo, itens, descricao = []) {
  ficha.append(html("h3", `${titulo} (${itens.length})`), ...descricao);
  if (!itens.length) {
    ficha.append(html("p", "Nenhum.", "s"));
    return;
  }
  const ul = html("ul");
  itens.forEach(({ id, extra = "", dica, antes, depois = [] }) => {
    const li = html("li"), b = html("button", null, foraDeUso(nos[id]) ? "item fora" : "item");
    b.append(html("b", (antes ? antes + ". " : "") + nos[id].curto + extra), nos[id].titulo);
    b.style.setProperty("--cor", grupoDe(nos[id]).cor);
    if (dica) b.title = dica;
    b.onclick = () => { estado.selecionado = null; seleciona(id); };
    li.append(b, ...depois);
    ul.append(li);
  });
  ficha.append(ul);
}
