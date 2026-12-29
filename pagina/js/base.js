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
