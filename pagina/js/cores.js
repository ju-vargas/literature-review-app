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
const GRUPOS = {
  pastas: TEMAS.map((t, i) => ({ nome: nomeTema(t), artigos: new Set(nos.filter(n => n.tema === t).map(n => n.id)), ...aparencia(i) })),
  linhas: [
    ...linhasDePesquisa.grupos.map((g, i) => ({ ...g, artigos: new Set(g.artigos), ...aparencia(i) })),
    { nome: "Na fronteira", artigos: new Set(linhasDePesquisa.fronteira), forma: FORMAS[4], cor: "var(--neutra1)",
      explica: "Mudam de grupo conforme o cálculo." },
    { nome: "Sem grupo", artigos: new Set(linhasDePesquisa.sem_grupo), forma: FORMAS[5], cor: "var(--neutra2)",
      explica: "Têm menos de duas referências em comum com qualquer outro artigo." },
  ].filter(g => g.artigos.size),
};

const grupoDe = (n, criterio = estado.cores) => GRUPOS[criterio].find(g => g.artigos.has(n.id));
const estaOculto = n => estado.gruposOcultos.has(grupoDe(n));
const simbolo = (grupo, r) => svg("path", { d: grupo.forma(r), fill: grupo.cor });
