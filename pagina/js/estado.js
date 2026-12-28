const { nos, citacoes, comuns } = DADOS;
const NOMES_RESPOSTAS = { sim: "sim", nao: "não", nao_informado: "?", falta: "–" };

const estado = { modo: "ini", selecionado: null, cores: "temas", gruposOcultos: new Set(), filtros: {}, filtroUso: "", filtroLeitura: "", paraBaixar: new Set(), duvida: "", mostrando: "novos" };

const $ = seletor => document.querySelector(seletor);

function svg(tag, atributos = {}, texto) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in atributos) e.setAttribute(k, atributos[k]);
  if (texto != null) e.textContent = texto;
  return e;
}

function html(tag, texto, classe) {
  const e = document.createElement(tag);
  if (texto != null) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

const chave = n => n.doi || "t:" + n.titulo; // igual a chave_artigo, no Python
const classificacao = n => MATRIZ[chave(n)];
const resposta = (n, pergunta) => classificacao(n)?.respostas[pergunta]?.resposta || "falta";
const marca = r => html("span", NOMES_RESPOSTAS[r], "r " + r);

const textoBuscado = () => $("#q").value.trim().toLowerCase();
const casaComBusca = (n, busca) =>
  !busca || [n.titulo, n.resumo, n.curto, ...n.autores].join(" ").toLowerCase().includes(busca);
