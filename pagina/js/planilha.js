const RESPOSTAS_NA_PLANILHA = { sim: "yes", nao: "no", nao_informado: "not stated", falta: "" };
const COLUNAS_DA_PLANILHA = [
  ["Title", n => n.titulo], ["Authors", n => n.autores.join("; ")], ["Year", n => n.ano], ["Venue", n => n.veiculo], ["DOI", n => n.doi],
  ["LaTeX citation", n => n.latex && `\\cite{${n.latex.chave}}`], ["BibTeX", n => n.latex?.bibtex],
  ["In use", n => foraDeUso(n) ? "no" : "yes"], ["Already read", n => jaLido(n) ? "yes" : "no"], ["Essential", n => essencial(n) ? "yes" : "no"], ["Notes taken", n => jaFichado(n) ? "yes" : "no"], ["Text available", n => TEXTO_DISPONIVEL[textoDe(n)].nome], ["Topic", n => grupoDe(n, "temas").nome], ["Labels", n => etiquetasDe(n).map(e => e.nome).join("; ")], ["Shared sources", n => grupoDe(n, "linhas").nome],
  ["Total citations", n => n.citado], ["Text read by AI", n => TIPOS_DE_LEITURA[classificacao(n)?.tipo]],
];

/** O apostrofo impede que a planilha execute como formula um texto vindo das bases. Entrada BibTeX fica como esta. */
function celulaCsv(valor) {
  const texto = String(valor ?? "");
  return `"${(/^([=+\-\t\r]|@(?!\w+\{))/.test(texto) ? "'" + texto : texto).replaceAll('"', '""')}"`;
}

function montaCsv(artigos) {
  const colunas = [...COLUNAS_DA_PLANILHA, ...PERGUNTAS.map(p => [p.nome, n => RESPOSTAS_NA_PLANILHA[resposta(n, p.id)]])];
  const linhas = [colunas.map(([nome]) => nome), ...artigos.map(n => colunas.map(([, valor]) => valor(n)))];
  return linhas.map(l => l.map(celulaCsv).join(",")).join("\r\n") + "\r\n";
}

function montaBib(artigos) {
  return artigos.map(n => n.latex.bibtex + "\n").join("\n");
}

function baixaCsv(artigos) {
  baixaArquivo("\ufeff" + montaCsv(artigos), "csv", "text/csv"); // \ufeff: o Excel le os acentos
}

function baixaBib(artigos) {
  baixaArquivo(montaBib(artigos), "bib", "application/x-bibtex");
}

function baixaArquivo(texto, extensao, tipo) {
  const a = html("a"), hoje = new Date().toLocaleDateString("sv"); // sv: AAAA-MM-DD
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = `articles-${hoje}.${extensao}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
