const poligono = (lados, r, inicio) => "M" + Array.from({ length: lados }, (_, i) => {
  const a = inicio + i * 2 * Math.PI / lados;
  return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
}).join("L") + "z";

// Uma forma por grupo: a cor sozinha nao basta para separar seis grupos
const FORMAS = [
  r => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`,
  r => poligono(4, r * 1.2, Math.PI / 4),
  r => poligono(3, r * 1.35, -Math.PI / 2),
  r => poligono(4, r * 1.25, 0),
  r => poligono(6, r * 1.1, 0),
  r => poligono(3, r * 1.35, Math.PI / 2),
];

// Do setimo grupo em diante a forma se repete com outra cor; o par so se repete depois de 36 grupos
const CORES = 6;
const aparencia = i => ({ forma: FORMAS[i % FORMAS.length], cor: `var(--c${(i + Math.floor(i / FORMAS.length)) % CORES})` });

const { linhas: linhasDePesquisa } = DADOS;
// temas.js so existe depois de rodar classificar
const { temas, artigos: temaDoArtigo } = typeof DIVISAO === "undefined" ? { temas: [], artigos: {} } : DIVISAO;
const artigosDoTema = i => new Set(nos.filter(n => (temaDoArtigo[chave(n)] ?? null) === i).map(n => n.id));
const GRUPOS = {
  temas: [
    ...temas.map((t, i) => ({ nome: t.nome, explica: t.descricao, artigos: artigosDoTema(i), ...aparencia(i) })),
    { nome: "No topic yet", artigos: artigosDoTema(null), forma: FORMAS[5], cor: "var(--neutra2)",
      explica: "They are new or do not fit the current topics." },
  ].filter(g => g.artigos.size),
  linhas: [
    ...linhasDePesquisa.grupos.map((g, i) => ({ ...g, artigos: new Set(g.artigos), ...aparencia(i) })),
    { nome: "On the border", artigos: new Set(linhasDePesquisa.fronteira), forma: FORMAS[4], cor: "var(--neutra1)",
      explica: "They change groups from one run of the calculation to another." },
    { nome: "No group", artigos: new Set(linhasDePesquisa.sem_grupo), forma: FORMAS[5], cor: "var(--neutra2)",
      explica: "They share fewer than two references with any other article." },
  ].filter(g => g.artigos.size),
};

const grupoDe = (n, criterio = estado.cores) => GRUPOS[criterio].find(g => g.artigos.has(n.id));
const estaOculto = n => estado.gruposOcultos.has(grupoDe(n));
const simbolo = (grupo, r) => svg("path", { d: grupo.forma(r), fill: grupo.cor });

/** O simbolo do grupo em um icone solto, para botoes, titulos e listas. O nome vem escrito ao lado ou em dica. */
function iconeDoGrupo(grupo, lado = 16) {
  const icone = svg("svg", { width: lado, height: lado, viewBox: "-9 -9 18 18", "aria-hidden": true });
  icone.append(simbolo(grupo, 6));
  return icone;
}

/** Um grupo escrito em uma linha: o simbolo e o nome. */
function nomeComSimbolo(grupo, classe) {
  const linha = html("div", null, "com-simbolo " + classe);
  linha.append(iconeDoGrupo(grupo), html("span", grupo.nome));
  return linha;
}
