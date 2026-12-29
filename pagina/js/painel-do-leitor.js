// Ao lado do PDF: uma pergunta por vez ao Claude, sem historico, e os trechos salvos do artigo
const painelDoLeitor = { raiz: null };

function criaPainelDoLeitor() {
  const campo = html("textarea"), rotulo = html("label", "Your question about this article"), perguntar = botao("Ask", "usa-claude", perguntaNoLeitor);
  campo.id = "duvida-do-leitor";
  campo.rows = 3;
  campo.maxLength = 2000;
  campo.oninput = atualizaBotaoDaDuvida;
  campo.onkeydown = ev => {
    if (ev.key !== "Enter" || !(ev.ctrlKey || ev.metaKey) || perguntar.disabled) return;
    ev.preventDefault();
    perguntaNoLeitor();
  };
  perguntar.append(" ", html("span", "Claude", "selo"));
  rotulo.append(campo);
  const p = Object.assign(painelDoLeitor, { campo, perguntar, trecho: html("div"), envio: html("p", "", "s"), resposta: html("div"), titulo: html("h3"), lista: html("ul") });
  p.resposta.setAttribute("aria-live", "polite");
  p.raiz = bloco("painel-do-leitor", html("h2", "Ask Claude"), p.trecho, rotulo, perguntar, p.envio, p.resposta, p.titulo, p.lista);
}

function mostraPainelDoLeitor(ficha) {
  if (!painelDoLeitor.raiz) criaPainelDoLeitor();
  if (ficha.firstChild !== painelDoLeitor.raiz) ficha.replaceChildren(painelDoLeitor.raiz);
  atualizaPainelDoLeitor();
}

function atualizaBotaoDaDuvida() {
  painelDoLeitor.perguntar.disabled = !podeAgir() || !painelDoLeitor.campo.value.trim();
}

function atualizaPainelDoLeitor() {
  const { raiz, trecho, envio, resposta, titulo, lista } = painelDoLeitor, n = estado.leitor && artigoDaChave.get(estado.leitor.artigo);
  if (!raiz || !n) return;
  const escolhido = leitor.trecho;
  trecho.replaceChildren(...(escolhido ? [bloco("trecho-da-duvida", html("span", "Selected excerpt", "s"), html("blockquote", encurta(escolhido.texto, 400)), bloco("acoes", botao("Remove excerpt", "discreto", soltaTrecho), ...(itemDaAnotacao(escolhido.item) ? [botao("See the card", "discreto", () => mostraCartao(lista, escolhido.item))] : [])))] : []));
  const modelo = situacao.previas?.explicar.modelo;
  envio.textContent = `Sent to Claude${modelo ? ` (${modelo[0].toUpperCase() + modelo.slice(1)}, one call)` : ""}: your question, the article's title and abstract and ${escolhido ? "the selected excerpt, with up to 3 thousand characters of the page around it" : "its text, without the references, up to 60 thousand characters. Select an excerpt in the PDF, or click a highlight, to send less"}. Uses your account's plan.`;
  resposta.replaceChildren(...blocoDaExplicacao(n));
  const itens = itensDoArtigo(n).sort((a, b) => (a.pagina || Infinity) - (b.pagina || Infinity) || (b.ancora?.retangulos[0][3] || 0) - (a.ancora?.retangulos[0][3] || 0));
  titulo.textContent = `Excerpts from this article (${itens.length})`;
  lista.replaceChildren(...itens.map(item => cartaoDoItem(item, { noLeitor: true, aoSeguir: seguinte => abreLeitor(seguinte.artigo, { item: seguinte.id }) })));
  if (!itens.length) lista.append(html("li", "Select text in the PDF and choose a color.", "s"));
  atualizaBotaoDaDuvida();
}

async function perguntaNoLeitor() {
  const pergunta = painelDoLeitor.campo.value.trim(), { trecho } = leitor, { artigo } = estado.leitor;
  try {
    await roda("explicar", { texto: JSON.stringify({ artigo, pergunta, trecho: trecho?.texto || "", entorno: trecho?.entorno || "" }) });
  } catch (e) {
    abreDialogo("Could not ask", [html("p", e.message)]);
    return;
  }
  const ancora = trecho && { ...trecho.trechos[0], texto: trecho.texto };
  estado.explicacao = { tarefa: CHAVE_DA_SESSAO + situacao.tarefa.id, artigo, pergunta, trecho: ancora };
  atualizaPainelDoLeitor();
}

/** A resposta so existe aqui, ate a proxima pergunta. Vale tambem se a pagina recarregou enquanto o Claude lia. */
function recebeExplicacao(tarefa) {
  const e = estado.explicacao;
  if (!e || e.tarefa !== CHAVE_DA_SESSAO + tarefa.id || e.resultado || e.erro) return;
  if (tarefa.estado === "pronta" && tarefa.resultado) e.resultado = tarefa.resultado;
  else e.erro = tarefa.estado === "cancelada" ? "Question canceled." : tarefa.mensagens.at(-1) || "Claude did not answer.";
  if (estado.modo === "lei") atualizaPainelDoLeitor();
}

function blocoDaExplicacao(n) {
  const e = estado.explicacao;
  if (!e || e.artigo !== chave(n)) return [];
  // o programa parou, ou foi reiniciado, antes da resposta
  const perdida = !e.resultado && (semResposta || (!e.tarefa.startsWith(CHAVE_DA_SESSAO) && "The program was restarted before the answer came. Ask again."));
  if (e.erro || perdida) return [html("p", e.erro || perdida, "erro")];
  if (!e.resultado) {
    const cancelar = botao("Cancel", "", async () => {
      cancelar.disabled = true;
      try { await pede("cancelar", {}); } finally { consulta(); }
    });
    return [bloco("espera-do-claude", html("span", null, "bolinha"), "Claude is reading…", cancelar)];
  }
  const { resposta, limites, cortado, modelo } = e.resultado, grupo = escolhaDeGrupo(estado.grupoDoTrecho, id => { estado.grupoDoTrecho = id; atualizaPainelDoLeitor(); });
  const salvar = botao(e.salva ? "Saved" : "Save as note", e.salva ? "" : "principal", async () => {
    salvar.disabled = true;
    e.salva = true;
    if (await mudaAnotacoes("anotar", { artigo: e.artigo, grupo: estado.grupoDoTrecho, texto: resposta, pergunta: e.pergunta, trecho: e.trecho || null })) return;
    e.salva = false;
    atualizaPainelDoLeitor();
  });
  salvar.disabled = !!e.salva;
  // a resposta sobre um grifo salvo fica no grupo dele
  const grifada = e.trecho && itensDoArtigo(n).some(i => i.tipo === "citation" && i.pagina === e.trecho.pagina && String(i.ancora.retangulos) === String(e.trecho.retangulos));
  return [bloco("explicacao", html("h4", e.pergunta), ...(e.trecho ? [html("blockquote", encurta(e.trecho.texto, 160))] : []), ...resposta.split(/\n+/).map(p => html("p", p)), ...(limites ? [html("p", limites, "s")] : []),
    html("p", `Answered by AI (${modelo}).${cortado ? " The article is long, and its end was not read." : ""} Check the PDF before citing.`, "s"), bloco("acoes", ...(e.salva || grifada ? [] : [grupo]), salvar))];
}
