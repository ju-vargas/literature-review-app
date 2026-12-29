const CAMPOS_DO_PROJETO = {
  nome: { rotulo: "Nome", limite: 60, obrigatorio: true },
  resumo: { rotulo: "Resumo da pesquisa", limite: 20000, longo: true, explica: "Aparece na tela Projeto. O Claude só lê este texto quando você pede sugestões de termos ou compara artigos com a sua pesquisa." },
  pdfs: { rotulo: "Pasta dos PDFs", limite: 1000, explica: "Caminho completo. Vazio: usa a pasta referencias, dentro do projeto." },
  bib: { rotulo: "Arquivo .bib", limite: 1000, explica: "Opcional. Mantém as suas chaves de citação. Os .bib que já estão na pasta dos PDFs são lidos sozinhos." },
};

/** Se guardar der erro, o que foi escrito continua nos campos. */
function montaFormulario(verbo, valores, aoGuardar, campos = Object.keys(CAMPOS_DO_PROJETO)) {
  const formulario = html("form", null, "formulario"), erro = html("p", "", "erro"), controles = {};
  formulario.id = "formulario";
  erro.setAttribute("role", "alert");
  for (const [id, { rotulo, limite, obrigatorio, longo, explica }] of Object.entries(CAMPOS_DO_PROJETO).filter(([id]) => campos.includes(id))) {
    const caixa = html("label"), controle = html(longo ? "textarea" : "input");
    controle.value = valores[id] || "";
    controle.maxLength = limite;
    controle.required = !!obrigatorio;
    if (longo) controle.rows = 7;
    caixa.append(html("span", rotulo, "rotulo"), controle, ...(explica ? [html("span", explica, "s")] : []));
    controles[id] = controle;
    formulario.append(caixa);
  }
  const guardar = html("button", verbo, "principal");
  guardar.type = "submit";
  guardar.setAttribute("form", formulario.id);
  formulario.onsubmit = async ev => {
    ev.preventDefault();
    guardar.disabled = true;
    try { await aoGuardar(Object.fromEntries(Object.entries(controles).map(([id, c]) => [id, c.value]))); }
    catch (e) {
      erro.textContent = e.message;
      guardar.disabled = false;
    }
  };
  return { formulario, erro, guardar, controles };
}

/** Janela para editar um projeto que ja existe. */
function abreFormulario(titulo, verbo, valores, aoGuardar, campos) {
  const { formulario, erro, guardar, controles } = montaFormulario(verbo, valores, aoGuardar, campos);
  abreDialogo(titulo, [formulario, erro], [guardar], { larga: Object.keys(controles).length > 1, fechar: "Cancelar" });
  controles.nome.focus();
}

/** So o nome muda: a pasta do projeto continua a mesma. */
function abreRenomear({ id, nome }, depois) {
  abreFormulario("Renomear projeto", "Renomear", { nome }, async campos => {
    await pede("projeto", { acao: "renomear", id, ...campos });
    await depois();
  }, ["nome"]);
  $("#dialogo input").select();
}
