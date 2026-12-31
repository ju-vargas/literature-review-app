"""Busca os termos aprovados e guarda os artigos achados ate a pessoa aceitar ou recusar cada um."""
import json, re
from datetime import date, timedelta
from mapa import termos, versoes
from mapa.bases import BASES, MAIS_PROXIMOS, ORDENS, PROXIMOS, RESULTADOS, Limite, busca_artigos
from mapa.classificacao import le_nos
from mapa.config import BUSCAS, CANDIDATOS, GRAFO, GRUPOS, INCLUIDOS, GERADOS, RECUSADOS
from mapa.saida import grava, grava_js, para_json
from mapa.textos import norm

JANELA_DAS_NOVIDADES = timedelta(days=365)
TITULO_CURTO_DEMAIS = 20
MAIOR_MINIMO = 100_000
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


def chaves_de(artigos):
    return {c for a in artigos for c in chaves(a)}


def nos_do_mapa():
    return le_nos() if GRAFO.exists() else []


def chaves_da_base():
    return chaves_de([*nos_do_mapa(), *le_incluidos()])


def versoes_repetidas():
    """Candidatos que sao o preprint de outro candidato, ou de artigo da base, segundo a pessoa."""
    conhecidos, dois = chaves_da_base(), {a["doi"] for a in le_candidatos()}
    return {de for de, para in versoes.le_versoes()[versoes.MESMA] if de in dois and (para in dois or para in conhecidos)}


def de_saida(nos):
    """Os que entraram no mapa pela busca e perderam o aceite. So saem dele na proxima coleta; os que tem PDF ficam."""
    aceitos = chaves_de(le_incluidos())
    return [n for n in nos if not n.get("pdf") and aceitos.isdisjoint(chaves(n))]


def pendentes():
    """Quem perdeu o aceite volta a esperar decisao na hora, mesmo que ainda esteja no mapa."""
    nos = nos_do_mapa()
    saem = de_saida(nos)
    base = chaves_de([*(n for n in nos if n not in saem), *le_incluidos()])
    fora = {r["doi"] for r in le_recusados()} | versoes_repetidas()
    return [a for a in le_candidatos() if a["doi"] not in fora and base.isdisjoint(chaves(a))]


def le_periodo(texto):
    """De "2018-2022", "2018-" ou "-2022" para o primeiro e o ultimo dia. Vazio: todos os anos."""
    if not texto.strip():
        return None, None
    anos = re.fullmatch(r"((?:19|20)[0-9]{2})?-((?:19|20)[0-9]{2})?", texto.strip())
    if not anos or not any(anos.groups()):
        raise ValueError("Write the period with four-digit years, such as 2018-2022, 2018- or -2022.")
    de, ate = (int(ano) if ano else None for ano in anos.groups())
    if de and ate and de > ate:
        raise ValueError("The first year of the period comes after the last one.")
    return de and date(de, 1, 1), ate and date(ate, 12, 31)


def le_criterio(quantos="", ordem="", minimo=""):
    """Quantos artigos por termo, escolhidos como e com quantas citacoes no minimo. Tudo vazio: sem criterio, com tudo o que as bases devolvem."""
    quantos, ordem, minimo = str(quantos).strip(), ordem.strip() or PROXIMOS, str(minimo).strip()
    if ordem not in ORDENS:
        raise ValueError("Unknown way of choosing the articles. Reload the page.")
    if quantos and not (quantos.isdecimal() and 1 <= int(quantos) <= MAIS_PROXIMOS):
        raise ValueError(f"The number of articles per term goes from 1 to {MAIS_PROXIMOS}.")
    if minimo and not (minimo.isdecimal() and int(minimo) <= MAIOR_MINIMO):
        raise ValueError(f"The minimum of citations goes from 0 to {MAIOR_MINIMO}.")
    if not quantos and ordem == PROXIMOS and not int(minimo or 0):
        return None
    return dict(quantos=int(quantos or RESULTADOS), ordem=ordem, minimo=int(minimo or 0))


def le_pedido(texto):
    """O que a pagina envia, em JSON. Devolve (periodo, criterio)."""
    try:
        pedido = json.loads(texto or "{}")
    except ValueError:
        pedido = None
    if not isinstance(pedido, dict) or not pedido.keys() <= {"periodo", "quantos", "ordem", "minimo"} or not all(isinstance(v, str) for v in pedido.values()):
        raise ValueError("Invalid search request. Reload the page.")
    periodo = pedido.pop("periodo", "")
    le_periodo(periodo)
    return periodo, le_criterio(**pedido)


def registra(termo, achados, periodo="", criterio=None):
    """Junta os achados aos candidatos e devolve as contagens da busca. Sem DOI nao entra: a coleta precisa dele."""
    candidatos, base = le_candidatos(), chaves_da_base()
    dono = {c: a for a in candidatos for c in chaves(a)}
    decididos = {r["doi"] for r in [*le_recusados(), *le_incluidos()]}
    contagem = dict(termo=termo, quando=str(date.today()), bases={}, novos=0, duplicados=0, ja_na_base=0, sem_doi=0) | (dict(periodo=periodo) if periodo else {}) | (dict(criterio=criterio) if criterio else {})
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
    return versoes.guarda_duvidas([*nos_do_mapa(), *le_incluidos(), *(a for a in le_candidatos() if a["doi"] not in recusados)])


class Rodada:
    """Uma passada pelos termos. A base que atinge o limite sai da rodada, para nao esperar de novo a cada termo."""
    def __init__(self):
        self.paradas, self.falhas = set(), 0

    def busca(self, termo, bases, desde=None, ate=None, periodo="", criterio=None):
        """Devolve (quantos achados, bases que faltam)."""
        disponiveis = [b for b in bases if b not in self.paradas]
        achados, falhas = busca_artigos(termo, desde, disponiveis, ate, **(dict(criterio=criterio) if criterio else {}))
        for base, erro in falhas.items():
            print(f"WARNING: {base}: {erro}" + ("; left for the next search" if isinstance(erro, Limite) else ""))
        self.paradas |= {b for b, erro in falhas.items() if isinstance(erro, Limite)}
        faltam = [b for b in bases if b in falhas or b not in disponiveis]
        self.falhas += bool(faltam)
        contagem = registra(termo, achados, periodo, criterio)
        novos, sem_doi = contagem["novos"], contagem["sem_doi"]
        print(f"  {len(achados)} found, {novos} new" + (f", {sem_doi} without DOI left out" if sem_doi else ""))
        return len(achados), faltam

    def termina(self, total):
        if duvidas := confere_versoes():
            print(len(duvidas), "version pairs for you to check")
        if self.falhas:
            raise SystemExit(f"{self.falhas} of {total} terms are missing a database; the rest was saved. Search again later to complete them.")


def busca_pendentes():
    """Cada termo e gravado assim que termina; na proxima vez, so as bases que faltaram sao consultadas."""
    fila, rodada = termos.por_buscar(), Rodada()
    if not fila:
        raise SystemExit("No approved term is waiting to be searched.")
    for i, t in enumerate(fila, 1):
        print(f"{i} of {len(fila)}: {t['termo']}")
        achados, faltam = rodada.busca(t["termo"], t["faltam"])
        termos.atualiza(t["termo"], faltam=faltam, achados=t["achados"] + achados, buscado=str(date.today()))
    rodada.termina(len(fila))


def termos_e_buscas():
    """Os termos, com os achados e o periodo dos que so passaram por uma busca parcial: periodo, criterio, novidades ou alertas. A busca completa deles ainda falta."""
    parciais = {b["termo"]: dict(recentes=sum(b["bases"].values()), periodo=b.get("periodo", ""), criterio=b.get("criterio")) for b in le_json(BUSCAS, [])}
    vazio = dict(recentes=None, periodo="", criterio=None)
    return [t | (vazio if t["buscado"] else parciais.get(t["termo"], vazio)) for t in termos.le_termos()]


def repete_aprovados(desde, ate=None, periodo="", criterio=None):
    """Nao conta como a busca em todos os anos, que continua faltando para quem ainda nao passou por ela."""
    fila, rodada = termos.aprovados(), Rodada()
    if not fila:
        raise SystemExit("No approved terms. Nothing was searched.")
    for i, t in enumerate(fila, 1):
        print(f"{i} of {len(fila)}: {t['termo']}")
        rodada.busca(t["termo"], list(BASES), desde, ate, periodo, criterio)
    rodada.termina(len(fila))


def busca_novidades():
    repete_aprovados(date.today() - JANELA_DAS_NOVIDADES)


def busca_no_periodo(texto, criterio=None):
    """Sem periodo nem criterio, busca em todos os anos o que ainda falta."""
    desde, ate = le_periodo(texto)
    repete_aprovados(desde, ate, texto.strip(), criterio) if desde or ate or criterio else busca_pendentes()


def decide(dois, decisao, motivo=""):
    """Aceitar poe na lista de incluidos; o artigo entra no mapa na proxima coleta. Reabrir desfaz as duas decisoes."""
    artigos = {a["doi"]: a for a in le_candidatos()}
    escolhidos = set(dois)
    if not escolhidos or not escolhidos <= artigos.keys() | {i["doi"] for i in le_incluidos()} or decisao not in (ACEITAR, RECUSAR, REABRIR):
        raise ValueError("Unknown article or decision. Reload the page.")
    incluidos, recusados = [i for i in le_incluidos() if i["doi"] not in escolhidos], [r for r in le_recusados() if r["doi"] not in escolhidos]
    if decisao == ACEITAR:
        incluidos += [{k: artigos[d][k] for k in DO_INCLUIDO if k in artigos[d]} for d in dict.fromkeys(dois) if d in artigos]
    elif decisao == RECUSAR:
        recusados += [dict(doi=d, motivo=motivo.strip(), quando=str(date.today())) for d in dict.fromkeys(dois)]
    grava(INCLUIDOS, para_json(incluidos))
    grava(RECUSADOS, para_json(recusados))
