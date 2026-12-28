"""Classifica um artigo com a skill /classificar-artigo, usando o login local do Claude Code.

Uso: python3 classificar.py <id> <resumo|completo> <arquivo.txt> [modelo]
"""
import json, os, re, subprocess, sys, unicodedata
from pathlib import Path

AQUI = Path(__file__).parent
PERGUNTAS = ["ruido_colorido", "descentralizado", "inversao_explicita", "fpga_asic", "ponto_fixo_ser", "prazo_coerencia"]
ITEM = {"type": "object", "additionalProperties": False, "required": ["resposta", "trecho", "justificativa"],
        "properties": {"resposta": {"enum": ["sim", "nao", "nao_informado"]}, "trecho": {"type": "string"}, "justificativa": {"type": "string"}}}
ESQUEMA = {"type": "object", "additionalProperties": False, "required": PERGUNTAS, "properties": {p: ITEM for p in PERGUNTAS}}


def achatar(t):
    """Ignora espacos, hifens e quebras de linha, que mudam na extracao do PDF."""
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", t)).lower()


def problemas(respostas, texto, tipo):
    base, erros = achatar(texto), []
    for p, r in respostas.items():
        t = achatar(r["trecho"])
        if t and t not in base:
            erros.append(f"{p}: trecho nao existe no texto")
        if not t and (r["resposta"] == "sim" or (r["resposta"] == "nao" and tipo == "resumo")):
            erros.append(f"{p}: '{r['resposta']}' sem trecho")
    return erros


def classificar(ident, tipo, texto, modelo="haiku"):
    saida = AQUI / "dados/classificacao" / f"{re.sub(r'[^A-Za-z0-9.]+', '_', ident)}__{tipo}__{modelo}.json"
    if saida.exists():
        return json.loads(saida.read_text())
    # sem chave de API: usa somente o plano da conta logada
    env = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN") and not k.startswith("CLAUDECODE")}
    r = subprocess.run(["claude", "-p", "--model", modelo, "--output-format", "json", "--json-schema", json.dumps(ESQUEMA),
                        "--tools=", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--permission-prompts", "none"],
                       input=f"/classificar-artigo tipo: {tipo}\n<artigo>\n{texto}\n</artigo>", capture_output=True, text=True, cwd=AQUI, env=env, timeout=150)
    try:
        j = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise RuntimeError((r.stderr or r.stdout)[:500])
    if j.get("is_error") or "structured_output" not in j:
        raise RuntimeError(str(j.get("result"))[:500])
    res = dict(id=ident, tipo=tipo, modelo=modelo, respostas=j["structured_output"], uso=j.get("usage"), ms=j.get("duration_ms"))
    res["problemas"] = problemas(res["respostas"], texto, tipo)
    saida.write_text(json.dumps(res, ensure_ascii=False, indent=1))
    return res


if __name__ == "__main__":
    ident, tipo, arq, *resto = sys.argv[1:]
    print(json.dumps(classificar(ident, tipo, Path(arq).read_text(), *resto), ensure_ascii=False, indent=1))
