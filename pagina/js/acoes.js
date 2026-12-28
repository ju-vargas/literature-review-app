const RESUMOS = "o título e o resumo de cada um";
/** Tudo o que os botoes fazem. Com "envia", a acao usa o Claude e sempre pede confirmacao. */
const ACOES = {
  perguntar: { nome: "Perguntar aos artigos", envia: `a sua pergunta e, dos artigos, ${RESUMOS}` },
  classificar: { nome: "Preencher a matriz", conta: true, envia: `as perguntas sem resposta e, dos artigos, ${RESUMOS}`, nada: "A matriz está completa." },
  agrupar: { nome: "Separar artigos novos por assunto", conta: true, envia: RESUMOS, nada: "Todos os artigos já foram separados por assunto." },
  reclassificar: { nome: "Refazer respostas antigas", conta: true, envia: `as perguntas das colunas e, dos artigos, ${RESUMOS}`, nada: "Todas as respostas são da versão atual da skill.",
    explica: "Repete as que vieram de outra versão da skill." },
  reagrupar: { nome: "Refazer todos os assuntos", envia: RESUMOS, explica: "Cria outra divisão para todos os artigos. Os assuntos atuais serão substituídos." },
  avaliar: { nome: "Avaliar a skill", conta: true, envia: "resumos abertos e um texto do arXiv", nada: "A versão atual da skill já foi avaliada.",
    explica: "Compara as respostas às seis perguntas iniciais com o gabarito. O resultado aparece nas mensagens." },
  texto: { nome: "Classificar o texto completo", envia: "as perguntas das colunas e o arquivo de texto que você escolher" },
  atualizar: { nome: "Atualizar artigos", explica: "Identifica os PDFs e baixa resumos e referências." },
  coletar: { nome: "Pôr no mapa" },
  copiar: { nome: "Fazer cópia dos dados", explica: "Guarda uma cópia de dados/ fora do projeto." },
};
const INTERVALO = 1000;
const FINAIS = { pronta: "terminou", erro: "terminou com erro", cancelada: "foi cancelada" };
let situacao = { tarefa: null, previas: null, incluidos: [] }, semResposta = "", espera, desenhado = "";

const rodando = () => situacao.tarefa?.estado === "rodando";
const podeAgir = () => !!situacao.previas && !semResposta;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Acoes de cada vista. As de "novas" so aparecem quando ha algo a fazer; as de "mais" ficam no menu. */
const DA_DIVISAO = { novas: ["agrupar"], mais: ["reagrupar"] };
const ACOES_DA_VISTA = { per: { sempre: ["perguntar"] }, mat: { novas: ["classificar"], mais: ["reclassificar", "avaliar"] } };
const pendentes = acao => situacao.previas?.[acao]?.chamadas || 0;

function mostraAcoes() {
  const buscar = botao("Buscar artigos novos", "sem-claude", abreBusca);
  buscar.disabled = !podeAgir();
  $("#acoes-acervo").replaceChildren(buscar, botaoDaAcao("atualizar"), menu("Mais", ["copiar"]));
  const { sempre = [], novas = [], mais = [] } = ACOES_DA_VISTA[estado.modo] || (estado.cores === "temas" ? DA_DIVISAO : {});
  const editar = botao("Editar colunas", "sem-claude", abreColunas);
  editar.disabled = !podeAgir();
  $("#acoes-vista").replaceChildren(...(estado.modo === "mat" ? [editar] : []), ...[...sempre, ...novas.filter(pendentes)].map(botaoDaAcao), ...(mais.length ? [menu("Refazer", mais)] : []));
  $("#mt").replaceChildren("Matriz", ...(pendentes("classificar") ? [html("span", `${pendentes("classificar")} a preencher`, "selo")] : []));
  $("#desligado").textContent = !temServidor ? "Botões desligados: a página foi aberta direto do disco. Para usá-los, rode python3 -m mapa abrir."
    : semResposta || (rodando() ? "Os botões voltam quando a tarefa atual terminar." : "");
}

function menu(nome, acoes) {
  const m = html("details", null, "menu"), itens = html("div");
  itens.append(...acoes.map(acao => {
    const item = html("div");
    item.append(botaoDaAcao(acao), html("p", botaoDaAcao(acao).title, "s"));
    return item;
  }));
  m.append(html("summary", nome), itens);
  return m;
}

addEventListener("click", ev => document.querySelectorAll(".menu[open]").forEach(m => {
  if (!m.contains(ev.target) || ev.target.closest("button")) m.open = false;
}));
addEventListener("keydown", ev => {
  const aberto = ev.key === "Escape" && document.querySelector(".menu[open]");
  if (aberto) { aberto.open = false; aberto.querySelector("summary").focus(); }
});

function botaoDaAcao(acao) {
  const { nome, envia, conta, nada, explica } = ACOES[acao], quantos = situacao.previas?.[acao]?.chamadas;
  const b = botao(nome, envia ? "usa-claude" : "sem-claude", () => envia ? confirma(acao) : roda(acao));
  if (conta && quantos) b.append(` (${situacao.previas[acao].artigos})`);
  if (envia) b.append(" ", html("span", "Claude", "selo"));
  b.disabled = !podeAgir() || (conta && !quantos);
  b.title = conta && quantos === 0 ? nada : explica || "";
  return b;
}

/** Nada vai ao Claude sem passar por aqui. O texto e a pergunta ou o arquivo, quando a acao precisa de um. */
function confirma(acao, { doi, curto } = {}) {
  const { nome, envia, explica } = ACOES[acao], { modelo, artigos, chamadas } = situacao.previas[acao];
  const lista = html("dl"), erro = html("p", "", "erro"), entrada = campoDeEntrada(acao);
  const linhas = [["Modelo", modelo], ["Artigos", acao === "texto" ? curto : artigos], ["Chamadas ao Claude", chamadas], ["O que será enviado", envia + "."]];
  linhas.forEach(([t, d]) => lista.append(html("dt", t), html("dd", d)));
  const enviar = botao("Usar o Claude", "usa-claude", async () => {
    enviar.disabled = true;
    try {
      const texto = entrada ? await entrada.le() : "";
      if (entrada && !texto.trim()) throw new Error(entrada.vazio);
      await roda(acao, { texto, ...(doi && { doi }) });
    } catch (e) {
      erro.textContent = e.message;
      enviar.disabled = false;
    }
  });
  abreDialogo(nome, [...(explica ? [html("p", explica)] : []), ...(entrada ? [entrada.campo] : []), lista,
    html("p", "Gasta o plano da sua conta do Claude Code.", "s"), erro], [enviar], { fechar: "Cancelar" });
  entrada?.campo.querySelector("textarea,input").focus();
}

function campoDeEntrada(acao) {
  if (acao !== "perguntar" && acao !== "texto") return null;
  const campo = html("label", acao === "texto" ? "Arquivo .txt com o texto do artigo " : "Sua pergunta");
  const controle = html(acao === "texto" ? "input" : "textarea");
  if (acao === "texto") { controle.type = "file"; controle.accept = ".txt,text/plain"; }
  else { controle.rows = 4; controle.maxLength = situacao.limites.pergunta; }
  campo.append(controle);
  return { campo, vazio: acao === "texto" ? "Escolha um arquivo que tenha texto." : "Escreva a pergunta.",
    le: async () => acao === "texto" ? await controle.files[0]?.text() ?? "" : controle.value };
}

async function roda(acao, corpo = {}) {
  try {
    situacao = { ...situacao, tarefa: await pede("rodar", { acao, ...corpo }), previas: null };
  } catch (e) {
    if (corpo.texto !== undefined) throw e;
    abreDialogo("Não foi possível começar", [html("p", e.message)]);
    return;
  }
  $("#dialogo").close();
  sessionStorage.removeItem("avisoFechado");
  mostraSituacao();
  acompanha();
}

function acompanha() {
  clearTimeout(espera);
  espera = setTimeout(consulta, INTERVALO);
}

async function consulta() {
  const antes = rodando();
  try {
    situacao = await pede("estado");
    semResposta = "";
  } catch (e) {
    semResposta = e.message;
    situacao.tarefa = null;
  }
  if (antes && situacao.tarefa && !rodando()) return terminou(situacao.tarefa);
  mostraSituacao();
  if (rodando()) acompanha();
}

/** Recarrega para ler os dados novos, mas espera se houver uma janela aberta. */
function terminou({ acao, estado: fim }) {
  if (acao === "perguntar" && fim === "pronta") estado.modo = "per";
  mostraSituacao();
  const recarrega = () => { guardaEstado(); location.reload(); };
  if ($("#dialogo").open) $("#dialogo").addEventListener("close", recarrega, { once: true });
  else recarrega();
}

/** So redesenha quando algo muda: a consulta e a cada segundo, e redesenhar tira o foco e a rolagem de quem esta lendo. */
function mostraSituacao() {
  const { tarefa, previas } = situacao, agora = JSON.stringify([tarefa?.id, tarefa?.estado, previas, semResposta]);
  if (agora === desenhado) {
    if (rodando()) $("#aviso .ultima").textContent = tarefa.mensagens.at(-1) || "";
    return;
  }
  desenhado = agora;
  mostraAcoes();
  mostraAviso();
  ajustaAltura();
  if (estado.selecionado != null) mostraFicha();
}

function mostraAviso() {
  const aviso = $("#aviso"), t = situacao.tarefa;
  aviso.hidden = !t || (!rodando() && sessionStorage.getItem("avisoFechado") === `${CHAVE_DA_SESSAO}${t.id}`);
  if (aviso.hidden) return;
  const { nome } = ACOES[t.acao], mensagens = botao("Ver mensagens", "", () => abreDialogo(nome, [html("pre", situacao.tarefa?.mensagens.join("\n") || "Nenhuma mensagem ainda.")], [], { larga: true }));
  aviso.classList.toggle("claude", t.claude && rodando());
  if (rodando()) {
    const cancelar = botao("Cancelar", "", async () => {
      cancelar.disabled = true;
      try { await pede("cancelar", {}); } finally { consulta(); }
    });
    aviso.replaceChildren(html("span", null, "bolinha"), html("b", t.claude ? "Claude em uso" : "Em andamento, sem usar o Claude"), html("span", nome),
      html("span", t.mensagens.at(-1) || "", "ultima s"), mensagens, cancelar);
    return;
  }
  const fechar = botao("Fechar", "", () => { sessionStorage.setItem("avisoFechado", `${CHAVE_DA_SESSAO}${t.id}`); mostraAviso(); ajustaAltura(); });
  aviso.replaceChildren(html("b", `"${nome}" ${FINAIS[t.estado]}`), html("span", t.estado === "pronta" ? "" : t.mensagens.at(-1) || "", "ultima s"), mensagens, fechar);
}
