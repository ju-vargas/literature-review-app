const RESUMOS = "o título e o resumo de cada um";
/** Tudo o que os botoes fazem. Com "envia", a acao usa o Claude e pede confirmacao. No leitor nao ha janela: o painel ja diz o que vai ser enviado. */
const ACOES = {
  perguntar: { nome: "Perguntar aos meus artigos", envia: `a sua dúvida e, dos artigos em uso, ${RESUMOS}` },
  consultar: { nome: "Perguntar aos textos completos", conta: true, envia: "a sua dúvida e até 24 trechos, de uns 1.200 caracteres cada, tirados do texto dos artigos em uso", nada: "Nenhum artigo tem texto disponível.",
    explica: "A primeira chamada escolhe as palavras a procurar; a busca é feita neste computador; a segunda responde só com os trechos achados." },
  consultarLidos: { nome: "Perguntar só aos que li", conta: true, envia: "a sua dúvida e até 24 trechos, de uns 1.200 caracteres cada, tirados do texto dos artigos que você leu ou fichou", nada: "Nenhum artigo lido ou fichado tem texto disponível." },
  intencoes: { nome: "Ver a intenção das citações", conta: true, envia: "os títulos e até 5 frases do texto em que cada artigo cita outro da pesquisa", nada: "Todas as citações achadas já foram lidas.",
    explica: "Separa em apoio, extensão, crítica ou só contexto. Aparece na ficha de cada artigo." },
  comparar: { nome: "Comparar com o que já li", conta: true, envia: "de cada par, o começo e o fim do texto dos dois artigos, com até 12 mil caracteres de cada um", nada: "Nenhum artigo por ler parece continuar um que você já leu.",
    explica: "Diz se o artigo novo é extensão de um que você já leu e o que muda no método e nos resultados." },
  benchmarks: { nome: "Ver como os artigos são avaliados", conta: true, envia: "de cada artigo, até 6 trechos do texto sobre avaliação, de uns 1.200 caracteres cada, e os nomes já achados", nada: "Todos os artigos com texto já foram lidos.",
    explica: "Lista plataformas (FPGA, GPU, ASIC), cenários de teste e algoritmos de comparação." },
  sugerir: { nome: "Sugerir termos", envia: "o resumo da sua pesquisa (o texto da tela Projeto), a dúvida, se houver, os títulos dos artigos em uso e os termos já cadastrados",
    explica: "O Claude sugere de 3 a 8 termos. Nenhum é buscado antes de você aprovar." },
  separar: { nome: "Separar em grupos", conta: true, envia: `dos artigos que esperam decisão e ainda não têm grupo, ${RESUMOS}`, nada: "Todos os artigos já têm grupo." },
  reseparar: { nome: "Refazer os grupos", conta: true, envia: `dos artigos que esperam decisão, ${RESUMOS}`, nada: "Nenhum artigo espera decisão.", explica: "Cria outra divisão. Os grupos atuais serão substituídos, e as comparações com a sua pesquisa deixam de aparecer nos grupos que mudarem de nome." },
  confrontar: { nome: "Comparar com a minha pesquisa", envia: `o resumo da sua pesquisa (o texto da tela Projeto) e, dos artigos selecionados, ${RESUMOS}`,
    explica: "Mostra o que está perto do que você fez, o que pressiona suas escolhas, ideias para as suas limitações, a tendência que se repete e quais olhar primeiro. Não aceita nem recusa nada." },
  explicar: { nome: "Perguntar sobre o artigo", envia: "a dúvida, o título e o resumo do artigo aberto e o trecho selecionado ou, sem trecho, o texto dele" },
  classificar: { nome: "Preencher a matriz", conta: true, envia: `as perguntas sem resposta e, dos artigos, ${RESUMOS}`, nada: "A matriz está completa." },
  agrupar: { nome: "Separar artigos novos por assunto", conta: true, envia: RESUMOS, nada: "Todos os artigos já foram separados por assunto." },
  reclassificar: { nome: "Refazer respostas antigas", conta: true, envia: `as perguntas das colunas e, dos artigos, ${RESUMOS}`, nada: "Todas as respostas são da versão atual da skill.",
    explica: "Repete as que vieram de outra versão da skill." },
  reagrupar: { nome: "Refazer todos os assuntos", envia: RESUMOS, explica: "Cria outra divisão para todos os artigos. Os assuntos atuais serão substituídos." },
  avaliar: { nome: "Avaliar a skill", conta: true, envia: "resumos abertos e um texto do arXiv", nada: "A versão atual da skill já foi avaliada.",
    explica: "Compara as respostas às seis perguntas iniciais com o gabarito. O resultado aparece nas mensagens." },
  texto: { nome: "Classificar o texto completo", envia: "as perguntas das colunas e o arquivo de texto que você escolher" },
  atualizar: { nome: "Adicionar PDFs da pasta", explica: "Lê a pasta do projeto, reconhece os PDFs novos e baixa o resumo e as referências de cada um. Não usa o Claude." },
  coletar: { nome: "Pôr no mapa", principal: true },
  buscar: { nome: "Buscar termos aprovados", principal: true, explica: "Busca, em todos os anos, os termos que ainda não foram buscados assim ou ficaram sem alguma base. Não usa o Claude." },
  novidades: { nome: "Buscar novidades", explica: "Repete todos os termos aprovados, só entre os artigos dos últimos 12 meses. Não usa o Claude." },
  tendencias: { nome: "Contar trabalhos por ano", explica: "Envia os termos aprovados à OpenAlex. Não usa o Claude." },
  vigiar: { nome: "Buscar novidades dos alertas", explica: "Faz agora a busca semanal dos alertas. Não usa o Claude." },
  copiar: { nome: "Fazer cópia dos dados", explica: "Guarda uma cópia de todos os projetos em outra pasta, sem os PDFs." },
};
const INTERVALO = 1000;
const FINAIS = { pronta: "terminou", erro: "terminou com erro", cancelada: "foi cancelada" };
let situacao = { tarefa: null, previas: null, incluidos: [], termos: [], pendentes: [], recusados: [] }, semResposta = "", espera, desenhado = "";

const rodando = () => situacao.tarefa?.estado === "rodando";
const podeAgir = () => !!situacao.previas && !semResposta;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Acoes de cada vista. As de "novas" so aparecem quando ha algo a fazer; as de "mais" ficam no menu. */
const DA_DIVISAO = { novas: ["agrupar"], mais: ["reagrupar"] };
const ACOES_DA_VISTA = { ini: {}, pro: {}, bus: {}, pri: {}, ten: {}, equ: {}, lei: {}, tre: {}, fil: { novas: ["comparar"] }, cit: { novas: ["intencoes"] }, art: DA_DIVISAO, mat: { novas: ["classificar"], mais: ["reclassificar", "avaliar"] } };
const VISTAS_COM_GRUPO = ["cit", "ref", "tem", "ego"];
const pendentes = acao => situacao.previas?.[acao]?.chamadas || 0;

const aDecidir = () => situacao.pendentes.length + (situacao.versoes?.duvidas.length || 0);

function mostraAcoes() {
  const daVista = ACOES_DA_VISTA[estado.modo] || {}, daDivisao = VISTAS_COM_GRUPO.includes(estado.modo) && estado.cores === "temas" ? DA_DIVISAO : {};
  const novas = [...(daVista.novas || []), ...(daDivisao.novas || [])], mais = [...(daVista.mais || []), ...(daDivisao.mais || [])];
  const editar = botao("Editar colunas", "", abreColunas);
  editar.disabled = !podeAgir();
  $("#acoes-vista").replaceChildren(...(estado.modo === "mat" ? [editar] : estado.modo === "art" ? [botaoDoCsv()] : estado.modo === "pro" ? [botaoDeEditarProjeto()] : estado.modo === "tre" ? [botaoDoNovoGrupo()] : []), ...novas.filter(pendentes).map(botaoDaAcao), ...(mais.length ? [menu("Refazer", mais.filter(a => !situacao.previas || a in situacao.previas))] : []));
  $("#mt").replaceChildren("Matriz", ...(pendentes("classificar") ? [html("span", `${pendentes("classificar")} a preencher`, "selo")] : []));
  $("#mb").replaceChildren("Buscar artigos", ...(aDecidir() ? [html("span", `${aDecidir()} a decidir`, "selo")] : []));
  $("#desligado").textContent = !temServidor ? "Botões desligados: a página foi aberta direto do disco. Para usá-los, rode python3 -m mapa abrir."
    : semResposta || (rodando() ? "Os botões voltam quando a tarefa atual terminar." : "");
}

/** Com uma acao so, vira um botao direto. */
function menu(nome, acoes) {
  if (acoes.length === 1) return botaoDaAcao(acoes[0]);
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
  const { nome, envia, conta, nada, explica, principal } = ACOES[acao], quantos = situacao.previas?.[acao]?.chamadas;
  const b = botao(nome, envia ? "usa-claude" : principal ? "principal" : "", () => envia ? confirma(acao) : roda(acao));
  if (conta && quantos) b.append(` (${situacao.previas[acao].artigos})`);
  if (acao === "atualizar" && situacao.pdfs_novos) b.append(` (${plural(situacao.pdfs_novos, "novo", "novos")})`);
  if (envia) b.append(" ", html("span", "Claude", "selo"));
  b.disabled = !podeAgir() || (conta && !quantos);
  b.title = conta && quantos === 0 ? nada : explica || "";
  return b;
}

/** Fora do leitor, nada vai ao Claude sem passar por aqui. O texto e o que a acao precisa: a duvida ou os artigos escolhidos, que chegam tambem em artigos. */
function confirma(acao, { doi, curto, texto: escrito, artigos: escolhidos, ancora } = {}) {
  const { nome, envia, explica } = ACOES[acao], { modelo, artigos, chamadas } = situacao.previas[acao];
  const erro = html("p", "", "erro"), entrada = acao === "texto" ? campoDeArquivo() : null, quantos = escolhidos?.length ?? artigos;
  erro.setAttribute("role", "alert");
  const gasto = html("dl", null, "gasto");
  [[quantos, quantos === 1 ? "artigo" : "artigos"], [chamadas, chamadas === 1 ? "chamada" : "chamadas"], [modelo[0].toUpperCase() + modelo.slice(1), "modelo"]].forEach(([valor, rotulo]) => {
    const item = html("div");
    item.append(html("dt", rotulo), html("dd", valor));
    gasto.append(item);
  });
  const enviar = botao("Usar o Claude", "usa-claude", async () => {
    enviar.disabled = true;
    try {
      const texto = entrada ? await entrada.le() : escrito || "";
      if (entrada && !texto.trim()) throw new Error(entrada.vazio);
      if (ancora) sessionStorage.setItem("grupoComparado", ancora);
      await roda(acao, { texto, ...(doi && { doi }) });
    } catch (e) {
      erro.textContent = e.message;
      enviar.disabled = false;
    }
  });
  abreDialogo(nome, [...(explica ? [html("p", explica)] : []), ...(curto ? [parteDoPedido("Artigo", curto)] : []), ...(entrada ? [entrada.campo] : []), ...(escrito && !escolhidos ? [parteDoPedido("Dúvida", escrito)] : []),
    gasto, ...(escolhidos ? [listaDeEscolhidos(escolhidos)] : []), parteDoPedido("O que será enviado", envia[0].toUpperCase() + envia.slice(1) + "."),
    html("p", "Gasta o plano da sua conta do Claude Code.", "s"), erro], [enviar], { fechar: "Cancelar", claude: true });
  (entrada?.campo.querySelector("input") || $("#dialogo .pe button")).focus();
}

function parteDoPedido(nome, texto) {
  const parte = html("section");
  parte.append(html("h3", nome), html("p", texto));
  return parte;
}

function listaDeEscolhidos(artigos) {
  const caixa = html("details", null, "escolhidos"), lista = html("ul");
  lista.append(...artigos.map(a => html("li", a.titulo)));
  caixa.append(html("summary", artigos.length === 1 ? "Ver o artigo selecionado" : `Ver os ${artigos.length} artigos selecionados`), lista);
  return caixa;
}

function campoDeArquivo() {
  const campo = html("label", "Arquivo .txt com o texto do artigo "), controle = html("input");
  controle.type = "file";
  controle.accept = ".txt,text/plain";
  campo.append(controle);
  return { campo, vazio: "Escolha um arquivo que tenha texto.", le: async () => await controle.files[0]?.text() ?? "" };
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

/** Se a tarefa acabou de terminar, quem percebe e a consulta seguinte, que recarrega os dados. */
function recebe(nova) {
  situacao = rodando() ? { ...nova, tarefa: situacao.tarefa, previas: null } : nova;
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
  if (situacao.tarefa?.acao === "explicar" && !rodando()) recebeExplicacao(situacao.tarefa);
  if (antes && situacao.tarefa && !rodando()) return terminou(situacao.tarefa);
  mostraSituacao();
  if (rodando()) acompanha();
}

/** Recarrega para ler os dados novos, mas espera se houver uma janela aberta ou um PDF em leitura. */
function terminou({ acao, estado: fim }) {
  if (acao === "explicar" || estado.modo === "lei") {
    leitor.recarregar ||= acao !== "explicar";
    mostraSituacao();
    return;
  }
  let [modo, onde] = { perguntar: ["ini", "respostas"], consultar: ["ini", "respostas"], consultarLidos: ["ini", "respostas"], comparar: ["fil", "fila"], tendencias: ["ten", "tendencias"], benchmarks: ["ten", "tendencias"], sugerir: ["bus", "termos"], ...Object.fromEntries(["buscar", "novidades", "separar", "reseparar", "vigiar"].map(a => [a, ["bus", "candidatos"]])) }[acao] || [];
  if (acao === "confrontar") [modo, onde] = ["bus", sessionStorage.getItem("grupoComparado") || "candidatos"];
  if (acao === "sugerir") estado.abas.termos = "sugeridos";
  if (onde && fim !== "cancelada") {
    trocaModo(modo); // monta a tela antes de mostraSituacao mexer nela
    sessionStorage.setItem("rolarPara", onde);
  }
  mostraSituacao();
  const recarrega = () => { guardaEstado(); location.reload(); };
  if ($("#dialogo").open) $("#dialogo").addEventListener("close", recarrega, { once: true });
  else recarrega();
}

/** So redesenha quando algo muda: a consulta e a cada segundo, e redesenhar tira o foco e a rolagem de quem esta lendo. */
function mostraSituacao() {
  const { tarefa, previas } = situacao, agora = JSON.stringify([tarefa?.id, tarefa?.estado, previas, semResposta]);
  if (agora === desenhado) {
    const ultima = $("#aviso .ultima");
    if (rodando() && ultima) ultima.textContent = tarefa.mensagens.at(-1) || "";
    return;
  }
  desenhado = agora;
  mostraAcoes();
  mostraAviso();
  ajustaAltura();
  if (estado.modo === "ini") atualizaCapa();
  if (estado.modo === "pro") montaProjeto();
  if (estado.modo === "bus") atualizaBusca();
  if (estado.modo === "pri") montaPrisma();
  if (estado.modo === "fil") montaFila();
  if (estado.modo === "mat") $(".mais-colunas button").disabled = !podeAgir();
  if (estado.modo === "ten") montaTendencias();
  if (estado.selecionado != null || estado.modo === "lei") mostraFicha();
}

function mostraAviso() {
  const aviso = $("#aviso"), t = situacao.tarefa;
  aviso.hidden = !t || (t.acao === "explicar" && estado.modo === "lei") || (!rodando() && sessionStorage.getItem("avisoFechado") === `${CHAVE_DA_SESSAO}${t.id}`);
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
