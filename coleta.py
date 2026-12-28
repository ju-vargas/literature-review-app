"""Baixa metadados e referencias (OpenAlex, Semantic Scholar, Crossref) e monta o grafo.

As respostas ficam em dados/bruto; apague um arquivo de la para baixar de novo.
"""
import json, re, time
from concurrent.futures import ThreadPoolExecutor
from itertools import combinations
from pathlib import Path
import requests
from norma import norm, parecido

AQUI = Path(__file__).parent
BRUTO = AQUI / "dados/bruto"


def baixar(nome, url, metodo="get", opcional=False, **kw):
    arq = BRUTO / f"{re.sub(r'[^a-z0-9.]+', '_', nome.lower())}.json"
    if arq.exists():
        return json.loads(arq.read_text())
    for tentativa in range(3):
        r = requests.request(metodo, url, timeout=40, **kw)
        if r.status_code != 429 and r.status_code < 500:
            break
        time.sleep(2 ** (tentativa + 1))
    if r.status_code == 404:
        return None
    if opcional and not r.ok:
        print(f"AVISO: {nome} indisponivel (HTTP {r.status_code}); rode de novo mais tarde para completar")
        return None
    r.raise_for_status()
    arq.write_text(r.text)
    return r.json()


def lotes(xs, n):
    return [xs[i:i + n] for i in range(0, len(xs), n)]


def limpa_doi(d):
    return re.sub(r"^https?://(dx\.)?doi\.org/", "", d.strip().lower()) if d else None


OA = "https://api.openalex.org/works"
CAMPOS = "id,doi,title,publication_year,authorships,primary_location,cited_by_count,referenced_works,abstract_inverted_index"


def completa_sem_doi(artigos):
    for a in artigos:
        if a["doi"]:
            continue
        j = baixar("oa_busca_" + norm(a["titulo"])[:60], OA, params={"search": a["titulo"], "per-page": 5, "select": CAMPOS})
        for w in j["results"]:
            if w["title"] and parecido(a["titulo"], w["title"]) >= 0.9:
                a["doi"], a["oa_id"], a["titulo"] = limpa_doi(w["doi"]), w["id"], w["title"]
                break
        print("sem DOI na Crossref:", a["titulo"][:60], "->", a["doi"], a.get("oa_id"))


def resumo_oa(inv):
    if not inv:
        return ""
    return " ".join(p for _, p in sorted((i, p) for p, ii in inv.items() for i in ii))


class Uniao:
    """Junta DOI e titulo da mesma obra vindos de bases diferentes."""
    def __init__(self):
        self.pai = {}

    def raiz(self, x):
        self.pai.setdefault(x, x)
        while self.pai[x] != x:
            x = self.pai[x]
        return x

    def add(self, doi, titulo):
        chaves = (["d:" + doi] if doi else []) + (["t:" + norm(titulo)] if titulo and len(norm(titulo)) >= 20 else [])
        if not chaves:
            return None
        for c in chaves[1:]:
            self.pai[self.raiz(c)] = self.raiz(chaves[0])
        return chaves[0]


def main():
    artigos = json.loads((AQUI / "dados/artigos.json").read_text())
    completa_sem_doi(artigos)
    dois = [a["doi"] for a in artigos if a["doi"]]

    obras = []
    for i, l in enumerate(lotes(dois, 40)):
        obras += baixar(f"oa_artigos_{i}", OA, params={"filter": "doi:" + "|".join(l), "per-page": 100, "select": CAMPOS})["results"]
    oa = {limpa_doi(w["doi"]): w for w in obras}
    ids = sorted({r.rsplit("/", 1)[1] for w in obras for r in w["referenced_works"]})
    with ThreadPoolExecutor(4) as ex:
        s2f = ex.submit(baixar, "s2_artigos", "https://api.semanticscholar.org/graph/v1/paper/batch", "post", True,
                        params={"fields": "title,abstract,year,venue,authors,citationCount,referenceCount,references.title,references.externalIds"},
                        json={"ids": ["DOI:" + d for d in dois]})
        crs = dict(zip(dois, ex.map(lambda d: baixar("cr_" + d, "https://api.crossref.org/works/" + d), dois)))
        partes = list(ex.map(lambda p: baixar(f"oa_refs_{p[0]}", OA, params={
            "filter": "openalex:" + "|".join(p[1]), "per-page": 100, "select": "id,doi,title,publication_year"}),
            enumerate(lotes(ids, 50))))
        s2 = dict(zip(dois, s2f.result() or []))
    refs_oa = {w["id"]: w for p in partes for w in p["results"]}
    print(f"referencias distintas na OpenAlex: {len(ids)}, resolvidas: {len(refs_oa)}")

    u, nos = Uniao(), []
    for a in artigos:
        d = a["doi"]
        w, s, c = oa.get(d) or {}, s2.get(d) or {}, ((crs.get(d) or {}).get("message") or {})
        listas = dict(
            openalex=[(limpa_doi(refs_oa[r]["doi"]), refs_oa[r]["title"]) for r in w.get("referenced_works", []) if r in refs_oa],
            semantic=[(limpa_doi((r.get("externalIds") or {}).get("DOI")), r.get("title")) for r in s.get("references") or []],
            crossref=[(limpa_doi(r.get("DOI")), r.get("article-title")) for r in c.get("reference", [])])
        a["chave"] = u.add(d, a["titulo"])
        a["refs"] = {k: [x for x in (u.add(*r) for r in v) if x] for k, v in listas.items()}
        for v in listas.values():
            for dd, t in v:
                k = u.add(dd, t)
                if k:
                    a.setdefault("nomes", {}).setdefault(k, t or dd)
        cont = c.get("container-title") or [""]
        ano = ((c.get("issued") or {}).get("date-parts") or [[None]])[0][0]
        aut = [f"{x.get('given', '')} {x.get('family', '')}".strip() for x in c.get("author", [])] or \
              [x["author"]["display_name"] for x in w.get("authorships", [])] or [x["name"] for x in s.get("authors") or []]
        sob = (c.get("author") or [{}])[0].get("family") or (aut[0].split()[-1] if aut else "?")
        a.update(autores=aut, ano=ano or w.get("publication_year") or s.get("year"), curto=f"{sob} {ano or w.get('publication_year') or s.get('year')}",
                 veiculo=cont[0] or s.get("venue") or "", citado=max(w.get("cited_by_count") or 0, s.get("citationCount") or 0),
                 resumo=resumo_oa(w.get("abstract_inverted_index")) or s.get("abstract") or "")
        a["contagem"] = {k: len(v) for k, v in listas.items()}

    # mesma referencia com titulo ligeiramente diferente: so junta se um dos lados nao tem DOI
    for a in artigos:
        for (k1, t1), (k2, t2) in combinations(a.get("nomes", {}).items(), 2):
            if (k1[0] == "t" or k2[0] == "t") and u.raiz(k1) != u.raiz(k2) and parecido(t1, t2) >= 0.92:
                r1, r2 = sorted((u.raiz(k1), u.raiz(k2)))
                u.pai[r2] = r1
                print("  juntei:", t1[:60], "|", t2[:60])

    rotulos = [a["curto"] for a in artigos]
    for i, a in enumerate(artigos):
        if rotulos.count(a["curto"]) > 1:
            a["curto"] += "abcdef"[rotulos[:i].count(rotulos[i])]

    dono = {u.raiz(a["chave"]): i for i, a in enumerate(artigos)}
    conj, nomes = [], {}
    for i, a in enumerate(artigos):
        for k, t in a.pop("nomes", {}).items():
            nomes.setdefault(u.raiz(k), t)
        conj.append({u.raiz(x) for v in a["refs"].values() for x in v} - {u.raiz(a["chave"])})
    citacoes = [dict(de=i, para=dono[r]) for i, s in enumerate(conj) for r in sorted(s) if r in dono]
    comuns = []
    for i, j in combinations(range(len(artigos)), 2):
        x = conj[i] & conj[j]
        if x:
            comuns.append(dict(de=i, para=j, peso=len(x), titulos=sorted(nomes.get(r, r) for r in x)))
    for i, a in enumerate(artigos):
        nos.append({k: a[k] for k in ("titulo", "curto", "autores", "ano", "veiculo", "tema", "doi", "resumo", "citado", "pdf", "contagem")} | dict(id=i, nrefs=len(conj[i])))
    for n in nos:
        n["pdf"] = Path(n["pdf"]).as_uri()
    texto = json.dumps(dict(nos=nos, citacoes=citacoes, comuns=comuns), ensure_ascii=False, indent=1)
    (AQUI / "dados/grafo.json").write_text(texto)
    (AQUI / "pagina/dados.js").write_text("const DADOS = " + texto.replace("</", "<\\/") + ";\n")

    for n in nos:
        g = sum(n["id"] in (e["de"], e["para"]) for e in citacoes)
        print(f"{n['id']:2} {n['curto'][:22]:22} refs {n['contagem']} uniao {n['nrefs']:3} resumo {bool(n['resumo'])!s:5} arestas {g}")
    print("citacoes", len(citacoes), "| pares com ref. comum", len(comuns), "| >=3:", sum(e["peso"] >= 3 for e in comuns))


main()
