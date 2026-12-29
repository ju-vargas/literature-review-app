"""Registro de cada chamada ao Claude e as bases, comum a todos os projetos, e os limites que cada servico informa."""
import json, os, re, subprocess
from collections import defaultdict
from datetime import datetime, timedelta
from urllib.parse import urlsplit
from mapa.config import PROJETO, RAIZ
from mapa.projetos import PROJETOS

REGISTRO = PROJETOS / "uso.jsonl"  # sem enderecos, termos nem chaves
CLAUDE = "Claude"
SERVICOS = {"api.openalex.org": "OpenAlex", "api.crossref.org": "Crossref", "api.semanticscholar.org": "Semantic Scholar", "export.arxiv.org": "arXiv"}
SEMANA = timedelta(days=7)
ESPERA_DO_PLANO = 30
TOKENS_DE_ENTRADA = ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")
LIMITE_DO_PLANO = re.compile(r"^(Current [^:\n]+): (\d+)% used(.*)$", re.M)


def agora():
    return datetime.now().replace(microsecond=0)


def guarda(**campos):
    """Uma linha por chamada, em uma escrita so: varias linhas de execucao e processos gravam aqui ao mesmo tempo."""
    linha = json.dumps(dict(quando=agora().isoformat(), projeto=PROJETO) | campos, ensure_ascii=False) + "\n"
    try:
        REGISTRO.parent.mkdir(parents=True, exist_ok=True)
        with open(REGISTRO, "ab", buffering=0) as f:
            f.write(linha.encode())
    except OSError as e:  # a resposta ja foi paga e nao pode se perder por causa do registro
        print(f"WARNING: usage not recorded: {e}")


def numero(texto):
    return int(texto) if str(texto).isdigit() else None


def registra_resposta(url, resposta):
    """Devolve a propria resposta. Os limites vem nos cabecalhos, e cada base tem os seus."""
    cabecalhos = {k.lower(): v for k, v in getattr(resposta, "headers", {}).items()}
    campos = dict(limite=numero(cabecalhos.get("x-ratelimit-limit")), restam=numero(cabecalhos.get("x-ratelimit-remaining")))
    segundos = numero(cabecalhos.get("x-ratelimit-reset") or cabecalhos.get("retry-after"))
    if segundos is not None:
        campos["volta"] = (agora() + timedelta(seconds=segundos)).isoformat()
    if "x-rate-limit-limit" in cabecalhos:
        campos["ritmo"] = f"{cabecalhos['x-rate-limit-limit']} per {cabecalhos.get('x-rate-limit-interval', '1s')}"
    guarda(servico=SERVICOS.get(urlsplit(url).hostname, urlsplit(url).hostname), status=resposta.status_code, **{k: v for k, v in campos.items() if v is not None})
    return resposta


def registra_claude(skill, modelo, resposta):
    uso = resposta.get("usage") or {}
    guarda(servico=CLAUDE, skill=skill, modelo=modelo, erro=bool(resposta.get("is_error")), entrada=sum(uso.get(k) or 0 for k in TOKENS_DE_ENTRADA),
           saida=uso.get("output_tokens") or 0, custo=resposta.get("total_cost_usd") or 0)


def le_registro():
    linhas = []
    for linha in REGISTRO.read_text().splitlines() if REGISTRO.exists() else []:
        try:
            linhas.append(json.loads(linha))
        except ValueError:  # o computador desligou no meio da escrita
            continue
    return linhas


def conta(linhas):
    hoje, semana = agora().date().isoformat(), (agora() - SEMANA).isoformat()
    return dict(hoje=sum(x["quando"] >= hoje for x in linhas), semana=sum(x["quando"] >= semana for x in linhas), total=len(linhas))


def resumo_da_base(linhas):
    ultima = linhas[-1] if linhas else {}
    limite = next((x for x in reversed(linhas) if "limite" in x), {})
    if limite.get("volta", "") <= agora().isoformat():  # o limite ja recomecou; o que restava nao vale mais
        limite = {}
    return conta(linhas) | dict(recusadas=sum(x["status"] == 429 for x in linhas), ultima=ultima.get("quando"), status=ultima.get("status"),
                                limite=limite.get("limite"), restam=limite.get("restam"), volta=limite.get("volta"),
                                ritmo=next((x["ritmo"] for x in reversed(linhas) if "ritmo" in x), None))


def soma_claude(linhas):
    return {campo: sum(x[campo] for x in linhas) for campo in ("entrada", "saida", "custo")} | dict(chamadas=len(linhas), erros=sum(x["erro"] for x in linhas))


def resumo_do_claude(linhas):
    semana, por_acao = (agora() - SEMANA).isoformat(), defaultdict(list)
    for x in linhas:
        por_acao[x["skill"], x["modelo"]].append(x)
    acoes = [dict(skill=skill, modelo=modelo, **soma_claude(xs)) for (skill, modelo), xs in por_acao.items()]
    return dict(semana=soma_claude([x for x in linhas if x["quando"] >= semana]), total=soma_claude(linhas), ultima=linhas[-1]["quando"] if linhas else None,
                acoes=sorted(acoes, key=lambda a: -a["custo"]))


def resumo():
    por_servico, linhas = defaultdict(list), le_registro()
    for x in linhas:
        por_servico[x["servico"]].append(x)
    return dict(desde=linhas[0]["quando"] if linhas else None, claude=resumo_do_claude(por_servico[CLAUDE]), bases={nome: resumo_da_base(por_servico[nome]) for nome in SERVICOS.values()})


def ambiente_do_claude():
    """Sem chave de API: usa somente o plano da conta logada."""
    return {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN") and not k.startswith("CLAUDECODE")}


def le_plano():
    """O /usage roda dentro do Claude Code e nao gasta o plano. O resto do texto dele cita outros projetos e nao vai para a pagina."""
    comando = ["claude", "-p", "/usage", "--output-format", "json", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence"]
    try:
        r = subprocess.run(comando, stdin=subprocess.DEVNULL, capture_output=True, text=True, cwd=RAIZ, env=ambiente_do_claude(), timeout=ESPERA_DO_PLANO)
        resposta = json.loads(r.stdout)
    except FileNotFoundError:
        return dict(limites=[], erro="Claude Code was not found on this computer.")
    except subprocess.TimeoutExpired:
        return dict(limites=[], erro="Claude Code took too long to answer.")
    except ValueError:
        resposta = {}
    texto = str(resposta.get("result")) if resposta.get("local_command") == "usage" else ""
    limites = [dict(nome=nome, usado=int(usado), volta=resto.partition("resets ")[2]) for nome, usado, resto in LIMITE_DO_PLANO.findall(texto)]
    return dict(limites=limites, erro="" if limites else "Claude Code did not report the plan limits. See them with /usage, in Claude Code.")
