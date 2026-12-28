/** O campo de busca fica fora do que e redesenhado, para nao perder o que esta sendo digitado. */
function montaCapa() {
  const aviso = html("p", "", "erro");
  aviso.id = "erro-da-busca";
  const numeros = html("section"), pendencias = html("div"), novidade = html("h3"), termos = html("div"), resultados = html("div"), busca = html("section");
  numeros.id = "numeros";
  pendencias.id = "pendencias";
  novidade.id = "novidade";
  termos.id = "termos";
  resultados.id = "resultados";
  busca.id = "artigos-novos";
  busca.append(novidade, html("p", `Busca por palavras em três bases abertas: ${BASES}. Só o texto digitado é enviado. Não usa o Claude.`, "s"),
    formularioDaBusca(tentaNaCapa), aviso, termos, pendencias, resultados);
  $("#capa").replaceChildren(numeros, secaoDaDuvida(), busca);
  atualizaCapa();
}

function atualizaCapa() {
  atualizaDuvida();
  $("#numeros").replaceChildren(html("h3", "Sua pesquisa"), numerosDaPesquisa(), manutencao());
  $("#novidade").textContent = fraseDaNovidade();
  $("#termos").replaceChildren(...termosPesquisados(tentaNaCapa));
  $("#pendencias").replaceChildren(...listaIncluidos(tentaNaCapa));
  $("#resultados").replaceChildren(...resultadosDaBusca(tentaNaCapa));
  $("#capa .linha-busca button").disabled = !podeAgir();
  if (!podeAgir()) $("#capa").querySelectorAll("#termos button, #pendencias button, #resultados .achado button").forEach(b => { b.disabled = true; });
}

function fraseDaNovidade() {
  const { dia, hoje, novos } = situacao.buscas, achou = novos.length ? plural(novos.length, "artigo novo", "artigos novos") : "nenhum artigo novo";
  if (!temServidor || !dia) return "Buscar artigos novos";
  return hoje ? `Busca de hoje: ${achou}` : `Você ainda não buscou hoje. Em ${dia.split("-").reverse().join("/")}: ${achou}`;
}

function numerosDaPesquisa() {
  const fora = nos.filter(foraDeUso).length, caixa = html("div", null, "numeros");
  const numero = (quantos, nome, uso, leitura) => {
    const b = botao("", "", () => { estado.filtroUso = uso; estado.filtroLeitura = leitura; trocaModo("art"); });
    b.append(html("b", quantos), nome);
    b.title = "Ver na lista de artigos";
    return b;
  };
  caixa.append(numero(nos.length, nos.length === 1 ? "artigo" : "artigos", "", ""), numero(nos.length - fora, "em uso", "sim", ""),
    numero(fora, "fora de uso", "nao", ""), numero(nos.filter(jaLido).length, "já lidos", "", "sim"));
  return caixa;
}

function manutencao() {
  const lista = html("div", null, "manutencao");
  lista.append(...["atualizar", "copiar"].map(acao => {
    const item = html("div");
    item.append(botaoDaAcao(acao), html("p", ACOES[acao].explica, "s"));
    return item;
  }));
  return lista;
}

async function tentaNaCapa(acao) {
  const buscar = $("#capa .linha-busca button"), aviso = $("#erro-da-busca");
  aviso.textContent = "";
  $("#capa").querySelectorAll("#artigos-novos button").forEach(b => { b.disabled = true; });
  buscar.textContent = "Buscando...";
  try { await acao(); } catch (e) { aviso.textContent = e.message; }
  if (!$("#capa").contains(buscar)) return atualizaVista();
  buscar.textContent = "Buscar nas bases";
  atualizaCapa();
}
