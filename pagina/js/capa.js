function montaCapa() {
  const numeros = html("section"), respostas = html("div");
  respostas.id = "respostas";
  numeros.id = "numeros";
  numeros.setAttribute("aria-label", "In numbers");
  $("#capa").replaceChildren(numeros, secaoDaDuvida(), respostas);
  atualizaCapa();
}

function atualizaCapa() {
  atualizaDuvida();
  $("#numeros").replaceChildren(numerosDaPesquisa());
}

function numerosDaPesquisa() {
  const novos = new Set(situacao.alertas?.novos), novidades = situacao.pendentes.filter(d => novos.has(d)).length;
  const fora = nos.filter(foraDeUso).length, caixa = html("div", null, "numeros");
  const numero = (quantos, nome, uso, leitura, modo = "art", texto = "") => {
    const b = botao("", "", () => { estado.filtroUso = uso; estado.filtroLeitura = leitura; estado.filtroTexto = texto; estado.filtroEtiqueta = ""; trocaModo(modo); });
    b.append(html("b", quantos), nome);
    b.classList.toggle("zero", !quantos);
    b.title = modo === "art" ? "See in the article list" : "See in Search articles";
    return b;
  };
  const grupo = (nome, ...numeros) => {
    const parte = html("div", null, "grupo-de-numeros");
    parte.style.setProperty("--quantos", numeros.length);
    parte.append(html("h4", nome), bloco("", ...numeros));
    return parte;
  };
  const aEsperar = [numero(situacao.pendentes.length, "to screen", "", "", "bus"), ...(novidades ? [numero(novidades, "new", "", "", "bus")] : [])];
  if (situacao.pendentes.length) aEsperar[0].classList.add("espera");
  caixa.append(grupo("Collection", numero(nos.length, nos.length === 1 ? "article" : "articles", "", ""), numero(nos.length - fora, "in use", "sim", ""),
      numero(fora, "not in use", "nao", ""), numero(nos.filter(n => textoDe(n) === "falta").length, "without text", "", "", "art", "falta")),
    grupo("Reading", numero(nos.filter(jaLido).length, "read", "", "sim"), numero(nos.filter(essencial).length, "essential", "", "essencial"), numero(nos.filter(jaFichado).length, "with notes", "", "fichado")),
    grupo("Pending", ...aEsperar));
  return caixa;
}
