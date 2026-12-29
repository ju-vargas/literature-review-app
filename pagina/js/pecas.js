// Pecas usadas em mais de uma tela: faixa de situacao, pilula, dados do artigo, abas e trecho flutuante
const AUTORES_NA_LINHA = 4;

/** Os tons sao "bom", "medio", "neutro" e "ruim". O verde fica so para o que usa o Claude. */
const pilula = (texto, tom = "neutro") => html("span", texto, "pilula tom-" + tom);

/** Dois blocos lado a lado; um embaixo do outro quando falta largura. */
function ladoALado(...blocos) {
  const caixa = html("div", null, "lado-a-lado");
  caixa.append(...blocos);
  return caixa;
}

/** Numeros em sequencia: o que vem em cima do cartao, quantos, de que e o detalhe. */
function cascata(passos) {
  const lista = html("ol", null, "cascata");
  lista.append(...passos.map(([topo, quantos, nome, detalhe]) => {
    const li = html("li"), cartao = html("div"), texto = html("div"), cabeca = html("span", null, "s");
    cabeca.append(topo);
    texto.append(html("b", nome), html("div", detalhe, "s"));
    cartao.append(html("strong", quantos), texto);
    li.append(cabeca, cartao);
    return li;
  }));
  return lista;
}

function bloco(classe, ...conteudo) {
  const caixa = html("div", null, classe);
  caixa.append(...conteudo);
  return caixa;
}

/** Faixa no alto de uma lista: quantos sao e em que ordem estao. */
function preencheFaixa(faixa, principal, detalhe) {
  faixa.replaceChildren(html("b", principal), " ", html("span", detalhe, "s"));
}

/** O nome da coluna e o proprio filtro: a lista de opcoes fica transparente, por cima dele. O valor escolhido fica em onde[campo]. */
function cabecalhoComFiltro({ onde, campo, nome, explica }, atualiza) {
  const th = html("th"), caixa = html("label", null, "filtro-da-coluna"), lista = html("select");
  caixa.title = explica;
  lista.dataset.campo = campo;
  lista.setAttribute("aria-label", "Filter: " + nome);
  lista.onchange = () => { onde[campo] = lista.value; atualiza(); };
  caixa.append(html("span", nome), lista);
  th.append(caixa);
  return th;
}

function atualizaFiltros(painel, filtros) {
  for (const { onde, campo, opcoes } of filtros) {
    const lista = $(`${painel} select[data-campo="${campo}"]`);
    lista.replaceChildren(...opcoes().map(([valor, rotulo]) => new Option(rotulo, valor)));
    lista.value = onde[campo] || "";
    lista.parentElement.classList.toggle("ligado", !!onde[campo]);
  }
}

function botoesDosFiltros(filtros, atualiza) {
  return filtros.filter(f => f.onde[f.campo]).map(({ onde, campo, nome, opcoes }) => {
    const rotulo = opcoes().find(([valor]) => valor === onde[campo])[1], b = botao(`${nome}: ${rotulo} ×`, "filtro-ligado", () => { onde[campo] = ""; atualiza(); });
    b.setAttribute("aria-label", `Remove the filter ${nome}: ${rotulo}`);
    return b;
  });
}

/** Autores e, embaixo, veiculo, ano e citacoes. Serve para artigos da pesquisa e para os achados na busca. */
function dadosDoArtigo({ autores = [], veiculo, ano, citado }) {
  const nomesDosAutores = autores.slice(0, AUTORES_NA_LINHA).join(", ") + (autores.length > AUTORES_NA_LINHA ? ` and ${autores.length - AUTORES_NA_LINHA} more` : "");
  const publicacao = [veiculo, ano, citado != null && plural(citado, "citation", "citations")].filter(Boolean).join(", ");
  return [nomesDosAutores, publicacao].filter(Boolean).map(linha => html("div", linha, "dado"));
}

/** Uma aba por vez. As vazias nao aparecem; a escolhida continua depois de redesenhar. */
function abas(id, partes) {
  const cheias = partes.filter(p => p.conteudo.length);
  if (!cheias.length) return [];
  const barra = html("div", null, "abas");
  barra.setAttribute("role", "tablist");
  const corpos = cheias.map(parte => {
    const corpo = html("div");
    corpo.setAttribute("role", "tabpanel");
    corpo.setAttribute("aria-label", parte.nome);
    corpo.append(...parte.conteudo);
    return corpo;
  });
  const mostra = parte => {
    [...barra.children].forEach((b, i) => {
      b.setAttribute("aria-selected", cheias[i] === parte);
      b.tabIndex = cheias[i] === parte ? 0 : -1;
      corpos[i].hidden = cheias[i] !== parte;
    });
  };
  barra.append(...cheias.map(parte => {
    const b = botao(parte.nome, "", () => { estado.abas[id] = parte.id; mostra(parte); });
    b.setAttribute("role", "tab");
    b.append(" ", html("span", parte.quantos, "s"));
    return b;
  }));
  barra.onkeydown = ev => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[ev.key], atual = [...barra.children].indexOf(ev.target);
    if (!passo || atual < 0) return;
    const proxima = barra.children[(atual + passo + cheias.length) % cheias.length];
    proxima.click();
    proxima.focus();
  };
  mostra(cheias.find(p => p.id === estado.abas[id]) || cheias[0]);
  return [barra, ...corpos];
}

let reposicionaTrecho = null;
const escondeTrecho = () => { $("#trecho").hidden = true; reposicionaTrecho = null; };

/** Mostra o trecho ao lado do alvo, com o mouse ou o teclado, sem sair da janela. */
function mostraTrechoEm(alvo, conteudo) {
  const posiciona = () => {
    const caixa = $("#trecho"), a = alvo.getBoundingClientRect();
    const { width, height } = caixa.getBoundingClientRect(), embaixo = a.bottom + 6;
    caixa.style.left = Math.max(8, Math.min(a.left, innerWidth - width - 8)) + "px";
    caixa.style.top = Math.max(8, embaixo + height > innerHeight - 8 ? a.top - height - 6 : embaixo) + "px";
  };
  const abre = () => {
    $("#trecho").replaceChildren(...conteudo());
    $("#trecho").hidden = false;
    posiciona();
  };
  alvo.addEventListener("pointerenter", () => { reposicionaTrecho = null; abre(); });
  alvo.addEventListener("focus", () => { if (alvo.matches(":focus-visible")) { abre(); reposicionaTrecho = posiciona; } });
  alvo.addEventListener("pointerleave", escondeTrecho);
  alvo.addEventListener("blur", escondeTrecho);
  alvo.setAttribute("aria-describedby", "trecho");
}
// chegar com o Tab a uma celula fora da tela rola a tabela: o trecho vai junto
addEventListener("scroll", () => reposicionaTrecho ? reposicionaTrecho() : escondeTrecho(), true);
addEventListener("keydown", ev => { if (ev.key === "Escape") escondeTrecho(); });
