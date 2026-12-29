// Meus trechos: uma lista so, separada por grupo. A alca do cartao muda a ordem e o grupo
let arrastado = null;

function montaTrechos() {
  const painel = $("#trechos"), { scrollTop: topo } = painel;
  if (!anotacoes.itens.length && !anotacoes.grupos.length) {
    painel.replaceChildren(html("p", "Ainda não há trechos. Clique em Ler o PDF na ficha de um artigo, selecione um texto e escolha uma cor.", "s"));
    return;
  }
  const grupos = [{ id: "", titulo: "Sem grupo" }, ...anotacoes.grupos];
  painel.replaceChildren(bloco("lista-de-trechos", ...grupos.map(parteDoGrupo)));
  painel.scrollTop = topo;
}

function parteDoGrupo(grupo) {
  const parte = html("section", null, "grupo-de-trechos"), itens = itensDoGrupo(grupo.id), cabeca = bloco("cabeca", html("h3", grupo.titulo), html("span", String(itens.length), "selo")), lista = html("ul");
  parte.setAttribute("aria-label", grupo.titulo);
  if (grupo.id && temServidor) {
    const editar = botao("Editar", "discreto", () => abreGrupo(grupo.id));
    editar.setAttribute("aria-label", "Editar o grupo " + grupo.titulo);
    cabeca.append(editar);
  }
  const aoSeguir = outro => mostraCartao($("#trechos"), outro.id);
  lista.append(...itens.filter(item => !item.resposta_de).map(item => {
    const cartao = cartaoDoItem(item, { aoSeguir }), respostas = respostasDe(item.id);
    if (respostas.length) {
      const aninhadas = html("ul", null, "respostas-do-trecho");
      aninhadas.append(...respostas.map(resposta => cartaoDoItem(resposta, { aninhado: true, aoSeguir })));
      cartao.append(aninhadas);
    }
    if (temServidor) cartao.querySelector(".alto").append(alca(cartao, item.id));
    return cartao;
  }));
  parte.append(cabeca, lista);
  if (!itens.length) parte.append(html("p", temServidor ? "Arraste trechos para cá." : "Nenhum trecho.", "s"));
  if (temServidor) recebeArrasto(parte, lista, grupo.id);
  return parte;
}

/** So a alca arrasta, para dar para selecionar e copiar o texto do cartao. */
function alca(cartao, id) {
  const a = html("span", "⠿", "alca");
  a.draggable = true;
  a.title = "Arraste para mudar a ordem ou o grupo";
  a.setAttribute("aria-hidden", true);
  a.ondragstart = ev => {
    arrastado = id;
    ev.dataTransfer.effectAllowed = "move";
    ev.dataTransfer.setData("text/plain", itemDaAnotacao(id).texto);
    ev.dataTransfer.setDragImage(cartao, 20, 20);
    cartao.classList.add("saindo");
  };
  a.ondragend = () => {
    arrastado = null;
    cartao.classList.remove("saindo");
    limpaDestino();
  };
  return a;
}

const limpaDestino = () => document.querySelectorAll(".cai-antes,.cai-no-fim").forEach(e => e.classList.remove("cai-antes", "cai-no-fim"));

function recebeArrasto(parte, lista, grupo) {
  const seguinte = y => [...lista.children].find(c => {
    const { top, height } = c.getBoundingClientRect();
    return y < top + height / 2;
  });
  parte.ondragenter = parte.ondragover = ev => {
    if (!arrastado) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "move";
    limpaDestino();
    const cartao = seguinte(ev.clientY);
    if (cartao) cartao.classList.add("cai-antes");
    else parte.classList.add("cai-no-fim");
  };
  parte.ondragleave = ev => { if (!parte.contains(ev.relatedTarget)) limpaDestino(); };
  parte.ondrop = async ev => {
    if (!arrastado) return;
    ev.preventDefault();
    const id = arrastado, antes = seguinte(ev.clientY)?.dataset.id || "";
    arrastado = null;
    limpaDestino();
    if (antes !== id) await mudaAnotacoes("mover", { id, grupo, antes });
  };
}

function abreGrupo(id) {
  const { grupos } = anotacoes, posicao = grupos.findIndex(g => g.id === id), grupo = grupos[posicao], quantos = itensDoGrupo(id).length;
  const move = async antes => { if (await mudaAnotacoes("mover_grupo", { id, antes })) abreGrupo(id); };
  const subir = botao("Subir", "", () => move(grupos[posicao - 1].id)), descer = botao("Descer", "", () => move(grupos[posicao + 2]?.id || ""));
  subir.disabled = posicao === 0;
  descer.disabled = posicao === grupos.length - 1;
  const renomear = botao("Renomear", "", () => pedeTexto("Renomear grupo", "Título", "Renomear", grupo.titulo, situacao.limites?.titulo_do_grupo || 80, titulo => mudaAnotacoes("renomear_grupo", { id, titulo })));
  const excluir = botao("Excluir grupo", "discreto", () => confirmaExclusao("Excluir grupo", `O grupo "${grupo.titulo}" será apagado.${quantos ? ` ${plural(quantos, "trecho volta", "trechos voltam")} para Sem grupo.` : ""}`, "excluir_grupo", id));
  abreDialogo(grupo.titulo, [html("p", `${plural(quantos, "trecho", "trechos")}. Grupo ${posicao + 1} de ${grupos.length}.`, "s"), bloco("acoes", subir, descer)], [excluir, renomear]);
}

function botaoDoNovoGrupo() {
  const b = botao("Novo grupo", "principal", () => abreNovoGrupo());
  b.disabled = !temServidor;
  return b;
}
