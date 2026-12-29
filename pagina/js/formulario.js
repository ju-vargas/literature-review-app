const CAMPOS_DO_PROJETO = {
  nome: { rotulo: "Name", limite: 60, obrigatorio: true },
  resumo: { rotulo: "Research summary", limite: 20000, longo: true, explica: "Shown on the Project screen. Claude only reads this text when you ask for term suggestions or compare articles with your research." },
  pdfs: { rotulo: "PDF folder", limite: 1000, explica: "Full path. If empty, uses the referencias folder inside the project." },
  bib: { rotulo: ".bib file", limite: 1000, explica: "Optional. Keeps your citation keys. Any .bib files already in the PDF folder are read automatically." },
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
  abreDialogo(titulo, [formulario, erro], [guardar], { larga: Object.keys(controles).length > 1, fechar: "Cancel" });
  controles.nome.focus();
}

/** So o nome muda: a pasta do projeto continua a mesma. */
function abreRenomear({ id, nome }, depois) {
  abreFormulario("Rename project", "Rename", { nome }, async campos => {
    await pede("projeto", { acao: "renomear", id, ...campos });
    await depois();
  }, ["nome"]);
  $("#dialogo input").select();
}
