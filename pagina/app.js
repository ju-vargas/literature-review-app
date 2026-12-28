const $ = s => document.querySelector(s), NS = "http://www.w3.org/2000/svg", { nos, citacoes, comuns } = DADOS;
const TEMAS = [...new Set(nos.map(n => n.tema))].sort();
const NOMES = { "Cholesky": "Cholesky", "decentralized architecture": "Arquitetura descentralizada", "hardware implementation": "Hardware",
  "inversion avoidance": "Sem inversão explícita", "matrix equalization": "Equalização", "noise covariance estimation": "Covariância do ruído" };
// Uma forma por tema: a cor sozinha nao basta para separar seis temas
const poli = (k, r, a0) => "M" + Array.from({ length: k }, (_, i) => { const a = a0 + i * 2 * Math.PI / k; return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; }).join("L") + "z";
const FORMAS = [r => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, r => poli(4, r * 1.2, Math.PI / 4), r => poli(3, r * 1.35, -Math.PI / 2),
  r => poli(4, r * 1.25, 0), r => poli(6, r * 1.1, 0), r => poli(3, r * 1.35, Math.PI / 2)];
let modo = "cit", sel = null, oculto = new Set(), pos = [];
const citadoPor = nos.map(n => citacoes.filter(e => e.para === n.id).length);
const chave = n => n.doi || "t:" + n.titulo; // igual a chave_artigo, no Python
const raio = n => 7 + 2.2 * Math.sqrt(citadoPor[n.id]);
const arestas = () => modo === "cit" ? citacoes : comuns.filter(e => e.peso >= +$("#min").value);

function el(tag, attrs = {}, texto) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (texto != null) e.textContent = texto; return e; }
function h(tag, texto, cls) { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (cls) e.className = cls; return e; }

function layout(ars, W, H) {
  const lig = new Set(ars.flatMap(e => [e.de, e.para])), sos = nos.filter(n => !lig.has(n.id)), viv = nos.filter(n => lig.has(n.id));
  const colunas = Math.max(1, Math.floor((W - 40) / 130)), linhas = Math.ceil(sos.length / colunas), faixa = sos.length ? 60 + linhas * 52 : 30, h2 = H - faixa;
  const p = nos.map((n, i) => ({ x: W / 2 + Math.cos(i * 2.4) * (30 + i * 6), y: h2 / 2 + Math.sin(i * 2.4) * (20 + i * 5) }));
  const k = 0.8 * Math.sqrt(W * h2 / Math.max(viv.length, 1));
  for (let t = 0; t < 600; t++) {
    const d = viv.map(() => [0, 0]), ix = new Map(viv.map((n, i) => [n.id, i])), T = 26 * (1 - t / 600) + .3;
    viv.forEach((a, i) => viv.forEach((b, j) => { if (i >= j) return;
      let dx = p[a.id].x - p[b.id].x || .1, dy = p[a.id].y - p[b.id].y || .1, m = Math.hypot(dx, dy), f = k * k / m;
      if (Math.abs(dx) < 105 && Math.abs(dy) < 44) f += 260; // espaco para os rotulos
      d[i][0] += dx / m * f; d[i][1] += dy / m * f; d[j][0] -= dx / m * f; d[j][1] -= dy / m * f; }));
    ars.forEach(e => { const i = ix.get(e.de), j = ix.get(e.para), dx = p[e.de].x - p[e.para].x, dy = p[e.de].y - p[e.para].y, m = Math.hypot(dx, dy) || .1, f = m * m / k * .28;
      d[i][0] -= dx / m * f; d[i][1] -= dy / m * f; d[j][0] += dx / m * f; d[j][1] += dy / m * f; });
    viv.forEach((n, i) => { const q = p[n.id]; d[i][0] += (W / 2 - q.x) * .5; d[i][1] += (h2 / 2 - q.y) * .9;
      const m = Math.hypot(...d[i]) || 1, s = Math.min(m, T) / m;
      q.x = Math.min(W - 60, Math.max(60, q.x + d[i][0] * s)); q.y = Math.min(h2 - 34, Math.max(26, q.y + d[i][1] * s)); });
  }
  const c = Math.min(sos.length, colunas) || 1;
  sos.forEach((n, i) => p[n.id] = { x: (W / c) * (i % c + .5), y: H - faixa + 40 + Math.floor(i / c) * 52 });
  return { p, sos: sos.length, yFaixa: H - faixa + 12 };
}

function desenha() {
  const { width: W, height: H } = $("#g").getBoundingClientRect(), ars = arestas(), L = layout(ars, W, H), g = $("#mundo"); pos = L.p; g.replaceChildren();
  ars.forEach(e => { const l = el("path", { class: "ar", "stroke-width": modo === "cit" ? 1.2 : Math.min(6, 1 + e.peso / 5) }); if (modo === "cit") l.setAttribute("marker-end", "url(#seta)"); l.e = e; g.append(l); });
  if (L.sos) g.append(el("text", { x: 16, y: L.yFaixa, class: "faixa" }, modo === "cit" ? "Sem citação de ou para outro artigo do acervo (têm referências coletadas)" : "Abaixo do mínimo de referências em comum"));
  nos.forEach(n => { const i = TEMAS.indexOf(n.tema), q = el("g", { class: "no", tabindex: 0, role: "button", "aria-label": n.curto + ": " + n.titulo }); q.n = n;
    q.append(el("circle", { r: 18, fill: "transparent" }), el("path", { d: FORMAS[i](raio(n)), fill: `var(--c${i})` }), el("text", { y: raio(n) + 14 }, n.curto + (n.nrefs ? "" : " (sem dados)")));
    q.onpointerdown = ev => { q.setPointerCapture(ev.pointerId); q.arr = true; q.x0 = ev.clientX; q.y0 = ev.clientY; q.moveu = false; }; q.onpointerup = () => q.arr = false;
    q.onpointermove = ev => { const b = $("#g").getBoundingClientRect(); if (q.arr && (q.moveu ||= Math.hypot(ev.clientX - q.x0, ev.clientY - q.y0) > 4)) { pos[n.id] = { x: ev.clientX - b.left, y: ev.clientY - b.top }; move(); }
      const d = $("#dica"); d.textContent = `${n.titulo} (${n.veiculo || "sem veículo"}, ${n.ano})`; d.style.display = "block";
      d.style.left = Math.min(ev.clientX - b.left + 14, W - 330) + "px"; d.style.top = Math.min(ev.clientY - b.top + 14, H - 80) + "px"; };
    q.onpointerleave = () => $("#dica").style.display = "none";
    q.onclick = () => { if (!q.moveu) escolhe(n.id); }; q.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); escolhe(n.id); } }; g.append(q); });
  $("#nota").textContent = modo === "cit" ? "Seta: quem cita aponta para quem é citado. Tamanho: quantos artigos do acervo o citam." : "Linha mais grossa: mais referências em comum. Tamanho: quantos artigos do acervo o citam.";
  move(); realca();
}
function move() {
  document.querySelectorAll(".no").forEach(q => q.setAttribute("transform", `translate(${pos[q.n.id].x} ${pos[q.n.id].y})`));
  document.querySelectorAll(".ar").forEach(l => { const a = pos[l.e.de], b = pos[l.e.para], m = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = raio(nos[l.e.para]) * 1.2 + 3;
    l.setAttribute("d", `M${a.x} ${a.y}L${b.x - (b.x - a.x) / m * r} ${b.y - (b.y - a.y) / m * r}`); });
}
function realca() {
  if (modo === "mat") { linhas(); return; }
  const t = $("#q").value.trim().toLowerCase(), viz = new Set([sel]);
  if (sel != null) arestas().forEach(e => { if (e.de === sel) viz.add(e.para); if (e.para === sel) viz.add(e.de); });
  const casa = n => !t || [n.titulo, n.resumo, n.curto, ...n.autores].join(" ").toLowerCase().includes(t);
  document.querySelectorAll(".no").forEach(q => { q.style.display = oculto.has(q.n.tema) ? "none" : ""; q.classList.toggle("sel", q.n.id === sel);
    q.classList.toggle("apaga", !casa(q.n) || (sel != null && !t && !viz.has(q.n.id))); });
  document.querySelectorAll(".ar").forEach(l => { const m = l.e.de === sel || l.e.para === sel; l.style.display = [l.e.de, l.e.para].some(i => oculto.has(nos[i].tema)) ? "none" : "";
    l.classList.toggle("viva", m); l.classList.toggle("apaga", (sel != null && !m) || !!t); });
}
function escolhe(i) { sel = sel === i ? null : i; ficha(); realca(); }
function lista(f, titulo, itens) {
  f.append(h("h3", `${titulo} (${itens.length})`)); const u = h("ul");
  itens.forEach(([i, extra, dica]) => { const li = h("li"), b = h("button", `${nos[i].curto}${extra || ""}: ${nos[i].titulo}`); if (dica) b.title = dica; b.onclick = () => { sel = null; escolhe(i); }; li.append(b); u.append(li); });
  f.append(itens.length ? u : h("p", "Nenhum.", "s"));
}
function ficha() {
  const f = $("#ficha"); f.replaceChildren(); f.scrollTop = 0;
  if (sel == null) { f.append(h("h2", `${nos.length} artigos`), h("p", "Clique em um artigo para abrir a ficha.", "s"));
    TEMAS.forEach(t => lista(f, NOMES[t] || t, nos.filter(n => n.tema === t).sort((a, b) => b.ano - a.ano).map(n => [n.id]))); return; }
  const n = nos[sel], volta = h("button", "Voltar à lista"); volta.onclick = () => escolhe(sel);
  const links = h("p"), link = (t, u) => { const a = h("a", t); a.href = u; a.target = "_blank"; a.rel = "noopener"; links.append(a, " "); };
  if (n.doi) link("Página do artigo", "https://doi.org/" + encodeURI(n.doi)); link("Abrir PDF", n.pdf);
  f.append(volta, h("p"), h("h2", n.titulo), h("p", n.autores.join(", ")), h("p", `${n.veiculo || "Veículo não informado"}, ${n.ano}`, "s"), h("p", `Tema: ${NOMES[n.tema] || n.tema}. Citado ${n.citado} vezes no total.`, "s"), links,
    h("h3", "Resumo"), h("p", n.resumo || "As bases abertas não trazem o resumo deste artigo.", n.resumo ? "" : "s"));
  const c = MATRIZ[chave(n)];
  f.append(h("h3", "As 6 perguntas"), h("p", c ? `Respondido por IA (${c.modelo}) lendo ${c.tipo === "completo" ? "o texto completo" : "só o resumo"}. Confira o trecho antes de citar.` : "Não classificado: as bases não trazem o resumo.", "s"));
  if (c) Object.entries(PERG).forEach(([p, nome]) => { const r = c.respostas[p], x = h("p"); x.append(marca(r.resposta), " ", h("b", nome)); f.append(x, h("p", r.justificativa, "s")); if (r.trecho) f.append(h("blockquote", r.trecho));
    if (c.problemas.some(e => e.startsWith(p + ":"))) f.append(h("p", "Atenção: esta resposta não passou na conferência do trecho.")); });
  lista(f, "Cita, neste acervo", citacoes.filter(e => e.de === sel).map(e => [e.para]));
  lista(f, "Citado por, neste acervo", citacoes.filter(e => e.para === sel).map(e => [e.de]));
  lista(f, "Mais referências em comum", comuns.filter(e => e.de === sel || e.para === sel).sort((a, b) => b.peso - a.peso).slice(0, 8).map(e => [e.de === sel ? e.para : e.de, ` (${e.peso})`, e.titulos.join("\n")]));
}
TEMAS.forEach((t, i) => { const b = h("button"); b.setAttribute("aria-pressed", true); const s = el("svg", { width: 18, height: 18, viewBox: "-9 -9 18 18" }); s.append(el("path", { d: FORMAS[i](6), fill: `var(--c${i})` }));
  b.append(s, NOMES[t] || t); b.onclick = () => { oculto.has(t) ? oculto.delete(t) : oculto.add(t); b.setAttribute("aria-pressed", !oculto.has(t)); realca(); }; $("#temas").append(b); });
const PERG = { ruido_colorido: "Ruído colorido", descentralizado: "Descentralizado", inversao_explicita: "Inversão explícita",
  fpga_asic: "FPGA ou ASIC", ponto_fixo_ser: "Ponto fixo em SER/BER", prazo_coerencia: "Prazo pela coerência" };
const RESP = { sim: "sim", nao: "não", nao_informado: "?" }, filtros = {};
const resp = (n, p) => MATRIZ[chave(n)]?.respostas[p].resposta || "nao_informado";
const nsim = n => Object.keys(PERG).filter(p => resp(n, p) === "sim").length;
const marca = r => h("span", RESP[r], "r " + r);
let linhas = () => {};
function matriz() {
  const t = h("table"), cab = h("tr"), corpo = h("tbody"), cont = h("p", "", "s"), th0 = h("thead");
  cab.append(h("th", "Artigo"), h("th", "Lido"));
  Object.entries(PERG).forEach(([p, nome]) => { const th = h("th", nome), s = h("select"); s.setAttribute("aria-label", "Filtrar: " + nome);
    [["", "todos"], ["sim", "sim"], ["nao", "não"], ["nao_informado", "não informado"], ["talvez", "sim ou não informado"]].forEach(([v, x]) => { const o = h("option", x); o.value = v; s.append(o); });
    s.value = filtros[p] || ""; s.onchange = () => { filtros[p] = s.value; linhas(); }; th.append(s); cab.append(th); });
  th0.append(cab); t.append(th0, corpo); $("#matriz").replaceChildren(cont, t);
  linhas = () => {
    const q = $("#q").value.trim().toLowerCase();
    const viz = nos.filter(n => !oculto.has(n.tema) && (!q || [n.titulo, n.resumo, n.curto, ...n.autores].join(" ").toLowerCase().includes(q)) &&
      Object.entries(filtros).every(([p, f]) => !f || (f === "talvez" ? resp(n, p) !== "nao" : resp(n, p) === f))).sort((x, y) => nsim(y) - nsim(x) || y.ano - x.ano);
    cont.textContent = `${viz.length} de ${nos.length} artigos, dos que têm mais "sim" aos que têm menos. "?" quer dizer que o texto lido não informa, não que a resposta é "não".`;
    const tcc = h("tr", null, "tcc"); tcc.append(h("td", "Seu TCC"), h("td", ""));
    Object.keys(PERG).forEach(() => { const d = h("td"); d.append(marca("sim")); tcc.append(d); });
    corpo.replaceChildren(tcc, ...viz.map(n => { const tr = h("tr", null, n.id === sel ? "sel" : ""), c = h("td"), b = h("button", n.curto); b.title = n.titulo; c.append(b);
      tr.append(c, h("td", MATRIZ[chave(n)]?.tipo || "nada", "s"));
      Object.keys(PERG).forEach(p => { const d = h("td"); d.append(marca(resp(n, p))); tr.append(d); }); tr.onclick = () => escolhe(n.id); return tr; }));
  };
  linhas();
}
function troca(m) { modo = m; $("#mt").setAttribute("aria-pressed", m === "mat"); $("#matriz").hidden = m !== "mat";
  if (m === "mat") { ["#mc", "#mr"].forEach(x => $(x).setAttribute("aria-pressed", false)); $("#lm").hidden = true; matriz(); ficha(); return; }
  $("#mc").setAttribute("aria-pressed", m === "cit"); $("#mr").setAttribute("aria-pressed", m === "ref"); $("#lm").hidden = m === "cit"; desenha(); ficha(); }
$("#mc").onclick = () => troca("cit"); $("#mr").onclick = () => troca("ref"); $("#mt").onclick = () => troca("mat");
$("#min").oninput = () => { $("#vm").textContent = $("#min").value; desenha(); }; $("#q").oninput = realca;
let tr; addEventListener("resize", () => { clearTimeout(tr); tr = setTimeout(() => modo !== "mat" && desenha(), 150); });
ficha(); desenha();
