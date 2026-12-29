"""Responde a uma pergunta com trechos do texto completo. O indice e local; so os trechos achados vao ao Claude."""
import hashlib, re, sqlite3, subprocess
from contextlib import closing
from datetime import datetime
from pathlib import Path
from mapa import leitura
from mapa.citacoes import separa_referencias
from mapa.classificacao import achatar, chama_skill, chave_artigo, le_nos
from mapa.config import GERADOS, INDICE, MODELO_PERGUNTAR, RESPOSTAS
from mapa.marcas import FICHADO, LIDO, em_uso, le_marcas
from mapa.pergunta import le_respostas
from mapa.saida import grava, grava_js, para_json
from mapa.temas import objeto

TAMANHO, POR_ARTIGO, TOTAL, ESPERA = 1200, 4, 24, 300  # tamanho em caracteres
ESQUEMA_DA_BUSCA = objeto(expressoes={"type": "array", "items": {"type": "string"}})
ESQUEMA = objeto(partes={"type": "array", "items": objeto(texto={"type": "string"}, citacoes={"type": "array", "items": objeto(trecho={"type": "integer"}, copia={"type": "string"})})},
                 limites={"type": "string"})


def corta(texto):
    """Junta paragrafos ate o tamanho; paragrafo enorme, como tabela, e partido."""
    pedacos, atual = [], ""
    for paragrafo in re.split(r"\n\s*\n", re.sub(r"!\[[^\]]*\]\([^)]*\)", "", separa_referencias(texto)[0])):
        for parte in (paragrafo[i:i + TAMANHO] for i in range(0, len(paragrafo), TAMANHO)):
            if atual and len(atual) + len(parte) > TAMANHO:
                pedacos.append(atual)
                atual = ""
            atual = f"{atual}\n{parte}".strip()
    return pedacos + ([atual] if atual else [])


def abre_indice(leituras):
    """Refaz o indice quando algum texto muda."""
    textos = {c: Path(a["arquivo"]) for c, a in leituras.items() if a["arquivo"] and Path(a["arquivo"]).is_file()}
    assinatura = hashlib.sha256(repr(sorted((c, str(a), a.stat().st_mtime_ns) for c, a in textos.items())).encode()).hexdigest()
    con = sqlite3.connect(INDICE)
    con.execute("CREATE TABLE IF NOT EXISTS versao (assinatura TEXT)")
    if con.execute("SELECT assinatura FROM versao").fetchone() != (assinatura,):
        with con:
            con.execute("DROP TABLE IF EXISTS trechos")
            con.execute("CREATE VIRTUAL TABLE trechos USING fts5(chave UNINDEXED, texto, tokenize='porter unicode61')")
            con.executemany("INSERT INTO trechos VALUES (?, ?)", ((c, t) for c, a in textos.items() for t in corta(a.read_text(errors="ignore"))))
            con.execute("DELETE FROM versao")
            con.execute("INSERT INTO versao VALUES (?)", (assinatura,))
    return con


def busca(con, expressoes, chaves):
    """Os melhores trechos, com poucos de cada artigo para um so nao ocupar tudo."""
    termos = [" ".join(re.findall(r"\w+", e)) for e in expressoes]
    consulta = " OR ".join(f'"{t}"' for t in dict.fromkeys(termos) if t)
    if not consulta:
        return []
    achados, por_artigo = [], {}
    for chave, texto in con.execute("SELECT chave, texto FROM trechos WHERE trechos MATCH ? ORDER BY bm25(trechos)", (consulta,)):
        if chave in chaves and por_artigo.get(chave, 0) < POR_ARTIGO:
            por_artigo[chave] = por_artigo.get(chave, 0) + 1
            achados.append((chave, texto))
        if len(achados) == TOTAL:
            break
    return achados


def com_texto(nos, so_lidos=False):
    leituras, marcas = leitura.le_leituras(), le_marcas()
    lido = lambda c: c in marcas[LIDO] or c in marcas[FICHADO] or bool(leituras[c]["fichamento"])
    return [n for n in em_uso(nos) if leituras.get(chave_artigo(n), {}).get("arquivo") and (not so_lidos or lido(chave_artigo(n)))]


def pagina_do_pdf(pdf, copia):
    try:
        paginas = subprocess.run(["pdftotext", str(pdf), "-"], capture_output=True, text=True, errors="ignore", timeout=60).stdout.split("\f")
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return None
    alvo = achatar(copia)
    return next((i for i, p in enumerate(paginas, 1) if alvo and alvo in achatar(p)), None)


def confere(resposta, trechos, nos):
    """Cada copia precisa existir no trecho apontado. A que nao existe sai, e a parte que fica sem nenhuma sai junto."""
    por_chave, partes, retiradas = {chave_artigo(n): n for n in nos}, [], 0
    for p in resposta["partes"]:
        citacoes = []
        for c in p["citacoes"]:
            chave, texto = trechos[c["trecho"] - 1] if 1 <= c["trecho"] <= len(trechos) else (None, "")
            if not achatar(c["copia"]) or achatar(c["copia"]) not in achatar(texto):
                retiradas += 1
                continue
            pdf = leitura.caminho_do_pdf(por_chave[chave])
            citacoes.append(dict(artigo=chave, copia=c["copia"], pagina=pagina_do_pdf(pdf, c["copia"]) if pdf else None))
        if citacoes:
            partes.append(dict(texto=p["texto"], artigos=list(dict.fromkeys(c["artigo"] for c in citacoes)), citacoes=citacoes))
    return partes, retiradas


def consulta(pergunta, so_lidos=False):
    pergunta = pergunta.strip()
    if not pergunta:
        raise SystemExit("Escreva uma pergunta. Nada foi enviado ao Claude.")
    leitura.atualiza()
    nos = com_texto(le_nos(), so_lidos)
    if not nos:
        raise SystemExit("Nenhum artigo com texto" + (" entre os lidos ou fichados" if so_lidos else "") + ". Nada foi enviado ao Claude.")
    print(f"Claude ({MODELO_PERGUNTAR}): escolhendo o que procurar em {len(nos)} textos")
    expressoes = chama_skill("buscar-nos-textos", f"<pergunta>\n{pergunta}\n</pergunta>", MODELO_PERGUNTAR, ESQUEMA_DA_BUSCA, ESPERA)["structured_output"]["expressoes"]
    print("procurando:", ", ".join(expressoes))
    with closing(abre_indice(leitura.le_leituras())) as con:
        trechos = busca(con, expressoes, {chave_artigo(n) for n in nos})
    if not trechos:
        raise SystemExit("Nenhum trecho fala disso. Tente escrever a pergunta de outro jeito.")
    curto = {chave_artigo(n): n["curto"] for n in nos}
    print(f"Claude ({MODELO_PERGUNTAR}): respondendo com {len(trechos)} trechos de {len({c for c, _ in trechos})} artigos")
    lista = "\n\n".join(f"[{i}] ({curto[c]})\n{t}" for i, (c, t) in enumerate(trechos, 1))
    r = chama_skill("responder-com-trechos", f"<pergunta>\n{pergunta}\n</pergunta>\n<trechos>\n{lista}\n</trechos>", MODELO_PERGUNTAR, ESQUEMA, ESPERA)["structured_output"]
    partes, retiradas = confere(r, trechos, nos)
    nova = dict(tipo="textos", pergunta=pergunta, quando=f"{datetime.now():%Y-%m-%d %H:%M}", modelo=MODELO_PERGUNTAR, lidos=len(nos), trechos=len(trechos), expressoes=expressoes,
                partes=partes, retiradas=retiradas, leituras=[], limites=r["limites"])
    respostas = [nova, *le_respostas()]
    grava(RESPOSTAS, para_json(respostas))
    grava_js(GERADOS / "respostas.js", RESPOSTAS=respostas)
    return nova
