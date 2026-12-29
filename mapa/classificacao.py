"""Chama as skills do projeto e classifica um artigo com a /classificar-artigo, usando o login local do Claude Code."""
import hashlib, json, os, re, subprocess, unicodedata
from collections import namedtuple
from concurrent.futures import ThreadPoolExecutor
from mapa.colunas import INICIAIS, ativas
from mapa.config import CLASSIFICACOES, GRAFO, RAIZ, SKILL
from mapa.saida import grava, para_json
from mapa.textos import limpa_doi

ITEM = {"type": "object", "additionalProperties": False, "required": ["resposta", "trecho", "justificativa"],
        "properties": {"resposta": {"enum": ["sim", "nao", "nao_informado"]}, "trecho": {"type": "string"}, "justificativa": {"type": "string"}}}
# a skill de hoje, em ingles, faz as mesmas perguntas com as mesmas regras: resposta da primeira versao vale para ela
SKILL_COM_PERGUNTAS, SKILL_EQUIVALENTE = "a55c21874abd", "192e45c9cc11"
ESPERA = 150
Leitura = namedtuple("Leitura", "chave tipo texto modelo")  # um artigo a ler; tipo: resumo ou completo
SEM_CLAUDE = "MAPA_SEM_CLAUDE"  # o servidor liga nas acoes que nao podem gastar o plano


def le_nos():
    return json.loads(GRAFO.read_text())["nos"]


def chave_artigo(no):
    """Identidade estavel do artigo. O nome curto nao serve: as letras a/b mudam quando entra um artigo novo."""
    return no["doi"] or "t:" + no["titulo"]


def texto_do_resumo(no):
    return no["titulo"] + "\n\n" + no["resumo"]


def esquema_das_respostas(perguntas):
    ids = [p["id"] for p in perguntas]
    return {"type": "object", "additionalProperties": False, "required": ids, "properties": {i: ITEM for i in ids}}


def resumo_do_texto(texto):
    return hashlib.sha256(texto.encode()).hexdigest()[:12]


def versao(pergunta, skill=None):
    return f"{skill or resumo_do_texto(SKILL.read_text())}-{resumo_do_texto(pergunta['texto'])}"


def le_salvo(chave, tipo, modelo):
    saida = arquivo(chave, tipo, modelo)
    if not saida.exists():
        return None
    salvo = json.loads(saida.read_text())
    if "versoes" not in salvo:
        skill = salvo.pop("skill")
        salvo["versoes"] = {p["id"]: versao(p, SKILL_EQUIVALENTE if skill == SKILL_COM_PERGUNTAS else skill) for p in INICIAIS}
    return salvo


def perguntas_que_faltam(salvo, perguntas, refazer=False):
    """Com refazer, entram tambem as respondidas com outra versao da skill."""
    if not salvo:
        return perguntas
    return [p for p in perguntas if p["id"] not in salvo["respostas"] or (refazer and salvo["versoes"].get(p["id"]) != versao(p))]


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
            erros.append(f"{p}: excerpt is not in the text")
        if not t and (r["resposta"] == "sim" or (r["resposta"] == "nao" and tipo == "resumo")):
            erros.append(f"{p}: '{r['resposta']}' without an excerpt")
    return erros


def chama_skill(skill, entrada, modelo, esquema, espera=ESPERA):
    if os.environ.get(SEM_CLAUDE):
        raise RuntimeError("This action cannot use Claude. Nothing was sent.")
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


def pedido(perguntas, tipo, texto):
    lista = "\n".join(f"- `{p['id']}`: {p['texto']}" for p in perguntas)
    return f"tipo: {tipo}\n<perguntas>\n{lista}\n</perguntas>\n<artigo>\n{texto}\n</artigo>"


def classificar(leitura, refazer=False, perguntas=None):
    """Pergunta so o que ainda nao foi respondido para este artigo; sem perguntas, usa as colunas da matriz."""
    chave, tipo, texto, modelo = leitura
    salvo = le_salvo(chave, tipo, modelo)
    faltam = perguntas_que_faltam(salvo, ativas() if perguntas is None else perguntas, refazer)
    if not faltam:
        return salvo or dict(chave=chave, tipo=tipo, modelo=modelo, respostas={}, versoes={}, problemas=[], uso={}, ms=0)
    print(f"Claude ({modelo}): classifying {chave}, {'full text' if tipo == 'completo' else 'abstract'}, {len(faltam)} questions")
    r = chama_skill("classificar-artigo", pedido(faltam, tipo, texto), modelo, esquema_das_respostas(faltam))
    novas, antes = r["structured_output"], salvo or dict(respostas={}, versoes={}, problemas=[])
    res = dict(chave=chave, tipo=tipo, modelo=modelo, respostas=antes["respostas"] | novas, versoes=antes["versoes"] | {p["id"]: versao(p) for p in faltam},
               problemas=[e for e in antes["problemas"] if e.split(":")[0] not in novas] + problemas(novas, texto, tipo),
               uso=r.get("usage"), ms=r.get("duration_ms"))
    CLASSIFICACOES.mkdir(parents=True, exist_ok=True)
    grava(arquivo(chave, tipo, modelo), para_json(res))
    return res


def classifica_texto_completo(doi, texto, modelo):
    chave = limpa_doi(doi)
    if chave not in {chave_artigo(n) for n in le_nos()}:
        raise SystemExit(f"DOI not in the project: {chave}. Nothing was sent to Claude.")
    return classificar(Leitura(chave, "completo", texto, modelo))


def classifica_varios(leituras, em_paralelo, **opcoes):
    """Um erro vira resultado, para nao perder os outros artigos."""
    def tenta(leitura):
        try:
            return classificar(leitura, **opcoes)
        except Exception as e:
            return e

    with ThreadPoolExecutor(em_paralelo) as ex:
        return list(ex.map(tenta, leituras))


def tokens(resultado):
    return sum(resultado["uso"].get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"))
