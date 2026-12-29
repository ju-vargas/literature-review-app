// A chave so vem preenchida quando a pagina e aberta por "python3 -m mapa abrir"
const CHAVE_DA_SESSAO = $("meta[name=chave]").content;
const temServidor = !!CHAVE_DA_SESSAO;

async function pede(rota, corpo) {
  let r;
  try {
    r = await fetch("/api/" + rota, { method: corpo ? "POST" : "GET", headers: { "X-Chave": CHAVE_DA_SESSAO }, body: corpo && JSON.stringify(corpo) });
  } catch {
    throw new Error("O programa foi encerrado. Rode python3 -m mapa abrir e recarregue a página.");
  }
  const dados = await r.json();
  if (!r.ok) throw new Error(dados.erro);
  return dados;
}

function botao(texto, classe, aoClicar) {
  const b = html("button", texto, classe);
  b.type = "button";
  b.onclick = aoClicar;
  return b;
}

/** Abre a janela com o conteudo dado. So o meio rola; o titulo e os botoes, depois do de fechar, ficam sempre a vista. */
function abreDialogo(titulo, conteudo, botoes = [], { larga = false, fechar = "Fechar", claude = false } = {}) {
  const d = $("#dialogo"), pe = html("div", null, "pe"), cabeca = html("div", null, "cabeca"), corpo = html("div", null, "corpo"), nome = html("h2", titulo);
  nome.id = "titulo-dialogo";
  d.setAttribute("aria-labelledby", nome.id);
  cabeca.append(nome, ...(claude ? [html("span", "Claude", "selo")] : []));
  corpo.append(...conteudo);
  d.className = [larga && "larga", claude && "claude"].filter(Boolean).join(" ");
  pe.append(botao(fechar, "", () => d.close()), ...botoes);
  d.replaceChildren(cabeca, corpo, pe);
  if (!d.open) d.showModal();
}
