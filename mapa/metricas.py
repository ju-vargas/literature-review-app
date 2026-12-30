"""Citacoes a cada ano, notas dos veiculos e ligacao de cada artigo com o projeto, pela OpenAlex. Nao usa o Claude.

O h5 e a mesma conta do Google Scholar Metrics, mas com as citacoes que a OpenAlex conhece: os numeros nao sao iguais aos de la.
"""
import json
from datetime import date, timedelta
import requests
from mapa.bases import Limite, consulta
from mapa.busca import le_candidatos, le_incluidos
from mapa.classificacao import le_nos
from mapa.config import GERADOS, GRAFO, METRICAS
from mapa.fontes import FONTES_OPENALEX, OPENALEX, lotes
from mapa.saida import grava, grava_js, para_json
from mapa.textos import limpa_doi

CAMPOS = "id,doi,publication_date,cited_by_count,counts_by_year,fwci,primary_location,referenced_works"
COM_NOTA = ("journal", "conference", "book series")  # repositorios, como o arXiv, nao avaliam o que publicam
POR_PEDIDO, POR_PAGINA = 50, 100
ANOS_DO_H5 = 5
MAIS_PAGINAS = 10
VALIDADE = timedelta(days=30)  # as notas dos veiculos mudam devagar


def le_metricas():
    return json.loads(METRICAS.read_text()) if METRICAS.exists() else dict(artigos={}, veiculos={})


def nos_do_projeto():
    return le_nos() if GRAFO.exists() else []


def curto(endereco):
    return endereco.rsplit("/", 1)[-1]


def dois_de(artigo):
    return [d for d in (artigo["doi"], *artigo.get("outros_dois", [])) if d]


def dois_por_medir():
    """Sem repetir. A virgula e a barra vertical separam valores no filtro da OpenAlex."""
    dois = dict.fromkeys(d for a in [*nos_do_projeto(), *le_incluidos(), *le_candidatos()] for d in dois_de(a))
    return [d for d in dois if not {",", "|"} & set(d)]


def mede(obra):
    fonte = (obra.get("primary_location") or {}).get("source") or {}
    return dict(id=curto(obra["id"]), total=obra.get("cited_by_count") or 0, anos={str(c["year"]): c["cited_by_count"] for c in obra.get("counts_by_year") or []},
                fwci=obra.get("fwci"), publicado=obra.get("publication_date"), veiculo=curto(fonte["id"]) if fonte.get("id") else None, referencias=[curto(r) for r in obra.get("referenced_works") or []], quando=str(date.today()))


def baixa_artigos(dois):
    """Um DOI que a OpenAlex nao tem fica como None: e diferente de ainda nao ter perguntado."""
    obras = consulta(OPENALEX, {"filter": "doi:" + "|".join(dois), "per-page": POR_PAGINA, "select": CAMPOS}).json()["results"]
    return dict.fromkeys(dois) | {limpa_doi(o["doi"]): mede(o) for o in obras}


def baixa_veiculos(ids):
    fontes = consulta(FONTES_OPENALEX, {"filter": "ids.openalex:" + "|".join(ids), "per-page": POR_PAGINA, "select": "id,display_name,type,summary_stats"}).json()["results"]
    return {curto(f["id"]): dict(nome=f["display_name"], tipo=f["type"], media=(f.get("summary_stats") or {}).get("2yr_mean_citedness") if f["type"] in COM_NOTA else None) for f in fontes}


def periodo_do_h5():
    """Os ultimos anos completos."""
    ultimo = date.today().year - 1
    return f"{ultimo - ANOS_DO_H5 + 1}-{ultimo}"


def baixa_h5(veiculo):
    """Quantos artigos do periodo tem pelo menos esse mesmo numero de citacoes."""
    h = 0
    for pagina in range(1, MAIS_PAGINAS + 1):
        resposta = consulta(OPENALEX, {"filter": f"primary_location.source.id:{veiculo},publication_year:{periodo_do_h5()}", "sort": "cited_by_count:desc", "per-page": POR_PAGINA, "page": pagina, "select": "cited_by_count"}).json()
        quantos = resposta["meta"]["count"]
        for obra in resposta["results"]:
            if obra["cited_by_count"] <= h:
                return h, quantos
            h += 1
        if h >= quantos:
            break
    return h if quantos else None, quantos


def vencido(veiculo):
    return not veiculo or veiculo["periodo"] != periodo_do_h5() or date.fromisoformat(veiculo["quando"]) < date.today() - VALIDADE


def atualiza():
    """Guarda a cada passo: se o limite acabar no meio, o que ja veio fica, e o que falta continua com os numeros antigos."""
    dois, salvas = dois_por_medir(), le_metricas()
    if not dois:
        raise SystemExit("No articles yet. Search for articles or add PDFs first.")
    artigos, veiculos = {d: m for d, m in salvas["artigos"].items() if d in set(dois)}, salvas["veiculos"]
    guarda = lambda: grava(METRICAS, para_json(dict(artigos=artigos, veiculos=veiculos)))
    # os que nunca foram medidos vem antes, e depois os mais antigos
    dois.sort(key=lambda d: (artigos.get(d) or {}).get("quando", ""))
    try:
        for i, lote in enumerate(lotes(dois, POR_PEDIDO)):
            artigos.update(baixa_artigos(lote))
            guarda()
            print(f"articles: {min((i + 1) * POR_PEDIDO, len(dois))} of {len(dois)}")
        por_ver = sorted({m["veiculo"] for m in artigos.values() if m and m["veiculo"] and vencido(veiculos.get(m["veiculo"]))})
        feitos = 0
        for lote in lotes(por_ver, POR_PEDIDO):
            for id, v in baixa_veiculos(lote).items():
                h5, quantos = baixa_h5(id) if v["tipo"] in COM_NOTA else (None, None)
                veiculos[id] = v | dict(h5=h5, artigos_no_periodo=quantos, periodo=periodo_do_h5(), quando=str(date.today()))
                feitos += 1
                print(f"venues: {feitos} of {len(por_ver)}: {v['nome']}")
                guarda()
    except (Limite, requests.RequestException, RuntimeError) as e:
        raise SystemExit(f"Not everything was updated: {e}. What was already downloaded is saved; update the metrics again later to complete them.")
    finally:
        publica()
    achados = sum(bool(m) for m in artigos.values())
    print(f"metrics: {achados} of {len(dois)} articles found on OpenAlex")


def para_a_pagina(salvas, nos):
    """Troca a lista de referencias pelos artigos do projeto que cada um cita e que o citam."""
    artigos = salvas["artigos"]
    dono = {artigos[d]["id"]: n["doi"] for n in nos for d in dois_de(n) if artigos.get(d)}
    citado_por = {}
    for n in nos:
        for r in {r for d in dois_de(n) if artigos.get(d) for r in artigos[d]["referencias"]}:
            citado_por.setdefault(r, []).append(n["doi"])
    prontos = {}
    for doi, m in artigos.items():
        eu = m and dono.get(m["id"], doi)
        prontos[doi] = m and {k: v for k, v in m.items() if k != "referencias"} | dict(
            cita=sorted({dono[r] for r in m["referencias"] if r in dono} - {eu}), citado_por=sorted(set(citado_por.get(m["id"], [])) - {eu}))
    return dict(artigos=prontos, veiculos=salvas["veiculos"])


def publica():
    """Refaz as ligacoes com os artigos que estao no projeto agora; nao baixa nada."""
    if METRICAS.exists():
        grava_js(GERADOS / "metricas.js", METRICAS=para_a_pagina(le_metricas(), nos_do_projeto()))
