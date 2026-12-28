const ALTURA_ANO = 58, MARGEM_TEMPO = 70, PASSOS_TEMPO = 150, MINIMO_EM_COMUM = 3;
const MEIA_LARGURA_ARTIGO = 58, MEIA_LARGURA_DESVIO = 9;
const { evolucao } = DADOS;
// So as ligacoes diretas ficam sempre visiveis; as outras aparecem ao escolher um artigo
const ligacoesNoTempo = evolucao.ligacoes.map(l => ({ ...l, discreta: !l.direta && !l.principal }));
const comLigacao = new Set(evolucao.ligacoes.flatMap(l => [l.de, l.para]));
const noCaminho = new Set(evolucao.principal);

/**
 * Uma linha por ano, do mais antigo ao mais novo; na horizontal, cada artigo fica perto dos que se ligam a ele.
 * Ligacao que pula anos ganha um ponto de desvio em cada linha pulada, para nao passar por cima de outro artigo.
 */
function calculaLinhaDoTempo(W, H) {
  const soltos = nos.filter(n => !comLigacao.has(n.id)), vivos = nos.filter(n => comLigacao.has(n.id));
  const anos = [...new Set(vivos.map(n => n.ano))].sort((a, b) => a - b);
  const faixa = alturaDaFaixa(soltos, W);
  const passo = Math.max(ALTURA_ANO, (H - faixa - 20) / Math.max(anos.length, 1));
  const esquerda = MARGEM_TEMPO + 50, direita = W - 60, meio = (esquerda + direita) / 2;
  const linhas = anos.map((ano, i) => ({ ano, y: 32 + i * passo, pontos: [] }));
  const cria = (i, meia) => {
    const q = { x: meio, y: linhas[i].y, meia, puxoes: [] };
    linhas[i].pontos.push(q);
    return q;
  };
  const p = [], rotas = new Map(), linhaDe = n => anos.indexOf(n.ano);
  vivos.forEach(n => p[n.id] = cria(linhaDe(n), MEIA_LARGURA_ARTIGO));
  ligacoesNoTempo.filter(l => !l.discreta).forEach(l => {
    const i = linhaDe(nos[l.de]), j = linhaDe(nos[l.para]), sentido = Math.sign(j - i), desvios = [];
    for (let k = i + sentido; sentido && k !== j; k += sentido) desvios.push(cria(k, MEIA_LARGURA_DESVIO));
    rotas.set(l, desvios);
    const rota = [p[l.de], ...desvios, p[l.para]], forca = l.principal ? 6 : 1;
    rota.slice(1).forEach((q, k) => { q.puxoes.push([rota[k], forca]); rota[k].puxoes.push([q, forca]); });
  });
  linhas.forEach(l => l.pontos.forEach((q, i) => q.x = meio + (i - (l.pontos.length - 1) / 2) * 60));
  for (let t = 0; t < PASSOS_TEMPO; t++) (t % 2 ? [...linhas].reverse() : linhas).forEach(l => {
    l.pontos.forEach(q => {
      const peso = q.puxoes.reduce((s, [, f]) => s + f, 0);
      q.x = (q.x + q.puxoes.reduce((s, [o, f]) => s + o.x * f, 0) / peso) / 2;
    });
    separa(l.pontos, esquerda, direita);
  });
  const altura = 20 + anos.length * passo + faixa;
  posicionaSoltos(p, soltos, W, altura, faixa);
  return { posicoes: p, rotas, temSoltos: soltos.length > 0, yFaixa: altura - faixa + 12, altura, linhas };
}

/** Garante a distancia minima entre vizinhos da mesma linha, sem sair da area. Mexe o menos possivel no grupo. */
function separa(pontos, esquerda, direita) {
  pontos.sort((a, b) => a.x - b.x);
  const vaos = pontos.slice(1).map((q, i) => q.meia + pontos[i].meia), total = vaos.reduce((s, v) => s + v, 0);
  const aperto = Math.min(1, (direita - esquerda) / (total || 1)), desejado = pontos.map(q => q.x);
  pontos.slice(1).forEach((q, i) => q.x = Math.max(q.x, pontos[i].x + vaos[i] * aperto));
  const sobra = pontos.reduce((s, q, i) => s + q.x - desejado[i], 0) / pontos.length;
  pontos.forEach(q => q.x -= sobra);
  pontos.forEach((q, i) => q.x = Math.max(q.x, i ? pontos[i - 1].x + vaos[i - 1] * aperto : esquerda));
  for (let i = pontos.length - 1; i >= 0; i--)
    pontos[i].x = Math.min(pontos[i].x, i < pontos.length - 1 ? pontos[i + 1].x - vaos[i] * aperto : direita);
}

function desenhaAnos(linhas, W) {
  return linhas.flatMap(({ ano, y }) => [
    svg("line", { x1: MARGEM_TEMPO, x2: W - 16, y1: y, y2: y, class: "guia" }),
    svg("text", { x: 16, y: y + 4, class: "faixa" }, ano)]);
}

function curvaNoTempo(a, b, folga, desvios = []) {
  if (a.y === b.y) {
    const lado = Math.sign(a.x - b.x);
    return `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${a.y - 46} ${b.x + lado * folga * .7} ${b.y - folga * .7}`;
  }
  const desce = b.y > a.y, chegada = { x: b.x, y: desce ? b.y - folga : b.y + folga + 14 };
  let anterior = a, caminho = `M${a.x} ${a.y}`;
  [...desvios, chegada].forEach(q => {
    const meio = (anterior.y + q.y) / 2;
    caminho += `C${anterior.x} ${meio} ${q.x} ${meio} ${q.x} ${q.y}`;
    anterior = q;
  });
  return caminho;
}

function mostraCaminho(ficha) {
  ficha.append(html("h2", "Caminho principal"));
  if (!evolucao.principal.length) {
    ficha.append(html("p", "Nenhum artigo do acervo cita outro.", "s"));
    return;
  }
  ficha.append(html("p", "A rota de citações mais percorrida entre os artigos deste acervo. É uma ordem de leitura sugerida: "
    + "ela não mede qualidade e não vê artigos que você ainda não incluiu.", "s"));
  if (evolucao.retiradas.length)
    ficha.append(html("p", `Citações em círculo: ${evolucao.retiradas.length} ficaram fora da linha do tempo.`));
  listaArtigos(ficha, "Ordem de leitura", evolucao.principal.map(id => ({ id })));
  listaArtigos(ficha, "Fora do caminho, com base parecida", parecidosComOCaminho().slice(0, MAIS_PROXIMOS).map(({ id, par, peso, parte }) => ({
    id, extra: ` (${Math.round(parte * 100)}% das referências em comum com ${nos[par].curto})`, dica: `${peso} de ${nos[id].nrefs} referências` })));
  ficha.append(html("p", "Citar as mesmas fontes sugere assunto próximo, não que o artigo seja dispensável. Leia o resumo antes de descartar.", "s"));
}

function parecidosComOCaminho() {
  return nos.filter(n => !noCaminho.has(n.id)).flatMap(n => {
    const pares = comuns.filter(e => e.peso >= MINIMO_EM_COMUM && (e.de === n.id && noCaminho.has(e.para) || e.para === n.id && noCaminho.has(e.de)));
    if (!pares.length) return [];
    const maior = pares.reduce((a, b) => b.peso > a.peso ? b : a);
    return [{ id: n.id, par: maior.de === n.id ? maior.para : maior.de, peso: maior.peso, parte: maior.peso / n.nrefs }];
  }).sort((a, b) => b.parte - a.parte);
}
