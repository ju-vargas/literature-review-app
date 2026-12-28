const { nos, citacoes, comuns } = DADOS;
const TEMAS = [...new Set(nos.map(n => n.tema))].sort();
const NOMES_TEMAS = {
  "Cholesky": "Cholesky",
  "decentralized architecture": "Arquitetura descentralizada",
  "hardware implementation": "Hardware",
  "inversion avoidance": "Sem inversão explícita",
  "matrix equalization": "Equalização",
  "noise covariance estimation": "Covariância do ruído",
};
const NOMES_RESPOSTAS = { sim: "sim", nao: "não", nao_informado: "?" };

const estado = { modo: "cit", selecionado: null, cores: "pastas", gruposOcultos: new Set(), filtros: {} };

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

const nomeTema = tema => NOMES_TEMAS[tema] || tema;
const chave = n => n.doi || "t:" + n.titulo; // igual a chave_artigo, no Python
const classificacao = n => MATRIZ[chave(n)];
const resposta = (n, pergunta) => classificacao(n)?.respostas[pergunta].resposta || "nao_informado";
const marca = r => html("span", NOMES_RESPOSTAS[r], "r " + r);

const textoBuscado = () => $("#q").value.trim().toLowerCase();
const casaComBusca = (n, busca) =>
  !busca || [n.titulo, n.resumo, n.curto, ...n.autores].join(" ").toLowerCase().includes(busca);
