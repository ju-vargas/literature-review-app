// anotacoes.js, na pasta do projeto, so existe depois do primeiro grifo ou grupo
let anotacoes = typeof ANOTACOES === "undefined" ? { itens: [], grupos: [], ligacoes: [] } : ANOTACOES;
const CORES_DO_GRIFO = { amarelo: "Amarelo", laranja: "Laranja", rosa: "Rosa", lilas: "Lilás", azul: "Azul" };
const NOVO_GRUPO = "+novo", LETRAS_NO_SELO = 60;

const itemDaAnotacao = id => anotacoes.itens.find(i => i.id === id);
const itensDoGrupo = grupo => anotacoes.itens.filter(i => i.grupo === grupo);
const encurta = (texto, letras = LETRAS_NO_SELO) => texto.length > letras ? texto.slice(0, letras).trimEnd() + "…" : texto;

/** O preprint pode ter virado publicacao, e o artigo sem DOI pode ter ganhado um. */
function artigoDaAnotacao(c) {
  return artigoDaChave.get(c) || nos.find(n => n.outros_dois?.includes(c) || "t:" + n.titulo === c);
}
const respostasDe = id => anotacoes.itens.filter(i => i.resposta_de === id);
const itensDoArtigo = n => anotacoes.itens.filter(i => artigoDaAnotacao(i.artigo) === n);

const avisaQueNaoGuardou = mensagem => abreDialogo("Não foi possível guardar", [html("p", mensagem)]);

/** Devolve se deu certo. O erro aparece em uma janela, a menos que quem chamou o mostre. */
async function mudaAnotacoes(acao, dados, aoFalhar = avisaQueNaoGuardou) {
  try {
    anotacoes = await pede("anotacoes", { acao, dados: JSON.stringify(dados) });
  } catch (e) {
    aoFalhar(e.message);
    return false;
  }
  if (!anotacoes.grupos.some(g => g.id === estado.grupoDoTrecho)) estado.grupoDoTrecho = "";
  if (estado.modo === "tre") montaTrechos();
  if (estado.modo === "lei") atualizaAnotacoesDoLeitor();
  return true;
}

function botoesDeCor(atual, aoEscolher) {
  const caixa = bloco("cores-do-grifo", ...Object.entries(CORES_DO_GRIFO).map(([cor, nome]) => {
    const b = botao("", "cor-do-grifo", () => aoEscolher(cor));
    b.style.setProperty("--grifo", `var(--g-${cor})`);
    b.title = nome;
    b.setAttribute("aria-label", nome);
    if (atual) b.setAttribute("aria-pressed", cor === atual);
    return b;
  }));
  caixa.setAttribute("role", "group");
  caixa.setAttribute("aria-label", "Cor do grifo");
  return caixa;
}

/** Lista dos grupos, com a opcao de criar um na hora. */
function escolhaDeGrupo(atual, aoEscolher) {
  const lista = html("select");
  lista.setAttribute("aria-label", "Grupo");
  const opcoes = [["", "Sem grupo"], ...anotacoes.grupos.map(g => [g.id, g.titulo]), [NOVO_GRUPO, "Novo grupo…"]];
  lista.append(...opcoes.map(([valor, nome]) => new Option(nome, valor)));
  lista.value = atual;
  lista.onchange = () => {
    if (lista.value !== NOVO_GRUPO) return aoEscolher(lista.value);
    lista.value = atual;
    abreNovoGrupo(aoEscolher);
  };
  return lista;
}

function pedeTexto(titulo, rotulo, verbo, valor, limite, aoGuardar) {
  const formulario = html("form", null, "formulario"), caixa = html("label", rotulo), campo = html("input"), guardar = html("button", verbo, "principal");
  formulario.id = "formulario";
  campo.value = valor;
  campo.maxLength = limite;
  campo.required = true;
  caixa.append(campo);
  formulario.append(caixa);
  guardar.type = "submit";
  guardar.setAttribute("form", formulario.id);
  formulario.onsubmit = async ev => {
    ev.preventDefault();
    guardar.disabled = true;
    if (await aoGuardar(campo.value)) $("#dialogo").close();
  };
  abreDialogo(titulo, [formulario], [guardar], { fechar: "Cancelar" });
  campo.focus();
  campo.select();
}

function abreNovoGrupo(depois) {
  pedeTexto("Novo grupo", "Título", "Criar", "", situacao.limites?.titulo_do_grupo || 80, async titulo => {
    const guardou = await mudaAnotacoes("criar_grupo", { titulo });
    if (guardou) depois?.(anotacoes.grupos.at(-1).id);
    return guardou;
  });
}

function confirmaExclusao(titulo, texto, acao, id) {
  abreDialogo(titulo, [html("p", texto)], [botao("Excluir", "principal", async () => {
    if (await mudaAnotacoes(acao, { id })) $("#dialogo").close();
  })], { fechar: "Cancelar" });
}

const anotacoesAbertas = new Map(); // id do cartao e o texto ainda nao guardado, para nao se perder quando os cartoes sao refeitos

function mostraAnotacao(id, alvo) {
  montaTrechos();
  const controle = document.querySelector(`#trechos .anotacao[data-id="${id}"] > ${alvo}`);
  controle?.focus({ preventScroll: true });
  controle?.scrollIntoView({ block: "nearest" });
}

function abreAnotacao(id) {
  anotacoesAbertas.set(id, itemDaAnotacao(id).anotacao || "");
  mostraAnotacao(id, ".minha-anotacao textarea");
}

function fechaAnotacao(id) {
  anotacoesAbertas.delete(id);
  mostraAnotacao(id, ":is(.acoes, .minha-anotacao) .anotar");
}

function anotacaoGuardada({ id, anotacao }) {
  const editar = botao("Editar", "discreto anotar", () => abreAnotacao(id));
  editar.setAttribute("aria-label", "Editar a minha anotação");
  return bloco("minha-anotacao", bloco("cabeca", html("span", "Minha anotação"), ...(temServidor ? [editar] : [])), html("p", anotacao));
}

/** Tem as mesmas medidas da anotacao guardada: o texto nao muda de lugar ao editar. */
function campoDaAnotacao({ id }) {
  const formulario = html("form", null, "minha-anotacao escrevendo"), rotulo = html("label"), campo = html("textarea"), erro = html("p", "", "erro"), guardar = html("button", "Guardar", "principal"), cancelar = botao("Cancelar", "", () => fechaAnotacao(id));
  campo.rows = 3;
  campo.placeholder = "O que este trecho diz para a sua pesquisa?";
  campo.maxLength = situacao.limites?.anotacao || 10000;
  campo.value = anotacoesAbertas.get(id);
  campo.oninput = () => anotacoesAbertas.set(id, campo.value);
  campo.onkeydown = ev => {
    if (ev.key !== "Enter" || !(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    formulario.requestSubmit();
  };
  guardar.type = "submit";
  erro.hidden = true;
  erro.setAttribute("role", "alert");
  rotulo.append(bloco("cabeca", html("span", "Minha anotação")), campo);
  formulario.append(rotulo, erro, bloco("pe", html("span", "Ctrl+Enter guarda", "s"), cancelar, guardar));
  const trava = sim => { campo.readOnly = guardar.disabled = cancelar.disabled = sim; };
  formulario.onsubmit = async ev => {
    ev.preventDefault();
    if (guardar.disabled) return;
    trava(true);
    erro.hidden = true;
    if (await mudaAnotacoes("comentar", { id, texto: campo.value }, mensagem => { erro.textContent = mensagem; erro.hidden = false; })) return fechaAnotacao(id);
    trava(false);
  };
  return formulario;
}

/** Cor, grupo e excluir ficam no proprio cartao. A resposta aninhada segue o grupo da citacao. Ligar e anotar, so em Meus trechos. */
function controlesDoItem(item, noLeitor) {
  const { id } = item, cores = item.tipo === "citation" ? [botoesDeCor(item.cor, cor => mudaNoCartao(id, "pintar", { cor }))] : [];
  const grupo = item.resposta_de ? [] : [escolhaDeGrupo(item.grupo, escolhido => mudaNoCartao(id, "mover", { grupo: escolhido }))];
  const excluir = botao("Excluir", "discreto", () => item.anotacao || anotacoesAbertas.get(id)?.trim() ? confirmaExclusao("Excluir trecho", "A sua anotação neste cartão também será apagada.", "excluir", id) : mudaAnotacoes("excluir", { id }));
  return bloco("acoes", ...cores, ...grupo, ...(noLeitor || item.anotacao || anotacoesAbertas.has(id) ? [] : [botao("Anotar", "anotar", () => abreAnotacao(id))]), ...(noLeitor ? [] : [botao("Ligar a outro trecho", "", () => abreLigacao(id))]), excluir);
}

/** Os cartoes sao refeitos a cada mudanca: o foco volta ao mesmo controle, para quem usa o teclado. */
async function mudaNoCartao(id, acao, dados) {
  const controles = () => [...document.querySelectorAll(`.anotacao[data-id="${id}"] :is(button, select)`)], nome = e => e.getAttribute("aria-label") || e.textContent, usado = controles().find(e => e === document.activeElement);
  if (!await mudaAnotacoes(acao, { id, ...dados }) || !usado) return;
  const mesmo = controles().find(e => nome(e) === nome(usado) && !e.disabled) || document.querySelector(`.anotacao[data-id="${id}"]`);
  mesmo?.focus({ preventScroll: true });
  mesmo?.scrollIntoView({ block: "nearest" });
}

function abreLigacao(id) {
  const ligados = new Set([id, ...ligacoesDe(id).map(l => l.outro.id)]), busca = html("input"), rotulo = html("input"), lista = html("ul", null, "para-ligar");
  const campo = (nome, controle, limite) => {
    const caixa = html("label", nome);
    controle.maxLength = limite;
    caixa.append(controle);
    return caixa;
  };
  const mostra = () => {
    const procurado = busca.value.trim().toLowerCase();
    const achados = anotacoes.itens.filter(i => !ligados.has(i.id) && [i.texto, i.pergunta, i.anotacao, artigoDaAnotacao(i.artigo)?.curto, artigoDaAnotacao(i.artigo)?.titulo].join(" ").toLowerCase().includes(procurado));
    lista.replaceChildren(...achados.map(i => {
      const linha = html("li"), b = botao("", "item", async () => {
        if (await mudaAnotacoes("ligar", { origem: id, destino: i.id, rotulo: rotulo.value })) $("#dialogo").close();
      });
      b.style.setProperty("--cor", corDoItem(i));
      b.append(html("b", artigoDaAnotacao(i.artigo)?.curto || "Artigo retirado da pesquisa"), encurta(i.texto, 160));
      linha.append(b);
      return linha;
    }));
    if (!achados.length) lista.append(html("li", "Nenhum outro trecho para ligar.", "s"));
  };
  busca.type = "search";
  busca.oninput = mostra;
  mostra();
  abreDialogo("Ligar a outro trecho", [html("blockquote", encurta(itemDaAnotacao(id).texto, 200)),
    bloco("formulario", campo("Rótulo, se quiser (contradiz, confirma, mesmo método…)", rotulo, situacao.limites?.rotulo || 60), campo("Procurar", busca, 200)), html("p", "Clique no trecho que quer ligar.", "s"), lista], [], { larga: true, fechar: "Cancelar" });
  busca.focus();
}

const corDoItem = item => item.tipo === "citation" ? `var(--g-${item.cor})` : "var(--claude)";
const ligacoesDe = id => anotacoes.ligacoes.filter(l => l.origem === id || l.destino === id).map(l => ({ ...l, outro: itemDaAnotacao(l.origem === id ? l.destino : l.origem) }));

function seloDeLigacao(item, { rotulo, outro }, aoSeguir) {
  const nome = artigoDaAnotacao(outro.artigo)?.curto || "Artigo retirado", selo = html("span", null, "ligacao");
  const ir = botao(`↔ ${rotulo ? rotulo + ": " : ""}${nome}`, "", () => aoSeguir(outro));
  ir.title = encurta(outro.texto, 200);
  ir.style.setProperty("--grifo", corDoItem(outro));
  selo.append(ir);
  if (temServidor) {
    const tirar = botao("×", "", () => mudaAnotacoes("desligar", { origem: item.id, destino: outro.id }));
    tirar.setAttribute("aria-label", `Desfazer a ligação com ${nome}`);
    selo.append(tirar);
  }
  return selo;
}

function textoDoItem(item, aninhado) {
  if (item.tipo === "citation") return [html("blockquote", item.texto)];
  return [html("h4", item.pergunta), ...(item.citado && !aninhado ? [html("blockquote", encurta(item.citado, 240))] : []), ...item.texto.split(/\n+/).map(p => html("p", p))];
}

/** De cima para baixo: de onde veio, o texto, as ligacoes e os controles. O assunto vem do artigo na hora de desenhar. No leitor, o artigo ja esta na tela. Aninhado, o artigo e o trecho estao no cartao da citacao. */
function cartaoDoItem(item, { noLeitor = false, aninhado = false, aoSeguir }) {
  const n = artigoDaAnotacao(item.artigo), cartao = html("li", null, "anotacao"), citacao = item.tipo === "citation";
  cartao.dataset.id = item.id;
  cartao.tabIndex = -1;
  cartao.style.setProperty("--grifo", corDoItem(item));
  const origem = bloco("origem"), alto = bloco("alto", origem);
  if (!noLeitor && !aninhado) {
    origem.append(botaoDaFonte(n ? chave(n) : item.artigo));
    if (n) origem.append(nomeComSimbolo(grupoDe(n, "temas"), "s"));
  }
  // com os botoes de cor no cartao, o nome da cor sobra
  if (noLeitor || !citacao || !temServidor) origem.append(html("span", citacao ? "Grifo " + CORES_DO_GRIFO[item.cor].toLowerCase() : "Resposta do Claude", "s"));
  if (item.ancora && n?.pdf && !aninhado) alto.append(botao(`Ver no PDF, p. ${item.pagina}`, "", () => abreLeitor(chave(n), { item: item.id })));
  cartao.append(alto, bloco("texto", ...textoDoItem(item, aninhado)));
  if (!noLeitor && anotacoesAbertas.has(item.id)) cartao.append(campoDaAnotacao(item));
  else if (item.anotacao && !noLeitor) cartao.append(anotacaoGuardada(item));
  const ligacoes = ligacoesDe(item.id);
  if (ligacoes.length) cartao.append(bloco("ligacoes", ...ligacoes.map(l => seloDeLigacao(item, l, aoSeguir))));
  if (temServidor) cartao.append(controlesDoItem(item, noLeitor));
  return cartao;
}

/** Leva o foco ate o cartao e o destaca por um momento. */
function mostraCartao(lista, id) {
  const cartao = lista.querySelector(`.anotacao[data-id="${id}"]`);
  if (!cartao) return;
  cartao.scrollIntoView({ block: "center", inline: "center" });
  cartao.focus({ preventScroll: true });
  cartao.classList.remove("achada");
  void cartao.offsetWidth; // recomeca a animacao se for o mesmo cartao
  cartao.classList.add("achada");
}
