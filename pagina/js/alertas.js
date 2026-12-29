const AUTORES_A_MOSTRAR = 12;
let autoresDaBase = null, autoresPedidos = false;

const mudaAlertas = corpo => tenta(async () => { recebe(await pede("alertas", corpo)); });

function secaoDosAlertas() {
  const { alertas } = situacao;
  if (!alertas) return [html("p", temServidor ? "Stop the program in the terminal and open it again to use alerts." : "To use alerts, run python3 -m mapa abrir.", "s")];
  const { ligados, autores, ultima, tentada, falhas } = alertas, novos = new Set(alertas.novos), porDecidir = situacao.pendentes.filter(d => novos.has(d)).length;
  const { rotulo, caixa } = caixaDeMarcar("Search every week", "Search every week", sim => mudaAlertas({ acao: sim ? "ligar" : "desligar" }));
  caixa.checked = ligados;
  const agora = botaoDaAcao("vigiar");
  agora.disabled ||= !termosEm("aprovado").length && !autores.length;
  const estadoDaBusca = [ultima ? `Last complete search: ${ultima}.` : "No complete search yet.", ...(falhas.length ? [`The one on ${tentada} was incomplete (${falhas.map(f => f.replace(/^autor: /, "author: ")).join("; ")}) and will be repeated.`] : [])].join(" ");
  const cartao = html("div", null, "cartao-de-alertas"), cabeca = html("div", null, "cabeca"), corpo = html("div", null, "corpo");
  cabeca.append(html("b", "New since the last search"));
  corpo.append(pilula(porDecidir ? plural(porDecidir, "article to screen", "articles to screen") : "Nothing new to screen", porDecidir ? "bom" : "neutro"), html("p", estadoDaBusca, "s"),
    ...(porDecidir ? [botao(`See ${plural(porDecidir, "new article", "new articles")}`, "principal", () => vaiPara("candidatos"))] : []), agora);
  cartao.append(cabeca, corpo);
  const seguidos = html("div", null, "termos");
  seguidos.append(...autores.map(a => {
    const item = html("span", null, "termo"), tirar = botao("×", "", () => mudaAlertas({ acao: "deixar", autor: a.id }));
    tirar.setAttribute("aria-label", "Unfollow: " + a.nome);
    item.append(html("span", a.nome), tirar);
    return item;
  }));
  return [ladoALado(bloco("", cartao, html("p", "Repeats the approved terms and looks for new works by the authors you follow. Whatever is found goes to Articles to screen. Does not use Claude.", "s"), rotulo,
    html("p", "Runs on Mondays at 9 am, even with this page closed; if the computer is off, it runs when it is turned on. Uncheck to remove the schedule.", "s")),
    bloco("", html("h4", `Authors you follow (${autores.length})`), ...(autores.length ? [seguidos] : []), ...autoresParaSeguir(autores)))];
}

function autoresParaSeguir(seguidos) {
  if (!autoresPedidos) {
    autoresPedidos = true;
    pede("autores").then(r => { autoresDaBase = r.autores; }).catch(() => { autoresDaBase = []; }).finally(() => { if (estado.modo === "bus") atualizaBusca(); });
  }
  if (!autoresDaBase) return [html("p", "Loading the authors in your project...", "s")];
  const ja = new Set(seguidos.map(a => a.id)), livres = autoresDaBase.filter(a => !ja.has(a.id));
  if (!livres.length) return [html("p", "No other author in your project was found on OpenAlex.", "s")];
  const lista = autores => {
    const caixa = html("div", null, "termos");
    caixa.append(...autores.map(a => {
      const b = botao(`${a.nome} (${a.artigos})`, "seguir", () => mudaAlertas({ acao: "seguir", autor: a.id }));
      b.title = `Follow. ${plural(a.artigos, "article", "articles")} in your project, ${plural(a.essenciais, "essential", "essential")}.`;
      return b;
    }));
    return caixa;
  };
  return [html("h4", "Follow an author from your project"), html("p", "Authors of your essential articles come first. The number in parentheses is how many articles they have here.", "s"), lista(livres.slice(0, AUTORES_A_MOSTRAR)),
    ...(livres.length > AUTORES_A_MOSTRAR ? [dobra("autores", `${livres.length - AUTORES_A_MOSTRAR} more`, [lista(livres.slice(AUTORES_A_MOSTRAR))])] : [])];
}
