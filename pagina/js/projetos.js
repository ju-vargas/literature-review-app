const PAUSA = 250, PRAZO = 15000;

function mostraErro(e) {
  $("#erro").textContent = e.message;
  $("#erro").hidden = false;
}

/** Trocar de projeto reinicia o servidor: espera ele voltar com outra chave antes de sair desta tela. */
async function esperaReiniciar() {
  for (const fim = Date.now() + PRAZO; ; await new Promise(r => setTimeout(r, PAUSA))) {
    try {
      const pagina = await (await fetch("/projetos.html")).text();
      if (!pagina.includes(CHAVE_DA_SESSAO)) break;
    } catch { /* ainda reiniciando */ }
    if (Date.now() > fim) throw new Error("The program did not come back. Check the terminal and run python3 -m mapa abrir.");
  }
}

async function entra(corpo) {
  const { reinicia } = await pede("projeto", corpo);
  if (reinicia) await esperaReiniciar();
  location.href = "/index.html";
}

function confirmaApagar({ id, nome, artigos }) {
  const erro = html("p", "", "erro"), apagar = botao("Delete project", "principal", async () => {
    apagar.disabled = true;
    erro.textContent = "";
    try {
      const { reinicia } = await pede("projeto", { acao: "excluir", id });
      if (reinicia) {  // era o projeto aberto: a chave desta tela deixou de valer
        await esperaReiniciar();
        return location.reload();
      }
      $("#dialogo").close();
      await mostraProjetos();
      $("#novo-projeto").focus();
    } catch (e) {
      erro.textContent = e.message;
      apagar.disabled = false;
    }
  });
  erro.setAttribute("role", "alert");
  abreDialogo(`Delete ${nome}?`, [html("p", `The project folder goes to this computer's trash, with its ${artigos} ${artigos === 1 ? "article" : "articles"}, marks, notes, answers and the PDFs inside it. You can restore it from there until you empty the trash.`),
    html("p", "PDFs and .bib files kept outside the project folder are not touched.", "s"), erro], [apagar], { fechar: "Cancel" });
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
  pe.append(html("span", `${artigos} ${artigos === 1 ? "article" : "articles"}, ${lidos} read`), ...(id === atual ? [html("span", "last opened", "selo")] : []));
  b.append(html("b", nome), html("span", resumo.trim() || "No summary yet.", "trecho"), pe);
  const renomear = botao("Rename", "botao-de-texto", () => abreRenomear({ id, nome }, async () => { $("#dialogo").close(); await mostraProjetos(); }));
  renomear.setAttribute("aria-label", "Rename " + nome);
  const apagar = botao("Delete", "botao-de-texto", () => confirmaApagar({ id, nome, artigos })), acoes = html("div", null, "acoes-do-cartao");
  apagar.setAttribute("aria-label", "Delete " + nome);
  acoes.append(renomear, apagar);
  caixa.append(b, acoes);
  return caixa;
}

async function mostraProjetos() {
  if (!temServidor) throw new Error("To choose a project, run python3 -m mapa abrir.");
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
  $("#tela-projetos").classList.toggle("criando", !visivel);
  $("#erro").hidden = true;
  $("#titulo").textContent = visivel ? "Your research projects" : "New project";
  $("#apoio").textContent = visivel ? APOIO_DA_LISTA : "Only the name is required. The rest can be filled in later, in Project.";
}

function mostraCriacao(podeVoltar) {
  const { formulario, erro, guardar, controles } = montaFormulario("Create and open", {}, campos => entra({ acao: "criar", ...campos })), acoes = html("div", null, "acoes");
  acoes.append(guardar, ...(podeVoltar ? [botao("Cancel", "", () => { mostraLista(true); $("#novo-projeto").focus(); })] : []));
  const arquivos = html("div", null, "parte-dos-arquivos");
  arquivos.append(html("h2", "Files"), controles.pdfs.parentElement, controles.bib.parentElement);
  formulario.append(arquivos, erro, acoes);
  $("#criar").replaceChildren(formulario);
  mostraLista(false);
  controles.nome.focus();
}

mostraProjetos().catch(mostraErro);
