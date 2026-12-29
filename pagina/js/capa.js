function montaCapa() {
  const numeros = html("section"), respostas = html("div");
  respostas.id = "respostas";
  numeros.id = "numeros";
  numeros.setAttribute("aria-label", "Em números");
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
    const b = botao("", "", () => { estado.filtroUso = uso; estado.filtroLeitura = leitura; estado.filtroTexto = texto; trocaModo(modo); });
    b.append(html("b", quantos), nome);
    b.classList.toggle("zero", !quantos);
    b.title = modo === "art" ? "Ver na lista de artigos" : "Ver em Buscar artigos";
    return b;
  };
  const grupo = (nome, ...numeros) => {
    const parte = html("div", null, "grupo-de-numeros");
    parte.style.setProperty("--quantos", numeros.length);
    parte.append(html("h4", nome), bloco("", ...numeros));
    return parte;
  };
  const aEsperar = [numero(situacao.pendentes.length, "para decidir", "", "", "bus"), ...(novidades ? [numero(novidades, novidades === 1 ? "novidade" : "novidades", "", "", "bus")] : [])];
  if (situacao.pendentes.length) aEsperar[0].classList.add("espera");
  caixa.append(grupo("Acervo", numero(nos.length, nos.length === 1 ? "artigo" : "artigos", "", ""), numero(nos.length - fora, "em uso", "sim", ""),
      numero(fora, "fora de uso", "nao", ""), numero(nos.filter(n => textoDe(n) === "falta").length, "sem texto", "", "", "art", "falta")),
    grupo("Leitura", numero(nos.filter(jaLido).length, "já lidos", "", "sim"), numero(nos.filter(essencial).length, "essenciais", "", "essencial"), numero(nos.filter(jaFichado).length, "fichados", "", "fichado")),
    grupo("Pendências", ...aEsperar));
  return caixa;
}
