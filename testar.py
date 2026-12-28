"""Compara a skill com um gabarito escrito antes de rodar. So usa resumos abertos e a versao do arXiv."""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from classificar import AQUI, PERGUNTAS, classificar, problemas

S, N, I = "sim", "nao", "nao_informado"
SI = (N, I)  # as duas leituras sao aceitaveis pelo resumo
GABARITO = {
    ("Zhao 2025", "resumo"): (S, S, I, SI, I, I),
    ("Zhao 2021", "resumo"): (S, S, I, SI, I, I),
    ("Kulkarni 2021", "resumo"): (I, S, SI, S, I, I),
    ("Ingemarsson 2016", "resumo"): (I, I, S, S, I, I),
    ("Li 2017b", "resumo"): (I, S, SI, S, I, I),
    ("Zhao 2021", "completo"): (S, S, S, N, N, N),
}
nos = {n["curto"]: n for n in json.loads((AQUI / "dados/grafo.json").read_text())["nos"]}


def roda(x):
    (ident, tipo), modelo = x
    texto = (AQUI / "dados/abertos/zhao2021_arxiv.txt").read_text() if tipo == "completo" else nos[ident]["titulo"] + "\n\n" + nos[ident]["resumo"]
    try:
        return x, classificar(ident, tipo, texto, modelo)
    except Exception as e:
        return x, e


for modelo in ("sonnet", "haiku"):
    certos = total = toks = 0
    with ThreadPoolExecutor(3) as ex:
        for (chave, _), r in ex.map(roda, [(k, modelo) for k in GABARITO]):
            if isinstance(r, Exception):
                print("ERRO", modelo, chave, r); continue
            u = r["uso"]; t = sum(u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")); toks += t
            for p, ok in zip(PERGUNTAS, GABARITO[chave]):
                dado = r["respostas"][p]; total += 1
                if dado["resposta"] in (ok if isinstance(ok, tuple) else (ok,)):
                    certos += 1
                else:
                    print(f"  DIFERE {modelo} {chave} {p}: esperado {ok}, veio {dado['resposta']} | {dado['trecho'][:160]} | {dado['justificativa']}")
            print(f"{modelo:7} {chave[0]:17} {chave[1]:9} {t:6} tokens {r['ms']/1000:5.1f}s problemas: {r['problemas']}")
    print(f"== {modelo}: {certos}/{total} iguais ao gabarito, {toks} tokens\n")

falso = {p: dict(resposta=S, trecho="we implemented the design on a quantum FPGA") for p in PERGUNTAS[:1]} | {PERGUNTAS[1]: dict(resposta=S, trecho="")}
print("verificador com trechos falsos:", problemas(falso, "texto qualquer", "resumo"))
