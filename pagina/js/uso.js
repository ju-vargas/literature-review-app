const NOME_DA_SKILL = { "perguntar-acervo": "Ask my articles", "buscar-nos-textos": "Ask the full texts: search words", "responder-com-trechos": "Ask the full texts: answer", "explicar-trecho": "Ask, in the PDF reader", "sugerir-termos": "Suggest terms", "sugerir-colunas": "Suggest columns",
  "agrupar-artigos": "Sort into topics or groups", "classificar-artigo": "Fill in the matrix", "classificar-citacoes": "See why articles are cited", "extrair-benchmarks": "See how articles are evaluated", "comparar-artigos": "Compare with what I have read", "comparar-com-pesquisa": "Compare with my research" };
const SOBRE_AS_BASES = {
  OpenAlex: { site: "https://openalex.org", serve: "Searches, abstracts, references, works per year and followed authors", recebe: "Terms, titles, DOIs and author codes" },
  Crossref: { site: "https://www.crossref.org", serve: "Searches, references and finding the DOI of each PDF", recebe: "Terms, titles and DOIs", chave: "Not needed" },
  "Semantic Scholar": { site: "https://www.semanticscholar.org", serve: "Abstracts, references and citation sentences", recebe: "DOIs", chave: "Not used", limite: "Shared by everyone without a key; it may refuse requests at busy times" },
  arXiv: { site: "https://arxiv.org", serve: "Searches for preprints", recebe: "Terms", chave: "Not needed", limite: "The program waits 3 seconds between requests, as arXiv asks" },
};
const inteiro = n => n.toLocaleString("en-US");
const dolares = n => (n && n < 0.01 ? "< $0.01" : `$${n.toFixed(2)}`);
const dataEHora = iso => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

function medidor(nome, porcento, claude) {
  const barra = html("div", null, "medidor" + (claude ? " claude" : "")), cheio = html("div");
  for (const [k, v] of Object.entries({ role: "meter", "aria-label": nome, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": porcento })) barra.setAttribute(k, v);
  cheio.style.width = Math.min(100, porcento) + "%";
  barra.append(cheio);
  return barra;
}

function dados(pares) {
  const lista = html("dl");
  pares.filter(([, valor]) => valor != null).forEach(([nome, valor]) => { const dd = html("dd"); dd.append(valor); lista.append(html("dt", nome), dd); });
  return lista;
}

function cartaoDeUso(nome, sinal, ...conteudo) {
  const caixa = html("section", null, "cartao-de-uso"), cabeca = html("div", null, "cabeca");
  cabeca.append(html("h3", nome), ...(sinal ? [sinal] : []));
  caixa.append(cabeca, ...conteudo);
  return caixa;
}

const pilulaDeUso = (texto, tom) => html("span", texto, "pilula tom-" + tom);

function sinalDaBase({ ultima, status, restam }) {
  if (!ultima) return pilulaDeUso("no calls recorded", "neutro");
  if (restam === 0) return pilulaDeUso("limit reached", "ruim");
  if (status === 429) return pilulaDeUso("refused the last call", "medio");
  return status < 400 || status === 404 ? pilulaDeUso("working", "bom") : pilulaDeUso(`error ${status}`, "ruim");
}

function cartaoDaBase(nome, uso, geral) {
  const { site, serve, recebe, chave, limite } = SOBRE_AS_BASES[nome], daOpenAlex = nome === "OpenAlex", endereco = html("a", site.replace("https://", ""));
  Object.assign(endereco, { href: site, target: "_blank", rel: "noopener" });
  const partes = [];
  if (uso.limite) {
    const gasto = html("div");
    gasto.append(html("div", `${inteiro(uso.restam ?? 0)} of ${inteiro(uso.limite)} requests left`), medidor(`${nome}: daily limit used`, Math.round(100 * (1 - (uso.restam ?? 0) / uso.limite))), html("div", `Resets ${dataEHora(uso.volta)}`, "s"));
    partes.push(gasto);
  }
  partes.push(dados([
    ["Used for", serve], ["Receives", recebe],
    ["Key", daOpenAlex ? geral.chave_openalex ? "Set" : `Not set. The limit is shared by everyone on your network. A free key from the site has its own: set ${geral.nome_da_chave} before opening the app.` : chave],
    ["Limit", uso.ritmo ? `${uso.ritmo.replace(/ per 1s$/, " per second")}, as Crossref reports` : daOpenAlex ? uso.limite ? null : "Daily. Use Check now to see what is left" : limite || "Not reported yet"],
    ["Calls", `${inteiro(uso.hoje)} today, ${inteiro(uso.semana)} in 7 days, ${inteiro(uso.total)} in all`],
    ["Refused", uso.recusadas ? `${inteiro(uso.recusadas)} for reaching the limit` : null],
    ["Last call", uso.ultima && dataEHora(uso.ultima)], ["Site", endereco]]));
  if (daOpenAlex) {
    const erro = html("p", "", "erro"), confere = botao("Check now", "", async () => {
      confere.disabled = true;
      erro.textContent = "";
      try { mostraUso(await pede("openalex", {})); $("#confere-openalex").focus(); } catch (e) { erro.textContent = e.message; confere.disabled = false; }
    });
    confere.id = "confere-openalex";
    erro.setAttribute("role", "alert");
    partes.push(confere, html("p", "Checking spends one request.", "s"), erro);
  }
  return cartaoDeUso(nome, sinalDaBase(uso), ...partes);
}

function tabelaDoClaude({ acoes, total }) {
  const tabela = html("table", null, "tabela-de-uso"), caixa = html("div", null, "rolagem"), linha = (tag, celulas) => { const tr = html("tr"); tr.append(...celulas.map(c => html(tag, c))); return tr; };
  const numeros = a => [inteiro(a.chamadas), inteiro(a.entrada), inteiro(a.saida), dolares(a.custo)], [cabeca, corpo, pe] = ["thead", "tbody", "tfoot"].map(tag => html(tag));
  cabeca.append(linha("th", ["Action", "Model", "Calls", "Tokens sent", "Tokens received", "API price"]));
  corpo.append(...acoes.map(a => linha("td", [NOME_DA_SKILL[a.skill] || a.skill, a.modelo, ...numeros(a)])));
  pe.append(linha("td", ["All", "", ...numeros(total)]));
  tabela.append(cabeca, corpo, pe);
  caixa.append(tabela);
  return caixa;
}

function cartaoDoPlano() {
  const corpo = html("div", null, "rolagem");
  corpo.id = "plano";
  corpo.append(html("p", "Asking Claude Code…", "s"));
  return cartaoDeUso("Your plan", null, corpo, html("p", "Covers everything you do with Claude in this account, not only this app. Checking does not spend the plan.", "s"));
}

function mostraPlano({ limites, erro }) {
  $("#plano").replaceChildren(...(erro ? [html("p", erro)] : limites.map(({ nome, usado, volta }) => {
    const caixa = html("div"), titulo = nome.replace("Current ", "").replace(/^./, c => c.toUpperCase());
    caixa.append(html("div", `${titulo}: ${usado}% used`), medidor(titulo, usado, true), html("p", volta ? `Resets ${volta}` : "", "s"));
    return caixa;
  })));
}

function cartaoDoApp({ semana, total, ultima }) {
  const conta = u => `${inteiro(u.chamadas)} ${u.chamadas === 1 ? "call" : "calls"}, ${inteiro(u.entrada + u.saida)} tokens`;
  return cartaoDeUso("This app", null, dados([["Last 7 days", conta(semana)], ["In all", conta(total)], ["With an error", total.erros ? inteiro(total.erros) : null], ["Last call", ultima && dataEHora(ultima)]]));
}

/** O cartao do plano vem do Claude Code, que demora; por isso ele so e refeito ao abrir a aba. */
function mostraUso(geral) {
  const plano = $("#plano")?.closest(".cartao-de-uso") || cartaoDoPlano(), doClaude = html("div", null, "cartoes-de-uso"), dasBases = html("div", null, "cartoes-de-uso"), { claude, bases, desde } = geral;
  doClaude.append(plano, cartaoDoApp(claude));
  dasBases.append(...Object.entries(bases).map(([nome, uso]) => cartaoDaBase(nome, uso, geral)));
  $("#tela-uso").replaceChildren(html("h1", "APIs and usage"),
    html("p", desde ? `All the projects together. Calls counted since ${dataEHora(desde)}.` : "All the projects together. Calls are counted from now on; the ones made before are not included.", "s"),
    html("h2", "Claude"), doClaude,
    ...(claude.acoes.length ? [tabelaDoClaude(claude), html("p", "API price is what the same calls would cost on the API, as estimated by Claude Code. On a subscription it is not charged.", "s")] : []),
    html("h2", "Databases"), html("p", "Free services. None of them uses Claude.", "s"), dasBases);
}

async function abreUso() {
  $("#tela-uso").replaceChildren();
  if (!temServidor) throw new Error("To see the usage, run python3 -m mapa abrir.");
  mostraUso(await pede("uso"));
  await pede("plano").then(mostraPlano, e => mostraPlano({ erro: e.message }));
}

const TELAS = ["projetos", "uso"];

function trocaTela(tela) {
  for (const t of TELAS) {
    $("#aba-" + t).setAttribute("aria-selected", t === tela);
    $("#aba-" + t).tabIndex = t === tela ? 0 : -1;
    $("#tela-" + t).hidden = t !== tela;
  }
  if (tela === "uso") abreUso().catch(e => $("#tela-uso").replaceChildren(html("p", e.message, "erro")));
}

for (const [i, tela] of TELAS.entries()) {
  $("#aba-" + tela).onclick = () => trocaTela(tela);
  $("#aba-" + tela).onkeydown = ev => {
    if (!["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
    const outra = TELAS[(i + 1) % TELAS.length];
    trocaTela(outra);
    $("#aba-" + outra).focus();
  };
}
trocaTela("projetos");
