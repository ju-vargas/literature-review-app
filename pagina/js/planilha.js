const RESPOSTAS_NA_PLANILHA = { sim: "sim", nao: "não", nao_informado: "não informado", falta: "" };
const COLUNAS_DA_PLANILHA = [
  ["Título", n => n.titulo], ["Autores", n => n.autores.join("; ")], ["Ano", n => n.ano], ["Veículo", n => n.veiculo], ["DOI", n => n.doi],
  ["Citação LaTeX", n => n.latex && `\\cite{${n.latex.chave}}`], ["BibTeX", n => n.latex?.bibtex],
  ["Em uso", n => foraDeUso(n) ? "não" : "sim"], ["Já li", n => jaLido(n) ? "sim" : "não"], ["Essencial", n => essencial(n) ? "sim" : "não"], ["Fichado", n => jaFichado(n) ? "sim" : "não"], ["Texto disponível", n => TEXTO_DISPONIVEL[textoDe(n)].nome], ["Assunto", n => grupoDe(n, "temas").nome], ["Fontes em comum", n => grupoDe(n, "linhas").nome],
  ["Citações no total", n => n.citado], ["Texto lido pela IA", n => classificacao(n)?.tipo],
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

function baixaCsv(artigos) {
  const a = html("a"), hoje = new Date().toLocaleDateString("sv"); // sv: AAAA-MM-DD
  a.href = URL.createObjectURL(new Blob(["\ufeff" + montaCsv(artigos)], { type: "text/csv" })); // \ufeff: o Excel le os acentos
  a.download = `artigos-${hoje}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
