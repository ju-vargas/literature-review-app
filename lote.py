"""Classifica os resumos que faltam e gera pagina/matriz.js. O que ja foi classificado nao gasta de novo."""
import json
from concurrent.futures import ThreadPoolExecutor
from classificar import AQUI, PERGUNTAS, classificar

MODELO = "haiku"
nos = json.loads((AQUI / "dados/grafo.json").read_text())["nos"]


def roda(n):
    try:
        return n, classificar(n["curto"], "resumo", n["titulo"] + "\n\n" + n["resumo"], MODELO)
    except Exception as e:
        return n, e


com = [n for n in nos if n["resumo"]]
print("sem resumo:", [n["curto"] for n in nos if not n["resumo"]])
with ThreadPoolExecutor(2) as ex:
    feitos = list(ex.map(roda, com))
matriz, toks = {}, 0
for n, r in feitos:
    if isinstance(r, Exception):
        print("ERRO", n["curto"], r); continue
    toks += sum(r["uso"].get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"))
    if r["problemas"]:
        print("CONFERIR", n["curto"], r["problemas"])
    matriz[n["doi"]] = r
for arq in (AQUI / "dados/classificacao").glob(f"*__completo__{MODELO}.json"):  # texto completo vale mais que resumo
    r = json.loads(arq.read_text())
    matriz[next(n["doi"] for n in nos if n["curto"] == r["id"])] = r
limpa = {d: {k: r[k] for k in ("tipo", "modelo", "respostas", "problemas")} for d, r in matriz.items()}
(AQUI / "pagina/matriz.js").write_text("const MATRIZ = " + json.dumps(limpa, ensure_ascii=False, indent=1).replace("</", "<\\/") + ";\n")
print(len(limpa), "classificados;", toks, "tokens nos resumos (inclui os ja feitos)")
for p in PERGUNTAS:
    v = [r["respostas"][p]["resposta"] for r in limpa.values()]
    print(f"{p:20}", {k: v.count(k) for k in ("sim", "nao", "nao_informado")})
