const { nos, citacoes, comuns } = DADOS;

const estado = { modo: "ini", selecionado: null, cores: "temas", gruposOcultos: new Set(), filtros: {}, filtroUso: "", filtroLeitura: "", filtroTexto: "", filtroEtiqueta: "", paraBaixar: new Set(), paraComparar: new Set(), duvida: "", rascunho: "", periodo: { de: "", ate: "", quantos: "", ordem: "proximos", minimo: "" }, dobras: new Set(), abas: {}, modoDaDuvida: "perguntar", leitor: null, antesDoLeitor: "art", zoomDoLeitor: "page-width", explicacao: null, grupoDoTrecho: "", editandoColunas: false, ordemDaTriagem: "termos", filtroDaTriagem: "todos", ordemDasDecisoes: "novos", ordemDaLista: "novos", ordemDoImpacto: "" };

const chave = n => n.doi || "t:" + n.titulo; // igual a chave_artigo, no Python
const classificacao = n => MATRIZ[chave(n)];
const TIPOS_DE_LEITURA = { resumo: "abstract", completo: "full text" };
const resposta = (n, pergunta) => classificacao(n)?.respostas[pergunta]?.resposta || "falta";

const textoBuscado = () => $("#q").value.trim().toLowerCase();
const casaComBusca = (n, busca) =>
  !busca || [n.titulo, n.resumo, n.curto, ...n.autores, ...etiquetasDe(n).map(e => e.nome)].join(" ").toLowerCase().includes(busca);
