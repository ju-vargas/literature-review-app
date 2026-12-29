const AUTORES_A_MOSTRAR = 12;
let autoresDaBase = null, autoresPedidos = false;

const mudaAlertas = corpo => tenta(async () => { recebe(await pede("alertas", corpo)); });

function secaoDosAlertas() {
  const { alertas } = situacao;
  if (!alertas) return [html("p", temServidor ? "Feche o programa no terminal e abra de novo para usar os alertas." : "Para usar os alertas, rode python3 -m mapa abrir.", "s")];
  const { ligados, autores, ultima, tentada, falhas } = alertas, novos = new Set(alertas.novos), porDecidir = situacao.pendentes.filter(d => novos.has(d)).length;
  const { rotulo, caixa } = caixaDeMarcar("Buscar toda semana", "Buscar toda semana", sim => mudaAlertas({ acao: sim ? "ligar" : "desligar" }));
  caixa.checked = ligados;
  const agora = botaoDaAcao("vigiar");
  agora.disabled ||= !termosEm("aprovado").length && !autores.length;
  const estadoDaBusca = [ultima ? `Última busca completa: ${ultima}.` : "Nenhuma busca completa ainda.", ...(falhas.length ? [`A de ${tentada} ficou incompleta (${falhas.join("; ")}) e será repetida.`] : [])].join(" ");
  const cartao = html("div", null, "cartao-de-alertas"), cabeca = html("div", null, "cabeca"), corpo = html("div", null, "corpo");
  cabeca.append(html("b", "Novidades desde a última busca"));
  corpo.append(pilula(porDecidir ? plural(porDecidir, "artigo para decidir", "artigos para decidir") : "Nada novo para decidir", porDecidir ? "bom" : "neutro"), html("p", estadoDaBusca, "s"),
    ...(porDecidir ? [botao(`Ver ${plural(porDecidir, "novidade", "novidades")}`, "principal", () => vaiPara("candidatos"))] : []), agora);
  cartao.append(cabeca, corpo);
  const seguidos = html("div", null, "termos");
  seguidos.append(...autores.map(a => {
    const item = html("span", null, "termo"), tirar = botao("×", "", () => mudaAlertas({ acao: "deixar", autor: a.id }));
    tirar.setAttribute("aria-label", "Deixar de seguir: " + a.nome);
    item.append(html("span", a.nome), tirar);
    return item;
  }));
  return [ladoALado(bloco("", cartao, html("p", "Repete os termos aprovados e busca trabalhos novos dos autores que você segue. O que for achado entra em Artigos para decidir. Não usa o Claude.", "s"), rotulo,
    html("p", "Roda às segundas, 9h, mesmo com esta página fechada; se o computador estiver desligado, roda quando ele ligar. Desmarque para remover o agendamento.", "s")),
    bloco("", html("h4", `Autores que você segue (${autores.length})`), ...(autores.length ? [seguidos] : []), ...autoresParaSeguir(autores)))];
}

function autoresParaSeguir(seguidos) {
  if (!autoresPedidos) {
    autoresPedidos = true;
    pede("autores").then(r => { autoresDaBase = r.autores; }).catch(() => { autoresDaBase = []; }).finally(() => { if (estado.modo === "bus") atualizaBusca(); });
  }
  if (!autoresDaBase) return [html("p", "Lendo os autores da sua pesquisa...", "s")];
  const ja = new Set(seguidos.map(a => a.id)), livres = autoresDaBase.filter(a => !ja.has(a.id));
  if (!livres.length) return [html("p", "Nenhum outro autor da sua pesquisa foi achado na OpenAlex.", "s")];
  const lista = autores => {
    const caixa = html("div", null, "termos");
    caixa.append(...autores.map(a => {
      const b = botao(`${a.nome} (${a.artigos})`, "seguir", () => mudaAlertas({ acao: "seguir", autor: a.id }));
      b.title = `Seguir. ${plural(a.artigos, "artigo", "artigos")} na sua pesquisa, ${plural(a.essenciais, "essencial", "essenciais")}.`;
      return b;
    }));
    return caixa;
  };
  return [html("h4", "Seguir um autor da sua pesquisa"), html("p", "Primeiro os dos seus artigos essenciais. Entre parênteses, quantos artigos ele tem aqui.", "s"), lista(livres.slice(0, AUTORES_A_MOSTRAR)),
    ...(livres.length > AUTORES_A_MOSTRAR ? [dobra("autores", `Mais ${livres.length - AUTORES_A_MOSTRAR}`, [lista(livres.slice(AUTORES_A_MOSTRAR))])] : [])];
}
