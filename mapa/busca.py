"""Busca os termos aprovados e guarda os artigos achados ate a pessoa aceitar ou recusar cada um."""
import json
from datetime import date, timedelta
from mapa import termos, versoes
from mapa.bases import BASES, Limite, busca_artigos
from mapa.classificacao import le_nos
from mapa.config import BUSCAS, CANDIDATOS, GRAFO, GRUPOS, INCLUIDOS, GERADOS, RECUSADOS
from mapa.saida import grava, grava_js, para_json
from mapa.textos import norm

JANELA_DAS_NOVIDADES = timedelta(days=365)
TITULO_CURTO_DEMAIS = 20
DO_INCLUIDO = ("doi", "titulo", "ano", "autores", "veiculo", "citado", "resumo", "outros_dois", "pdf_aberto")  # a coleta usa o que as bases dela nao tiverem
ACEITAR, RECUSAR, REABRIR = "aceitar", "recusar", "reabrir"


def le_json(arquivo, vazio):
    return json.loads(arquivo.read_text()) if arquivo.exists() else vazio


def le_incluidos():
    return le_json(INCLUIDOS, [])


def le_recusados():
    """Um item pode ser so o DOI, sem motivo nem data."""
    return [r if isinstance(r, dict) else dict(doi=r, motivo="", quando=None) for r in le_json(RECUSADOS, [])]


def le_candidatos():
    return le_json(CANDIDATOS, [])


def le_grupos():
    return le_json(GRUPOS, dict(temas=[], artigos={}))


def publica_candidatos():
    grava_js(GERADOS / "candidatos.js", CANDIDATOS=le_candidatos(), GRUPOS_DA_BUSCA=le_grupos())


def chaves(artigo):
    """DOI e titulo: a mesma obra pode ter um DOI no arXiv e outro na revista."""
    titulo = norm(artigo["titulo"])
    return [c for c in (artigo["doi"], *artigo.get("outros_dois", []), titulo if len(titulo) >= TITULO_CURTO_DEMAIS else None) if c]


def chaves_da_base():
    nos = le_nos() if GRAFO.exists() else []
    return {c for a in [*nos, *le_incluidos()] for c in chaves(a)}


def versoes_repetidas():
    """Candidatos que sao o preprint de outro candidato, ou de artigo da base, segundo a pessoa."""
    conhecidos, dois = chaves_da_base(), {a["doi"] for a in le_candidatos()}
    return {de for de, para in versoes.le_versoes()[versoes.MESMA] if de in dois and (para in dois or para in conhecidos)}


def pendentes():
    base, fora = chaves_da_base(), {r["doi"] for r in le_recusados()} | versoes_repetidas()
    return [a for a in le_candidatos() if a["doi"] not in fora and base.isdisjoint(chaves(a))]


def registra(termo, achados):
    """Junta os achados aos candidatos e devolve as contagens da busca. Sem DOI nao entra: a coleta precisa dele."""
    candidatos, base = le_candidatos(), chaves_da_base()
    dono = {c: a for a in candidatos for c in chaves(a)}
    decididos = {r["doi"] for r in [*le_recusados(), *le_incluidos()]}
    contagem = dict(termo=termo, quando=str(date.today()), bases={}, novos=0, duplicados=0, ja_na_base=0, sem_doi=0)
    for a in achados:
        a = dict(a)
        registros = a.pop("registros", None) or {b: 1 for b in a["bases"]}
        for b, quantos in registros.items():
            contagem["bases"][b] = contagem["bases"].get(b, 0) + quantos
        quantos = sum(registros.values())
        if not a["doi"] or not base.isdisjoint(chaves(a)):
            contagem["ja_na_base" if a["doi"] else "sem_doi"] += quantos
            continue
        igual = next((dono[c] for c in chaves(a) if c in dono), None)
        if not igual:
            igual = a | dict(termos=[], desde=str(date.today()))
            candidatos.append(igual)
            contagem["novos"] += 1
            quantos -= 1
        elif igual["doi"] not in decididos:  # a decisao guardada continua valendo para o DOI antigo
            troca_no_grupo(versoes.junta_dois(igual, a), igual["doi"])
        contagem["duplicados"] += quantos
        igual.update(termos=list(dict.fromkeys([*igual["termos"], termo])), bases=list(dict.fromkeys([*igual["bases"], *a["bases"]])), resumo=igual["resumo"] or a["resumo"], pdf_aberto=igual.get("pdf_aberto") or a.get("pdf_aberto"))
        dono.update({c: igual for c in chaves(a)})
    grava(CANDIDATOS, para_json(candidatos))
    publica_candidatos()
    grava(BUSCAS, para_json([*le_json(BUSCAS, []), contagem]))
    return contagem


def troca_no_grupo(antigo, novo):
    grupos = le_grupos()
    if antigo in grupos["artigos"]:
        grupos["artigos"][novo] = grupos["artigos"].pop(antigo)
        grava(GRUPOS, para_json(grupos))


def confere_versoes():
    """Procura preprints com titulo mudado entre a base e os candidatos nao recusados."""
    recusados = {r["doi"] for r in le_recusados()}
    return versoes.guarda_duvidas([*(le_nos() if GRAFO.exists() else []), *le_incluidos(), *(a for a in le_candidatos() if a["doi"] not in recusados)])


class Rodada:
    """Uma passada pelos termos. A base que atinge o limite sai da rodada, para nao esperar de novo a cada termo."""
    def __init__(self):
        self.paradas, self.falhas = set(), 0

    def busca(self, termo, bases, desde=None):
        """Devolve (quantos achados, bases que faltam)."""
        disponiveis = [b for b in bases if b not in self.paradas]
        achados, falhas = busca_artigos(termo, desde, disponiveis)
        for base, erro in falhas.items():
            print(f"AVISO: {base}: {erro}" + ("; fica para a proxima busca" if isinstance(erro, Limite) else ""))
        self.paradas |= {b for b, erro in falhas.items() if isinstance(erro, Limite)}
        faltam = [b for b in bases if b in falhas or b not in disponiveis]
        self.falhas += bool(faltam)
        contagem = registra(termo, achados)
        novos, sem_doi = contagem["novos"], contagem["sem_doi"]
        print(f"  {len(achados)} achados, {novos} novos" + (f", {sem_doi} sem DOI ficaram de fora" if sem_doi else ""))
        return len(achados), faltam

    def termina(self, total):
        if duvidas := confere_versoes():
            print(len(duvidas), "pares de versoes para voce conferir")
        if self.falhas:
            raise SystemExit(f"{self.falhas} de {total} termos ficaram sem alguma base; o resto foi salvo. Busque de novo mais tarde para completar.")


def busca_pendentes():
    """Cada termo e gravado assim que termina; na proxima vez, so as bases que faltaram sao consultadas."""
    fila, rodada = termos.por_buscar(), Rodada()
    if not fila:
        raise SystemExit("Nenhum termo aprovado espera busca.")
    for i, t in enumerate(fila, 1):
        print(f"{i} de {len(fila)}: {t['termo']}")
        achados, faltam = rodada.busca(t["termo"], t["faltam"])
        termos.atualiza(t["termo"], faltam=faltam, achados=t["achados"] + achados, buscado=str(date.today()))
    rodada.termina(len(fila))


def termos_e_buscas():
    """Os termos, com os achados dos que so passaram por Buscar novidades ou pelos alertas; a busca completa deles ainda falta."""
    recentes = {b["termo"]: sum(b["bases"].values()) for b in le_json(BUSCAS, [])}
    return [t | dict(recentes=None if t["buscado"] else recentes.get(t["termo"])) for t in termos.le_termos()]


def busca_novidades():
    fila, desde, rodada = termos.aprovados(), date.today() - JANELA_DAS_NOVIDADES, Rodada()
    for i, t in enumerate(fila, 1):
        print(f"{i} de {len(fila)}: {t['termo']}")
        rodada.busca(t["termo"], list(BASES), desde)
    rodada.termina(len(fila))


def decide(dois, decisao, motivo=""):
    """Aceitar poe na lista de incluidos; o artigo entra no mapa na proxima coleta. Reabrir desfaz as duas decisoes."""
    artigos = {a["doi"]: a for a in le_candidatos()}
    escolhidos = set(dois)
    if not escolhidos or not escolhidos <= artigos.keys() | {i["doi"] for i in le_incluidos()} or decisao not in (ACEITAR, RECUSAR, REABRIR):
        raise ValueError("Artigo ou decisão desconhecida. Recarregue a página.")
    incluidos, recusados = [i for i in le_incluidos() if i["doi"] not in escolhidos], [r for r in le_recusados() if r["doi"] not in escolhidos]
    if decisao == ACEITAR:
        incluidos += [{k: artigos[d][k] for k in DO_INCLUIDO if k in artigos[d]} for d in dict.fromkeys(dois) if d in artigos]
    elif decisao == RECUSAR:
        recusados += [dict(doi=d, motivo=motivo.strip(), quando=str(date.today())) for d in dict.fromkeys(dois)]
    grava(INCLUIDOS, para_json(incluidos))
    grava(RECUSADOS, para_json(recusados))
