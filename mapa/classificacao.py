"""Chama as skills do projeto e classifica um artigo com a /classificar-artigo, usando o login local do Claude Code."""
import hashlib, json, os, re, subprocess, unicodedata
from concurrent.futures import ThreadPoolExecutor
from mapa.config import CLASSIFICACOES, GRAFO, IDS_PERGUNTAS, RAIZ, SKILL
from mapa.saida import grava, para_json
from mapa.textos import limpa_doi

ITEM = {"type": "object", "additionalProperties": False, "required": ["resposta", "trecho", "justificativa"],
        "properties": {"resposta": {"enum": ["sim", "nao", "nao_informado"]}, "trecho": {"type": "string"}, "justificativa": {"type": "string"}}}
ESQUEMA = {"type": "object", "additionalProperties": False, "required": IDS_PERGUNTAS, "properties": {p: ITEM for p in IDS_PERGUNTAS}}
ESPERA = 150
SEM_CLAUDE = "MAPA_SEM_CLAUDE"  # o servidor liga nas acoes que nao podem gastar o plano


def le_nos():
    return json.loads(GRAFO.read_text())["nos"]


def chave_artigo(no):
    """Identidade estavel do artigo. O nome curto nao serve: as letras a/b mudam quando entra um artigo novo."""
    return no["doi"] or "t:" + no["titulo"]


def texto_do_resumo(no):
    return no["titulo"] + "\n\n" + no["resumo"]


def versao_skill():
    return hashlib.sha256(SKILL.read_bytes()).hexdigest()[:12]


def arquivo(chave, tipo, modelo):
    return CLASSIFICACOES / f"{re.sub(r'[^A-Za-z0-9.]+', '_', chave)[:120]}__{tipo}__{modelo}.json"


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


def chama_skill(skill, entrada, modelo, esquema=ESQUEMA, espera=ESPERA):
    if os.environ.get(SEM_CLAUDE):
        raise RuntimeError("Esta acao nao pode usar o Claude. Nada foi enviado.")
    # sem chave de API: usa somente o plano da conta logada
    env = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN") and not k.startswith("CLAUDECODE")}
    comando = ["claude", "-p", "--model", modelo, "--output-format", "json", "--json-schema", json.dumps(esquema), "--tools=",
               "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--permission-prompts", "none"]
    r = subprocess.run(comando, input=f"/{skill} {entrada}",
                       capture_output=True, text=True, cwd=RAIZ, env=env, timeout=espera)
    try:
        resposta = json.loads(r.stdout)
    except json.JSONDecodeError:
        raise RuntimeError((r.stderr or r.stdout)[:500])
    if resposta.get("is_error") or "structured_output" not in resposta:
        raise RuntimeError(str(resposta.get("result"))[:500])
    return resposta


def classificar(chave, tipo, texto, modelo, refazer=False):
    """Reaproveita o que ja foi classificado. Com refazer, repete so o que veio de outra versao da skill."""
    saida = arquivo(chave, tipo, modelo)
    if saida.exists():
        salvo = json.loads(saida.read_text())
        if not refazer or salvo["skill"] == versao_skill():
            return salvo
    print(f"Claude ({modelo}): classificando {chave}, {tipo}")
    r = chama_skill("classificar-artigo", f"tipo: {tipo}\n<artigo>\n{texto}\n</artigo>", modelo)
    res = dict(chave=chave, skill=versao_skill(), tipo=tipo, modelo=modelo, respostas=r["structured_output"], uso=r.get("usage"), ms=r.get("duration_ms"))
    res["problemas"] = problemas(res["respostas"], texto, tipo)
    CLASSIFICACOES.mkdir(parents=True, exist_ok=True)
    grava(saida, para_json(res))
    return res


def classifica_texto_completo(doi, texto, modelo):
    chave = limpa_doi(doi)
    if chave not in {chave_artigo(n) for n in le_nos()}:
        raise SystemExit(f"DOI fora da pesquisa: {chave}. Nada foi enviado ao Claude.")
    return classificar(chave, "completo", texto, modelo)


def classifica_varios(pedidos, em_paralelo, **opcoes):
    """Recebe tuplas (chave, tipo, texto, modelo). Um erro vira resultado, para nao perder os outros artigos."""
    def tenta(pedido):
        try:
            return classificar(*pedido, **opcoes)
        except Exception as e:
            return e

    with ThreadPoolExecutor(em_paralelo) as ex:
        return list(ex.map(tenta, pedidos))


def tokens(resultado):
    return sum(resultado["uso"].get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"))
