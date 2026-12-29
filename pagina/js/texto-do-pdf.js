// Do texto da pagina a posicao no PDF, e de volta. As posicoes ficam em coordenadas do PDF, que nao mudam com o zoom
const LETRAS_EM_VOLTA = 200, LETRAS_DO_ENTORNO = 1500, COMECO_PARA_ACHAR = 40;

/** O texto corrido da pagina e onde comeca cada no de texto. */
function mapaDaPagina(camada) {
  const partes = [], caminho = document.createTreeWalker(camada, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let texto = "";
  while (caminho.nextNode()) {
    const no = caminho.currentNode;
    if (no.nodeName === "BR") texto += "\n";
    if (no.nodeType !== Node.TEXT_NODE) continue;
    partes.push({ no, inicio: texto.length });
    texto += no.data;
  }
  return { texto, partes };
}

/** [comeco, fim] da selecao no texto da pagina, ou null. */
function selecaoNoTexto({ partes }, faixa) {
  const tocadas = partes.filter(({ no }) => faixa.intersectsNode(no));
  if (!tocadas.length) return null;
  const primeira = tocadas[0], ultima = tocadas.at(-1);
  const comeco = primeira.inicio + (primeira.no === faixa.startContainer ? faixa.startOffset : 0);
  const fim = ultima.inicio + (ultima.no === faixa.endContainer ? faixa.endOffset : ultima.no.length);
  return fim > comeco ? [comeco, fim] : null;
}

/** Um retangulo por linha de texto: os pedacos vizinhos da mesma linha se juntam. */
function juntaNaLinha(retangulos) {
  const linhas = [];
  for (const r of retangulos) {
    const l = linhas.at(-1), altura = Math.min(r.bottom - r.top, l ? l.bottom - l.top : 0);
    const mesmaLinha = l && Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top) > altura / 2;
    if (mesmaLinha && r.left - l.right < altura * 1.5 && l.left - r.right < altura * 1.5)
      Object.assign(l, { left: Math.min(l.left, r.left), right: Math.max(l.right, r.right), top: Math.min(l.top, r.top), bottom: Math.max(l.bottom, r.bottom) });
    else linhas.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  return linhas;
}

function retangulosNoPdf({ viewport }, camada, { partes }, [comeco, fim]) {
  const achados = [], origem = camada.getBoundingClientRect(), escala = viewport.width / origem.width;
  for (const { no, inicio } of partes) {
    const de = Math.max(0, comeco - inicio), ate = Math.min(no.length, fim - inicio);
    if (de >= ate || !no.data.slice(de, ate).trim()) continue;
    const pedaco = document.createRange();
    pedaco.setStart(no, de);
    pedaco.setEnd(no, ate);
    achados.push(...[...pedaco.getClientRects()].filter(r => r.width && r.height));
  }
  return juntaNaLinha(achados).map(({ left, right, top, bottom }) => {
    const a = viewport.convertToPdfPoint((left - origem.left) * escala, (top - origem.top) * escala), b = viewport.convertToPdfPoint((right - origem.left) * escala, (bottom - origem.top) * escala);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map(v => Math.round(v * 100) / 100);
  });
}

/** Tira as quebras de linha. O hifen no fim da linha so fica se a palavra aparece com ele em outro ponto do artigo. */
function textoCorrido(texto, artigo = "") {
  return texto.replace(/\0/g, "").replace(/[\uFB00-\uFB06]/g, c => c.normalize("NFKC"))
    .replace(/(\p{L}+)-[^\S\n]*\n\s*(\p{Ll}+)/gu, (_, a, b) => artigo.includes(`${a}-${b}`) ? `${a}-${b}` : a + b)
    .replace(/\s+/g, " ").trim();
}

/** So letras e numeros, como achatar(), no Python, com a posicao de cada um no texto original. */
function achata(texto) {
  let letras = "";
  const onde = [];
  for (let i = 0; i < texto.length; i++) {
    for (const c of texto[i].normalize("NFKC").toLowerCase()) if (/[\p{L}\p{N}]/u.test(c)) {
      letras += c;
      onde.push(i);
    }
  }
  return { letras, onde };
}

/** [comeco, fim] no texto da pagina. O que vem antes desempata textos repetidos; sem o texto inteiro, vale o comeco dele. */
function achaNoTexto(texto, procurado, antes = "") {
  const { letras, onde } = achata(texto), alvo = achata(procurado).letras, previo = achata(antes).letras;
  if (!alvo) return null;
  const comPrevio = previo ? letras.indexOf(previo + alvo) : -1;
  let comeco = comPrevio >= 0 ? comPrevio + previo.length : letras.indexOf(alvo), tamanho = alvo.length;
  if (comeco < 0 && alvo.length > COMECO_PARA_ACHAR) {
    comeco = letras.indexOf(alvo.slice(0, COMECO_PARA_ACHAR));
    tamanho = COMECO_PARA_ACHAR;
  }
  return comeco < 0 ? null : [onde[comeco], onde[comeco + tamanho - 1] + 1];
}
