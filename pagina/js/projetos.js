const PAUSA = 250, PRAZO = 15000;

function mostraErro(e) {
  $("#erro").textContent = e.message;
  $("#erro").hidden = false;
}

/** Trocar de projeto reinicia o servidor: espera ele voltar com outra chave antes de sair desta tela. */
async function entra(corpo) {
  const { reinicia } = await pede("projeto", corpo);
  for (const fim = Date.now() + PRAZO; reinicia; await new Promise(r => setTimeout(r, PAUSA))) {
    try {
      const pagina = await (await fetch("/projetos.html")).text();
      if (!pagina.includes(CHAVE_DA_SESSAO)) break;
    } catch { /* ainda reiniciando */ }
    if (Date.now() > fim) throw new Error("O programa não voltou. Veja o terminal e rode python3 -m mapa abrir.");
  }
  location.href = "/index.html";
}

function cartaoDoProjeto({ id, nome, resumo, artigos, lidos }, atual) {
  const caixa = html("div", null, "cartao-do-projeto"), pe = html("span", null, "pe-do-cartao"), b = botao("", "abre", async () => {
    document.querySelectorAll("#projetos button").forEach(outro => { outro.disabled = true; });
    try { await entra({ acao: "abrir", id }); }
    catch (e) {
      mostraErro(e);
      document.querySelectorAll("#projetos button").forEach(outro => { outro.disabled = false; });
    }
  });
  pe.append(html("span", `${artigos} ${artigos === 1 ? "artigo" : "artigos"}, ${lidos} ${lidos === 1 ? "lido" : "lidos"}`), ...(id === atual ? [html("span", "aberto por último", "selo")] : []));
  b.append(html("b", nome), html("span", resumo.trim() || "Sem resumo ainda.", "trecho"), pe);
  const renomear = botao("Renomear", "renomear", () => abreRenomear({ id, nome }, async () => { $("#dialogo").close(); await mostraProjetos(); }));
  renomear.setAttribute("aria-label", "Renomear " + nome);
  caixa.append(b, renomear);
  return caixa;
}

async function mostraProjetos() {
  if (!temServidor) throw new Error("Para escolher um projeto, rode python3 -m mapa abrir.");
  const { atual, projetos } = await pede("projetos");
  $("#projetos").replaceChildren(...projetos.map(p => cartaoDoProjeto(p, atual)));
  $("#novo-projeto").onclick = () => mostraCriacao(true);
  mostraLista(true);
  if (!projetos.length) mostraCriacao(false);
}

const APOIO_DA_LISTA = $("#apoio").textContent;

function mostraLista(visivel) {
  for (const id of ["#projetos", "#novo-projeto"]) $(id).hidden = !visivel;
  $("#criar").hidden = visivel;
  $("main").classList.toggle("criando", !visivel);
  $("#erro").hidden = true;
  $("#titulo").textContent = visivel ? "Suas pesquisas" : "Novo projeto";
  $("#apoio").textContent = visivel ? APOIO_DA_LISTA : "Só o nome é obrigatório. O resto pode ser preenchido depois, em Projeto.";
}

function mostraCriacao(podeVoltar) {
  const { formulario, erro, guardar, controles } = montaFormulario("Criar e abrir", {}, campos => entra({ acao: "criar", ...campos })), acoes = html("div", null, "acoes");
  acoes.append(guardar, ...(podeVoltar ? [botao("Cancelar", "", () => { mostraLista(true); $("#novo-projeto").focus(); })] : []));
  const arquivos = html("div", null, "parte-dos-arquivos");
  arquivos.append(html("h2", "Arquivos"), controles.pdfs.parentElement, controles.bib.parentElement);
  formulario.append(arquivos, erro, acoes);
  $("#criar").replaceChildren(formulario);
  mostraLista(false);
  controles.nome.focus();
}

mostraProjetos().catch(mostraErro);
