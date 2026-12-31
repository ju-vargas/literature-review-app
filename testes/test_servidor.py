import http.client, json, os, re, sys, tempfile, threading, time, unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from mapa import alertas, anotacoes, bases, benchmarks, busca, citacoes, classificacao, colunas, config, confronto, consulta, grafo, grupos, leitura, marcas, matriz, pergunta, prisma, redundancia, servidor, sugestao, temas, termos, versoes
from mapa.cli import cria_leitor
from mapa.tarefas import COM_CLAUDE, SEM_USAR_CLAUDE, Ocupado, Tarefas

NOS = [dict(doi="10.1/a", titulo="A", resumo="ra", ano=2020, curto="A 2020", pdf=None), dict(doi=None, titulo="B", resumo="", ano=2021, curto="B 2021", pdf=None)]


def achado(doi, titulo=None):
    return bases.de_openalex(dict(doi=doi and "https://doi.org/" + doi, title=titulo or doi, publication_year=2024)) | dict(bases=["OpenAlex"])


def programa(codigo):
    """Troca o mapa por um trecho de Python; os argumentos do comando chegam em sys.argv."""
    return (sys.executable, "-u", "-c", codigo)


class ComPasta(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.pasta = Path(pasta.name)
        self.troca(marcas, MARCAS=self.pasta / "marcas.json", GERADOS=self.pasta)
        self.troca(termos, TERMOS=self.pasta / "termos.json")
        self.troca(busca, INCLUIDOS=self.pasta / "incluidos.json", RECUSADOS=self.pasta / "recusados.json", CANDIDATOS=self.pasta / "candidatos.json",
                   GRUPOS=self.pasta / "grupos.json", BUSCAS=self.pasta / "buscas.json", GERADOS=self.pasta, GRAFO=self.pasta, le_nos=lambda: NOS)
        self.troca(versoes, VERSOES=self.pasta / "versoes.json", MARCAS=self.pasta / "marcas.json", TEMAS=self.pasta / "temas.json", RESPOSTAS=self.pasta / "respostas.json",
                   CLASSIFICACOES=self.pasta / "classificacao")
        self.troca(leitura, LEITURAS=self.pasta / "leituras.json")
        self.troca(citacoes, CONTEXTOS=self.pasta / "contextos.json", INTENCOES=self.pasta / "intencoes.json", GERADOS=self.pasta)
        self.troca(redundancia, COMPARACOES=self.pasta / "comparacoes.json", GRAFO=self.pasta / "sem_grafo.json", GERADOS=self.pasta)
        self.troca(alertas, ALERTAS=self.pasta / "alertas.json")
        self.troca(anotacoes, ANOTACOES=self.pasta / "anotacoes.json", GERADOS=self.pasta)
        self.troca(benchmarks, BENCHMARKS=self.pasta / "benchmarks.json")
        self.troca(prisma, BUSCAS=self.pasta / "buscas.json")
        self.troca(colunas, COLUNAS=self.pasta / "perguntas.json")
        self.troca(grupos, GRUPOS=self.pasta / "grupos.json")
        self.troca(confronto, RESUMO=self.pasta / "resumo.txt", CONFRONTOS=self.pasta / "confrontos.json", GERADOS=self.pasta)
        self.troca(sugestao, RESUMO=self.pasta / "resumo.txt", GRAFO=self.pasta, le_nos=lambda: NOS)

    def troca(self, modulo, **valores):
        for nome, valor in valores.items():
            p = patch.object(modulo, nome, valor)
            p.start()
            self.addCleanup(p.stop)


class RodaTarefas(ComPasta):
    def roda(self, codigo, acao="copiar", **pedido):
        t = Tarefas(programa(codigo))
        t.inicia(acao, **pedido)
        t.linha.join(10)
        return t.atual

    def test_guarda_as_mensagens_e_o_resultado(self):
        t = self.roda("print('oi')")
        self.assertEqual((t["estado"], t["mensagens"]), ("pronta", ["oi"]))

    def test_erro_para_a_sequencia(self):
        t = self.roda("import sys; print(sys.argv[1]); sys.exit(1)", "atualizar")
        self.assertEqual((t["estado"], t["mensagens"]), ("erro", ["identificar"]))

    def test_texto_vai_pela_entrada_e_nao_vira_opcao(self):
        t = self.roda("import sys; print(sys.argv[1:], sys.stdin.read())", "perguntar", entrada="--ajuda?")
        self.assertEqual(t["mensagens"], ["['perguntar', '-'] --ajuda?"])

    def test_so_as_acoes_do_claude_podem_chamar_o_claude(self):
        codigo = f"import os; print(os.environ.get('{classificacao.SEM_CLAUDE}'))"
        self.assertEqual(self.roda(codigo, "copiar")["mensagens"], ["1"])
        self.assertEqual(self.roda(codigo, "avaliar")["mensagens"], ["None"])
        with patch.dict(os.environ, {classificacao.SEM_CLAUDE: "1"}), patch.object(classificacao.subprocess, "run") as claude:
            with self.assertRaises(RuntimeError):
                classificacao.chama_skill("x", "y", "haiku", {})
        claude.assert_not_called()

    def test_uma_por_vez_e_cancelar_encerra_tambem_os_filhos(self):
        aviso = self.pasta / "filho"
        filho = f"import time; time.sleep(2); open({str(aviso)!r}, 'w')"
        t = Tarefas(programa(f"import subprocess, sys; print('comecou'); subprocess.run([sys.executable, '-c', {filho!r}])"))
        t.inicia("copiar")
        while not t.atual["mensagens"]:
            time.sleep(.02)
        with self.assertRaises(Ocupado):
            t.inicia("copiar")
        t.cancela()
        self.assertEqual(t.atual["estado"], "cancelada")
        time.sleep(2.2)
        self.assertFalse(aviso.exists())

    def test_todas_as_acoes_sao_comandos_validos(self):
        for acao, comandos in (COM_CLAUDE | SEM_USAR_CLAUDE).items():
            for c in comandos:
                cria_leitor().parse_args(["10.1/a" if parte is None else parte for parte in c])
        na_pagina = (config.PAGINA / "js/acoes.js").read_text()
        for acao in COM_CLAUDE | SEM_USAR_CLAUDE:
            linha = re.search(rf"^  {acao}: .*", na_pagina, re.M)[0]
            self.assertEqual("envia:" in linha, acao in COM_CLAUDE, acao)


class ComServidor(ComPasta):
    def setUp(self):
        super().setUp()
        (self.pasta / "bruto").mkdir()
        self.troca(servidor, GRAFO=self.pasta, FALTAS=self.pasta / "faltas.json", le_nos=lambda: NOS, le_divisao=lambda: dict(temas=[], artigos={}))
        self.servidor = servidor.Servidor(0, Tarefas(programa("print('feito')")))
        threading.Thread(target=self.servidor.serve_forever, daemon=True).start()
        self.addCleanup(self.servidor.server_close)
        self.addCleanup(self.servidor.shutdown)

    def pede(self, rota, corpo=None, chave=True, **cabecalhos):
        c = http.client.HTTPConnection("127.0.0.1", self.servidor.server_address[1], timeout=10)
        self.addCleanup(c.close)
        if chave:
            cabecalhos["X-Chave"] = self.servidor.chave
        c.request("GET" if corpo is None else "POST", rota, None if corpo is None else json.dumps(corpo), {k.replace("_", "-"): v for k, v in cabecalhos.items()})
        r = c.getresponse()
        return r.status, r.read().decode()


class ServePagina(ComServidor):
    def test_a_pagina_recebe_a_chave(self):
        self.assertIn(self.servidor.chave, self.pede("/", chave=False)[1])

    def test_outro_site_nao_le_nem_age(self):
        acao = dict(acao="copiar")
        self.assertEqual(self.pede("/api/rodar", acao, chave=False)[0], 403)
        self.assertEqual(self.pede("/api/rodar", acao, Origin="http://mau.com")[0], 403)
        self.assertEqual(self.pede("/api/rodar", acao, Host="mau.com")[0], 403)
        self.assertEqual(self.pede("/estilo.css", Sec_Fetch_Site="cross-site")[0], 403)
        self.assertIsNone(self.servidor.tarefas.atual)

    def test_so_serve_a_pasta_da_pagina(self):
        self.assertEqual(self.pede("/estilo.css")[0], 200)
        for rota in ("/../mapa/config.py", "/%2e%2e/mapa/config.py", "//etc/passwd", "/pdf?chave=10.1/a"):
            self.assertEqual(self.pede(rota)[0], 404, rota)

    def test_recusa_antes_de_gastar(self):
        for corpo in (dict(acao="rm"), dict(acao="perguntar", texto=" "), dict(acao="sugerir", texto="x" * 2001), dict(acao="texto", doi="10.1/fora", texto="x"), dict(acao=["avaliar"]), dict(acao="buscar", texto="2022-2018"), []):
            self.assertEqual(self.pede("/api/rodar", corpo)[0], 400, corpo)
        self.assertIsNone(self.servidor.tarefas.atual)

    def test_confrontar_precisa_do_resumo_e_de_um_grupo_que_espera(self):
        busca.registra("um", [achado("10.1/n")])
        pede = lambda grupo: self.pede("/api/rodar", dict(acao="confrontar", texto=grupo))[0]
        self.assertEqual(pede("novos"), 400)
        (self.pasta / "resumo.txt").write_text("minha pesquisa")
        self.assertEqual([pede(g) for g in ("0", "nenhum", "", "novos\n10.1/fora")], [400] * 4)
        self.assertIsNone(self.servidor.tarefas.atual)
        self.assertEqual(pede("novos\n10.1/n"), 200)

    def test_roda_e_conta_o_que_falta(self):
        self.assertEqual(self.pede("/api/rodar", dict(acao="copiar"))[0], 200)
        self.servidor.tarefas.linha.join(10)
        with patch.object(classificacao, "CLASSIFICACOES", self.pasta):
            estado = json.loads(self.pede("/api/estado")[1])
        self.assertEqual(estado["tarefa"]["mensagens"], ["feito"])
        self.assertEqual(estado["limites"], servidor.LIMITES)
        self.assertEqual({a: p["artigos"] for a, p in estado["previas"].items() if a in ("classificar", "agrupar")}, dict(classificar=1, agrupar=2))

    def test_mostra_as_referencias_que_a_ultima_coleta_nao_baixou(self):
        self.assertIsNone(json.loads(self.pede("/api/estado")[1])["faltas"])
        faltas = dict(faltam=50, total=120, volta=None, aviso="limite")
        (self.pasta / "faltas.json").write_text(json.dumps(faltas))
        self.assertEqual(json.loads(self.pede("/api/estado")[1])["faltas"], faltas)

    def test_aceita_recusa_e_reabre_so_o_que_veio_da_busca(self):
        self.assertEqual(self.pede("/api/decidir", dict(dois="10.1/n", decisao="aceitar"))[0], 400)
        busca.registra("x", [achado("10.1/N", "Um <i>novo</i>"), achado("10.1/m")])
        decide = lambda dois, decisao: json.loads(self.pede("/api/decidir", dict(dois=dois, decisao=decisao))[1])
        estado = decide("10.1/n\n10.1/m", "aceitar")
        self.assertEqual((estado["incluidos"][0], len(estado["incluidos"]), estado["pendentes"]), (dict(doi="10.1/n", titulo="Um novo", pdf_aberto=None, no_mapa=False, tem_pdf=False), 2, []))
        estado = decide("10.1/n", "recusar")
        self.assertEqual(([i["doi"] for i in estado["incluidos"]], estado["recusados"]), (["10.1/m"], ["10.1/n"]))
        self.assertEqual(decide("10.1/n\n10.1/m", "reabrir")["pendentes"], ["10.1/n", "10.1/m"])
        self.assertEqual(self.pede("/api/decidir", dict(dois="10.1/n", decisao="x"))[0], 400)

    def test_quem_ja_esta_na_bibliografia_volta_na_hora_para_a_triagem(self):
        busca.registra("x", [achado("10.1/n"), achado("10.1/p")])
        nos = [*NOS, dict(NOS[0], doi="10.1/n", titulo="N"), dict(NOS[0], doi="10.1/p", titulo="P", pdf="file:///p.pdf")]
        self.troca(busca, le_nos=lambda: nos)
        self.troca(servidor, le_nos=lambda: nos)
        decide = lambda dois, decisao: json.loads(self.pede("/api/decidir", dict(dois=dois, decisao=decisao))[1])
        estado = decide("10.1/n\n10.1/p", "aceitar")
        self.assertEqual((estado["pendentes"], estado["de_saida"]), ([], 0))
        estado = decide("10.1/n\n10.1/p", "reabrir")
        self.assertEqual((estado["pendentes"], estado["de_saida"]), (["10.1/n"], 1))  # o PDF mantem o outro
        self.assertEqual([a["doi"] for a in grupos.sem_grupo()], ["10.1/n"])
        self.assertEqual([a["doi"] for a in confronto.do_grupo("novos")[1]], ["10.1/n"])
        estado = decide("10.1/n", "aceitar")
        self.assertEqual((estado["pendentes"], estado["de_saida"], estado["incluidos"][0]["no_mapa"]), ([], 0, True))

    def test_cadastra_aprova_e_recusa_termos(self):
        muda = lambda acao, texto: self.pede("/api/termos", dict(acao=acao, termos=texto))
        estado = json.loads(muda("cadastrar", ' “massive MIMO”  AND FPGA \n\nrede\nREDE')[1])
        self.assertEqual([(t["termo"], t["estado"]) for t in estado["termos"]], [('"massive MIMO" AND FPGA', "aprovado"), ("rede", "aprovado")])
        for acao, texto in (("cadastrar", "boa\n(ruim"), ("cadastrar", " "), ("cadastrar", "x" * 201), ("aprovar", "nada"), ("x", "rede")):
            self.assertEqual(muda(acao, texto)[0], 400, texto)
        self.assertEqual([t["estado"] for t in json.loads(muda("recusar", "rede")[1])["termos"]], ["aprovado", "recusado"])

    def test_durante_uma_tarefa_da_para_decidir_mas_nao_mexer_nos_termos(self):
        busca.registra("x", [achado("10.1/n")])
        self.servidor.tarefas.atual = dict(estado="rodando")
        self.assertEqual(self.pede("/api/termos", dict(acao="cadastrar", termos="x"))[0], 409)
        self.assertEqual(self.pede("/api/decidir", dict(dois="10.1/n", decisao="recusar"))[0], 200)
        self.servidor.tarefas.atual = None

    def test_artigo_fora_de_uso_nao_conta_nas_acoes_do_claude(self):
        with patch.object(classificacao, "CLASSIFICACOES", self.pasta):
            estado = json.loads(self.pede("/api/marcar", dict(chave="10.1/a", marca="fora", ligada="sim"))[1])
            self.assertEqual([estado["previas"][a]["artigos"] for a in ("classificar", "agrupar", "perguntar", "sugerir")], [0, 1, 1, 1])
            self.assertIn("10.1/a", (self.pasta / "marcas.js").read_text())
            self.pede("/api/marcar", dict(chave="10.1/a", marca="lido", ligada="sim"))
            estado = json.loads(self.pede("/api/marcar", dict(chave="10.1/a", marca="fora", ligada=""))[1])
        self.assertEqual(estado["marcas"], dict(fora=[], lido=["10.1/a"], essencial=[], fichado=[], motivos={}, etiquetas=[]))
        for pedido in (dict(chave="10.1/a", marca="x"), dict(chave="10.1/fora", marca="lido")):
            self.assertEqual(self.pede("/api/marcar", pedido)[0], 400)

    def test_etiquetas_criadas_editadas_e_tiradas(self):
        def muda(**pedido):
            codigo, corpo = self.pede("/api/etiquetas", pedido)
            return codigo, json.loads(corpo)
        nova = muda(acao="criar", nome="  Related   work ", cor="azul", chave="10.1/a")[1]["marcas"]["etiquetas"][0]
        self.assertEqual((nova["nome"], nova["artigos"]), ("Related work", ["10.1/a"]))
        for errado in (dict(acao="criar", nome="related WORK", cor="rosa", chave="10.1/a"), dict(acao="criar", nome=" ", cor="rosa", chave="10.1/a"), dict(acao="criar", nome="x" * 41, cor="rosa", chave="10.1/a"),
                       dict(acao="criar", nome="X", cor="url(x)", chave="10.1/a"), dict(acao="por", id=nova["id"], chave="10.1/fora"), dict(acao="por", id="x", chave="10.1/a"), dict(acao="x")):
            self.assertEqual(muda(**errado)[0], 400, errado)
        self.assertEqual(muda(acao="tirar", id=nova["id"], chave="10.1/a")[1]["marcas"]["etiquetas"][0]["artigos"], [])
        for _ in range(2):
            self.assertEqual(muda(acao="por", id=nova["id"], chave="10.1/a")[1]["marcas"]["etiquetas"][0]["artigos"], ["10.1/a"])
        self.pede("/api/marcar", dict(chave="10.1/a", marca="lido", ligada="sim"))
        self.assertEqual(muda(acao="editar", id=nova["id"], nome="Related Work", cor="rosa")[1]["marcas"]["etiquetas"], [dict(id=nova["id"], nome="Related Work", cor="rosa", artigos=["10.1/a"])])
        self.assertIn("Related Work", (self.pasta / "marcas.js").read_text())
        self.assertEqual(muda(acao="excluir", id=nova["id"])[1]["marcas"]["etiquetas"], [])

    def test_adiciona_tira_e_repoe_colunas_sem_usar_o_claude(self):
        self.troca(classificacao, CLASSIFICACOES=self.pasta)
        self.troca(matriz, GERADOS=self.pasta, le_nos=lambda: NOS)
        muda = lambda **pedido: self.pede("/api/coluna", pedido)
        with patch.object(classificacao, "chama_skill") as skill:
            _, texto = muda(acao="adicionar", nome=" Código  aberto ", texto="Há código?")
            self.assertEqual(json.loads(texto)[-1], dict(id="codigo_aberto", nome="Código aberto", texto="Há código?", ativa=True))
            self.assertIn("codigo_aberto", (self.pasta / "matriz.js").read_text())
            for pedido in (dict(acao="adicionar", nome="código aberto", texto="x"), dict(acao="adicionar", nome="", texto="x"), dict(acao="retirar", id="nada"), dict(acao="x"),
                           dict(acao="adicionar", nome="n" * 41, texto="x")):
                self.assertEqual(muda(**pedido)[0], 400, pedido)
            muda(acao="retirar", id="codigo_aberto")
            self.assertEqual(colunas.ativas(), [c | dict(ativa=True) for c in colunas.INICIAIS])
            muda(acao="adicionar", nome="Código aberto", texto="Outra?")
            self.assertEqual(colunas.ativas()[-1]["id"], "codigo_aberto_2")
            muda(acao="repor", id="codigo_aberto")
        skill.assert_not_called()
        self.assertEqual(len(colunas.ativas()), len(colunas.INICIAIS) + 2)


class ArtigoSemPdf(unittest.TestCase):
    def test_entra_no_grafo_e_sai_da_lista_quando_o_pdf_chega(self):
        incluidos = [dict(doi="a", titulo="A", ano=2020)]
        artigos = grafo.junta_incluidos([], incluidos)
        vazias = dict(openalex={}, semantic={}, crossref={}, refs_openalex={})
        self.assertIsNone(grafo.monta_grafo(artigos, vazias)["nos"][0]["pdf"])
        com_pdf = [dict(pdf="/x/a.pdf", titulo="A", doi="a")]
        self.assertEqual(grafo.junta_incluidos(com_pdf, incluidos), com_pdf)

    def test_pdf_da_revista_substitui_a_versao_do_arxiv(self):
        titulo = "Matrix Decomposition for Massive MIMO"
        com_pdf = [dict(pdf="/x/a.pdf", titulo=titulo, doi="10.1/revista")]
        self.assertEqual(grafo.junta_incluidos(com_pdf, [dict(doi="10.48550/arxiv.1", titulo=titulo.upper(), ano=2020)]), com_pdf)

    def test_guarda_o_que_a_busca_trouxe_se_a_coleta_nao_acha_o_artigo(self):
        a = achado("10.48550/arxiv.1", "A") | dict(autores=["Ana Li"], resumo="r", veiculo="arXiv")
        so_doi = dict(doi="b", titulo="B")
        nos = grafo.monta_grafo(grafo.junta_incluidos([], [a, so_doi]), dict(openalex={}, semantic={}, crossref={}, refs_openalex={}))["nos"]
        self.assertEqual([nos[0][c] for c in ("curto", "autores", "ano", "resumo", "veiculo")], ["Li 2024", ["Ana Li"], 2024, "r", "arXiv"])
        self.assertIsNone(nos[1]["ano"])


class Matriz(ComPasta):
    def test_gravar_usa_so_o_que_esta_salvo(self):
        self.troca(classificacao, CLASSIFICACOES=self.pasta)
        self.troca(matriz, GERADOS=self.pasta, le_nos=lambda: NOS)
        with patch.object(classificacao, "chama_skill") as skill:
            matriz.grava_matriz()
        skill.assert_not_called()
        self.assertIn("const MATRIZ = {}", (self.pasta / "matriz.js").read_text())

    def test_resposta_do_texto_completo_vale_mais_e_a_do_resumo_cobre_o_que_falta(self):
        um = lambda tipo, **respostas: dict(tipo=tipo, modelo="haiku", versoes={}, problemas=[f"{i}: {tipo}" for i in respostas], respostas={i: dict(resposta=r) for i, r in respostas.items()})
        linha = matriz.junta(um("resumo", a="nao", b="sim"), um("completo", a="sim"), [dict(id="a", texto=""), dict(id="b", texto="")])
        self.assertEqual({i: (r["resposta"], r["tipo"]) for i, r in linha["respostas"].items()}, dict(a=("sim", "completo"), b=("sim", "resumo")))
        self.assertEqual(linha["problemas"], ["a: completo", "b: resumo"])


class Pergunta(ComPasta):
    def responde(self, *partes, leituras=()):
        self.troca(pergunta, RESPOSTAS=self.pasta / "respostas.json", GERADOS=self.pasta, le_nos=lambda: NOS)
        resposta = dict(partes=[dict(texto="t", artigos=a) for a in partes], leituras=[dict(artigo=n, motivo="m") for n in leituras], limites="")
        with patch.object(pergunta, "chama_skill", return_value=dict(structured_output=resposta)):
            return pergunta.responde("Quem?")

    def test_guarda_a_chave_dos_artigos_e_as_perguntas_anteriores(self):
        self.assertEqual(self.responde([2, 1, 2])["partes"][0]["artigos"], ["t:B", "10.1/a"])
        self.responde()
        self.assertEqual(len(pergunta.le_respostas()), 2)

    def test_indica_o_que_ler_e_recusa_leitura_inventada(self):
        self.assertEqual(self.responde([1], leituras=[2])["leituras"], [dict(artigo="t:B", motivo="m")])
        with self.assertRaises(RuntimeError):
            self.responde([1], leituras=[3])

    def test_so_le_os_artigos_em_uso(self):
        marcas.marca("10.1/a", marcas.FORA, True)
        self.assertEqual(self.responde([1])["partes"][0]["artigos"], ["t:B"])
        marcas.marca("t:B", marcas.FORA, True)
        with self.assertRaises(SystemExit):
            self.responde()

    def test_sem_artigo_em_uso_os_assuntos_nao_sao_apagados(self):
        self.troca(temas, TEMAS=self.pasta / "temas.json", GERADOS=self.pasta, le_nos=lambda: NOS)
        for n in NOS:
            marcas.marca(classificacao.chave_artigo(n), marcas.FORA, True)
        with self.assertRaises(SystemExit):
            temas.gera_temas(refazer=True)
        self.assertFalse((self.pasta / "temas.json").exists())

    def test_recusa_artigo_inventado_ou_parte_sem_artigo(self):
        for artigos in ([3], [0], []):
            with self.assertRaises(RuntimeError):
                self.responde(artigos)
        self.assertEqual(pergunta.le_respostas(), [])


class Sugestao(ComPasta):
    def sugere(self, *sugestoes, duvida="Qual?"):
        resposta = dict(structured_output=dict(termos=[dict(termo=t, motivo="m") for t in sugestoes]))
        with patch.object(sugestao, "chama_skill", return_value=resposta) as self.skill:
            sugestao.sugere(duvida)

    def test_sugestao_espera_aprovacao_antes_da_busca(self):
        self.sugere("um", " UM ", "(torto")
        self.assertEqual([(t["termo"], t["estado"], t["duvida"]) for t in termos.le_termos()], [("um", "sugerido", "Qual?")])
        with patch.object(busca, "busca_artigos") as api, self.assertRaises(SystemExit):
            busca.busca_pendentes()
        api.assert_not_called()
        termos.decide(["um"], termos.APROVADO)
        self.assertEqual([t["termo"] for t in termos.por_buscar()], ["um"])

    def test_recusado_vai_no_pedido_e_nao_volta(self):
        termos.cadastra("velho")
        termos.decide(["velho"], termos.RECUSADO)
        with self.assertRaises(SystemExit):
            self.sugere("Velho")
        self.assertIn("velho (recusado)", self.skill.call_args.args[1])
        self.assertEqual(termos.aprovados(), [])

    def test_usa_o_resumo_da_pesquisa_e_so_os_titulos_dos_artigos(self):
        with self.assertRaises(SystemExit):
            self.sugere("um", duvida=" ")
        self.skill.assert_not_called()
        sugestao.RESUMO.write_text("inversor em FPGA")
        self.sugere("um", duvida="")
        self.assertIn("inversor em FPGA", self.skill.call_args.args[1])
        self.assertNotIn("ra", self.skill.call_args.args[1].split("<artigos>")[1].split())


class SugestaoDeColunas(ComServidor):
    def setUp(self):
        super().setUp()
        self.troca(classificacao, CLASSIFICACOES=self.pasta)
        self.troca(matriz, GERADOS=self.pasta, le_nos=lambda: NOS)

    def sugere(self, *nomes):
        resposta = dict(structured_output=dict(colunas=[dict(nome=n, texto=f"{n}?", motivo="m") for n in nomes]))
        with patch.object(sugestao, "chama_skill", return_value=resposta) as self.skill:
            sugestao.sugere_colunas()

    def test_so_entra_na_matriz_depois_de_aceita(self):
        antes = json.loads(self.pede("/api/estado")[1])["previas"]["classificar"]
        self.sugere("Open  source", "open source", "x" * 41, " ", colunas.INICIAIS[0]["nome"].upper())
        nova = dict(id="open_source", nome="Open source", texto="Open source?")
        self.assertEqual(colunas.le_colunas()[len(colunas.INICIAIS):], [nova | dict(ativa=False, sugerida=True, motivo="m")])
        self.assertEqual(colunas.ativas(), [c | dict(ativa=True) for c in colunas.INICIAIS])
        self.assertEqual(json.loads(self.pede("/api/estado")[1])["previas"]["classificar"], antes)
        self.assertIn('"sugerida": true', (self.pasta / "matriz.js").read_text())
        self.assertEqual(json.loads(self.pede("/api/coluna", dict(acao="repor", id="open_source"))[1])[-1], nova | dict(ativa=True))

    def test_recusada_vai_no_pedido_e_nao_volta(self):
        self.sugere("Open source")
        self.assertEqual(json.loads(self.pede("/api/coluna", dict(acao="retirar", id="open_source"))[1])[-1], dict(id="open_source", nome="Open source", texto="Open source?", ativa=False))
        with self.assertRaises(SystemExit):
            self.sugere("OPEN source")
        self.assertIn("- Open source (removed): Open source?", self.skill.call_args.args[1])

    def test_nao_aceita_nome_que_ja_esta_na_matriz(self):
        self.sugere("Open source")
        colunas.adiciona("open source", "Outra?")
        self.assertEqual(self.pede("/api/coluna", dict(acao="repor", id="open_source"))[0], 400)

    def test_sem_artigos_em_uso_nada_vai_ao_claude(self):
        self.troca(sugestao, le_nos=lambda: [])
        with self.assertRaisesRegex(SystemExit, "Nothing was sent"):
            self.sugere("Open source")
        self.skill.assert_not_called()


class Busca(ComPasta):
    def busca(self, *respostas, acao=busca.busca_pendentes):
        with patch.object(busca, "busca_artigos", side_effect=respostas) as self.api:
            acao()

    def test_guarda_uma_vez_cada_artigo_fora_da_base(self):
        termos.cadastra("um\ndois")
        self.busca(([achado("10.1/a"), achado("10.1/n"), achado(None, "Sem DOI")], {}), ([achado("10.1/n"), achado("10.1/m")], {}))
        self.assertEqual([(a["doi"], a["termos"]) for a in busca.pendentes()], [("10.1/n", ["um", "dois"]), ("10.1/m", ["dois"])])
        self.assertEqual([(t["achados"], t["faltam"]) for t in termos.le_termos()], [(3, []), (2, [])])
        self.assertIn("10.1/m", (self.pasta / "candidatos.js").read_text())

    def test_quem_nao_foi_decidido_continua_nos_outros_dias_e_recusado_nao_volta(self):
        busca.registra("um", [achado("10.1/n"), achado("10.1/m")])
        busca.decide(["10.1/m"], busca.RECUSAR)
        with patch.object(busca, "date") as amanha:
            amanha.today.return_value = "2999-01-01"
            busca.registra("um", [achado("10.1/m"), achado("10.1/k")])
        self.assertEqual([a["doi"] for a in busca.pendentes()], ["10.1/n", "10.1/k"])

    def test_versao_do_arxiv_de_artigo_que_ja_esta_na_base_nao_e_candidata(self):
        titulo = "Decentralized Baseband Processing for MIMO"
        self.troca(busca, le_nos=lambda: [dict(NOS[0], titulo=titulo)])
        busca.registra("um", [achado("10.48550/arxiv.1", titulo.upper()), achado("10.1/x", "Another long enough paper title"), achado("10.1/y", "Another long enough paper title")])
        self.assertEqual([a["doi"] for a in busca.pendentes()], ["10.1/x"])

    def test_repete_so_a_base_que_faltou_e_nao_insiste_na_que_atingiu_o_limite(self):
        termos.cadastra("um\ndois")
        with self.assertRaises(SystemExit):
            self.busca(([achado("10.1/n")], {"OpenAlex": bases.Limite("limite")}), ([], {"arXiv": RuntimeError("fora")}))
        self.assertEqual([c.args[2] for c in self.api.call_args_list], [["OpenAlex", "Crossref", "arXiv"], ["Crossref", "arXiv"]])
        self.assertEqual([t["faltam"] for t in termos.le_termos()], [["OpenAlex"], ["OpenAlex", "arXiv"]])
        self.busca(([], {}), ([], {}))
        self.assertEqual([c.args[2] for c in self.api.call_args_list], [["OpenAlex"], ["OpenAlex", "arXiv"]])
        self.assertEqual(termos.por_buscar(), [])

    def test_novidades_repete_os_aprovados_so_entre_os_recentes(self):
        termos.cadastra("um\ndois\nfora")
        termos.decide(["fora"], termos.RECUSADO)
        with self.assertRaises(SystemExit):
            self.busca(([], {"arXiv": RuntimeError("fora")}), ([achado("10.1/k")], {}), acao=busca.busca_novidades)
        self.assertTrue(all(c.args[1] for c in self.api.call_args_list))
        self.assertEqual([a["doi"] for a in busca.pendentes()], ["10.1/k"])
        self.assertEqual([t["recentes"] for t in busca.termos_e_buscas()], [0, 1, None])
        self.assertEqual(len(termos.por_buscar()), 2)  # os artigos mais antigos ainda nao foram procurados
        self.busca(([], {}), ([], {}))
        self.assertEqual([t["recentes"] for t in busca.termos_e_buscas()], [None, None, None])


    def test_periodo_repete_os_aprovados_e_nao_vale_como_todos_os_anos(self):
        termos.cadastra("um\ndois")
        self.busca(([], {}), ([], {}))
        termos.cadastra("tres")
        self.busca(([achado("10.1/k")], {}), ([], {}), ([achado("10.1/k")], {}), acao=lambda: busca.busca_no_periodo("2018-2022\n"))
        self.assertEqual({(str(c.args[1]), str(c.args[3])) for c in self.api.call_args_list}, {("2018-01-01", "2022-12-31")})
        self.assertEqual([t["termo"] for t in termos.por_buscar()], ["tres"])
        self.assertEqual([(t["recentes"], t["periodo"]) for t in busca.termos_e_buscas()], [(None, ""), (None, ""), (1, "2018-2022")])
        self.assertEqual([b.get("periodo") for b in busca.le_json(busca.BUSCAS, [])], [None] * 2 + ["2018-2022"] * 3)
        self.busca(([], {}), acao=lambda: busca.busca_no_periodo(""))
        self.assertEqual(self.api.call_args.args[1:], (None, ["OpenAlex", "Crossref", "arXiv"], None))
        self.assertEqual(termos.por_buscar(), [])

    def test_mais_relevantes_repete_os_aprovados_e_nao_vale_como_a_busca_completa(self):
        termos.cadastra("um")
        criterio = dict(quantos=10, ordem="citados", minimo=5)
        self.busca(([achado("10.1/k")], {}), acao=lambda: busca.busca_no_periodo(*busca.le_pedido('{"periodo": "", "quantos": "10", "ordem": "citados", "minimo": "5"}')))
        self.assertEqual(self.api.call_args.kwargs, dict(criterio=criterio))
        self.assertEqual([(t["recentes"], t["criterio"]) for t in busca.termos_e_buscas()], [(1, criterio)])
        self.assertEqual(len(termos.por_buscar()), 1)

    def test_le_o_pedido_da_busca(self):
        self.assertEqual(busca.le_pedido(""), ("", None))
        self.assertEqual(busca.le_pedido('{"periodo": "2018-", "quantos": "", "ordem": "proximos", "minimo": "0"}'), ("2018-", None))
        self.assertEqual(busca.le_criterio(ordem="por_ano"), dict(quantos=25, ordem="por_ano", minimo=0))
        for errado in ("x", "[]", '{"quantos": 10}', '{"quantos": "0"}', '{"quantos": "101"}', '{"quantos": "-1"}', '{"minimo": "a"}', '{"ordem": "x"}', '{"outro": "1"}', '{"periodo": "2018"}'):
            with self.assertRaises(ValueError, msg=errado):
                busca.le_pedido(errado)

    def test_le_o_periodo(self):
        self.assertEqual([[d and str(d) for d in busca.le_periodo(p)] for p in ("", "2020-2020", "2018-", "-2022")],
                         [[None, None], ["2020-01-01", "2020-12-31"], ["2018-01-01", None], [None, "2022-12-31"]])
        for errado in ("-", "2018", "2022-2018", "20-22", "abc", "2018-2022-2023"):
            with self.assertRaises(ValueError, msg=errado):
                busca.le_periodo(errado)


class Grupos(ComPasta):
    def separa(self, *respostas, **opcoes):
        self.troca(grupos, POR_CHAMADA=1)
        with patch.object(temas, "chama_skill", side_effect=[r if isinstance(r, Exception) else dict(structured_output=r) for r in respostas]) as self.skill:
            grupos.separa(**opcoes)

    def test_falha_na_segunda_chamada_guarda_a_primeira(self):
        busca.registra("um", [achado("10.1/n"), achado("10.1/m"), achado("10.1/r")])
        busca.registra("dois", [achado("10.1/m")])
        busca.decide(["10.1/r"], busca.RECUSAR)
        with self.assertRaises(RuntimeError):
            self.separa(dict(temas=[dict(nome="T", descricao="d")], artigos=[dict(numero=1, tema="T")]), RuntimeError("caiu"))
        self.assertEqual(busca.le_grupos()["artigos"], {"10.1/m": 0})  # o achado por mais termos vai primeiro
        self.separa(dict(artigos=[dict(numero=1, tema="nenhum")]))
        self.assertEqual(self.skill.call_count, 1)
        self.assertEqual(busca.le_grupos()["artigos"], {"10.1/m": 0, "10.1/n": None})
        with self.assertRaises(SystemExit):
            self.separa()

    def test_conta_as_chamadas(self):
        self.assertEqual([grupos.chamadas(n) for n in (0, 1, 60, 61)], [0, 1, 1, 2])


class Confronto(ComPasta):
    VAZIA = dict(visao="v", proximos=[], pressiona=[], ideias=[], tendencias=[], olhar=[], limites="")

    def setUp(self):
        super().setUp()
        busca.registra("um", [achado(f"10.1/{n}") | dict(resumo=r) for n, r in (("m", "rm"), ("n", "rn"), ("o", ""), ("p", "rp"))])
        busca.GRUPOS.write_text(json.dumps(dict(temas=[dict(nome="T", descricao="d")], artigos={"10.1/m": 0, "10.1/n": 0, "10.1/o": 0, "10.1/p": None})))
        (self.pasta / "resumo.txt").write_text("- Uses the Cholesky\n  decomposition.\n")

    def confronta(self, grupo="0", **partes):
        with patch.object(confronto, "chama_skill", return_value=dict(structured_output=self.VAZIA | partes)) as self.skill:
            return confronto.confronta(grupo)

    def test_envia_so_o_grupo_que_espera_e_guarda_pelo_nome(self):
        busca.decide(["10.1/n"], busca.RECUSAR)
        nova = self.confronta(proximos=[dict(texto="t", artigos=[2, 1, 2], ponto="the Cholesky decomposition")])
        enviado = self.skill.call_args.args[1]
        self.assertIn("Uses the Cholesky", enviado)
        self.assertEqual([t in enviado for t in ("rm", "rn", "rp", "(no abstract)")], [True, False, False, True])
        self.assertEqual((nova["lidos"], nova["sem_resumo"]), (["10.1/m", "10.1/o"], ["10.1/o"]))
        self.assertEqual(nova["proximos"], [dict(texto="t", artigos=["10.1/o", "10.1/m"], ponto="the Cholesky decomposition")])
        self.confronta("nenhum")
        self.assertEqual(list(confronto.le_confrontos()), ["T", "nenhum"])

    def test_compara_so_os_escolhidos_e_guarda_as_anteriores(self):
        self.confronta()
        nova = self.confronta("0\n10.1/n\n")
        self.assertEqual([t in self.skill.call_args.args[1] for t in ("rm", "rn")], [False, True])
        self.assertEqual((nova["lidos"], nova["fora"]), (["10.1/n"], ["10.1/m", "10.1/o"]))
        self.assertEqual([len(c["lidos"]) for c in confronto.le_confrontos()["T"]], [1, 3])
        with self.assertRaises(SystemExit):
            self.confronta("0\n10.1/p")  # de outro grupo
        self.skill.assert_not_called()

    def test_le_a_comparacao_guardada_sem_lista(self):
        confronto.CONFRONTOS.write_text(json.dumps(dict(T=dict(lidos=["10.1/m"]))))
        self.confronta()
        self.assertEqual([len(c["lidos"]) for c in confronto.le_confrontos()["T"]], [3, 1])

    def test_ponto_inventado_sai_e_tendencia_precisa_de_tres(self):
        nova = self.confronta(ideias=[dict(texto="t", artigos=[1], ponto="uses LDL")], tendencias=[dict(texto="a", artigos=[1, 2, 2]), dict(texto="b", artigos=[1, 2, 3])],
                              olhar=[dict(artigo=1, motivo="x"), dict(artigo=1, motivo="y")])
        self.assertEqual((nova["ideias"][0]["ponto"], [t["texto"] for t in nova["tendencias"]], nova["olhar"]), ("", ["b"], [dict(artigo="10.1/m", motivo="x")]))

    def test_recusa_artigo_de_fora_ou_item_sem_artigo(self):
        for partes in (dict(olhar=[dict(artigo=4, motivo="m")]), dict(tendencias=[dict(texto="t", artigos=[0])]), dict(ideias=[dict(texto="t", artigos=[], ponto="")])):
            with self.assertRaises(RuntimeError):
                self.confronta(**partes)
        self.assertEqual(confronto.le_confrontos(), {})

    def test_sem_resumo_da_pesquisa_ou_sem_artigo_nao_gasta(self):
        for grupo in ("1", "novos"):
            with self.assertRaises(SystemExit):
                self.confronta(grupo)
        (self.pasta / "resumo.txt").unlink()
        with self.assertRaises(SystemExit):
            self.confronta()
        self.skill.assert_not_called()


class Consulta(unittest.TestCase):
    TERMO = 'Cholesky AND "matrix inversion" AND (FPGA OR ASIC)'

    def test_traduz_para_o_arxiv_e_para_palavras(self):
        self.assertEqual(consulta.para_arxiv(consulta.le(self.TERMO)), '(all:cholesky AND all:"matrix inversion" AND (all:fpga OR all:asic))')
        self.assertEqual(consulta.para_arxiv(consulta.le("massive O-RAN")), '(all:massive AND all:"o ran")')
        self.assertEqual(consulta.le("a OR b AND c"), ("OR", ["a", ("AND", ["b", "c"])]))
        self.assertEqual(consulta.em_palavras(consulta.le(self.TERMO)), "cholesky matrix inversion fpga asic")

    def test_casa_com_palavras_inteiras(self):
        casa = lambda texto: consulta.casa(consulta.le(self.TERMO), texto)
        self.assertTrue(casa("Cholesky-based matrix inversions on FPGAs"))
        self.assertFalse(casa("Cholesky matrix inversion: basic ideas"))
        self.assertFalse(casa("Cholesky inversion of a matrix on FPGA"))

    def test_recusa_termo_mal_escrito(self):
        for termo in ('"a', "(a", "a)", "a AND", "OR a", "a AND NOT b", "()", '""', ""):
            with self.assertRaises(ValueError, msg=termo):
                consulta.le(termo)


class Bases(unittest.TestCase):
    def test_le_crossref_e_arxiv(self):
        a = bases.de_crossref({"DOI": "10.1/A", "title": ["R&amp;D"], "author": [{"given": "Ana", "family": "Li"}], "issued": {"date-parts": [[2024, 1]]}, "abstract": "<jats:p>Um</jats:p>"})
        self.assertEqual((a["doi"], a["titulo"], a["ano"], a["autores"], a["resumo"]), ("10.1/a", "R&D", 2024, ["Ana Li"], "Um"))
        xml = '<entry xmlns="http://www.w3.org/2005/Atom"><id>http://arxiv.org/abs/2401.00001v2</id><title>T\n x</title><published>2024-01-01</published><author><name>Ana</name></author></entry>'
        a = bases.de_arxiv(bases.ET.fromstring(xml))
        self.assertEqual((a["doi"], a["titulo"], a["ano"], a["veiculo"]), ("10.48550/arxiv.2401.00001", "T x", 2024, "arXiv"))

    def test_junta_o_mesmo_artigo_e_segue_sem_a_base_que_falhou(self):
        a, b, sem_doi = achado("10.1/a", "Um"), achado("10.1/b", "Dois"), achado(None, "Dois")
        def cai(*_):
            raise RuntimeError("erro HTTP 500")
        with patch.dict(bases.BASES, {"OpenAlex": lambda *_: [a, sem_doi], "Crossref": lambda *_: [b], "arXiv": cai}):
            artigos, falhas = bases.busca_artigos("x")
        self.assertEqual([(x["doi"], x["bases"]) for x in artigos], [("10.1/b", ["OpenAlex", "Crossref"]), ("10.1/a", ["OpenAlex"])])
        self.assertEqual({b: str(e) for b, e in falhas.items()}, {"arXiv": "erro HTTP 500"})

    def test_crossref_so_fica_com_o_que_cumpre_o_termo(self):
        obras = [{"DOI": f"10.1/{i}", "title": [t]} for i, t in enumerate(("Massive MIMO on FPGA", "Massive MIMO basics"))]
        with patch.object(bases, "consulta") as api:
            api.return_value.json.return_value = {"message": {"items": obras}}
            self.assertEqual([a["doi"] for a in bases.busca_crossref('"massive MIMO" AND FPGA', None)], ["10.1/0"])
            self.assertEqual(len(bases.busca_crossref("massive mimo", None)), 2)

    def test_escolhe_os_mais_relevantes_depois_de_juntar_as_bases(self):
        hoje, pedidos = bases.date.today().year, []
        feito = lambda doi, citado, ano: bases.artigo(doi, "Title " + doi, ano, [], "", citado, "")
        openalex = [feito("10.1/perto", 0, hoje), feito("10.1/antigo", 90, hoje - 29), feito("10.1/novo", 40, hoje - 1)]
        crossref, arxiv = [feito("10.1/perto", 7, hoje)], [feito("10.48550/arxiv.1", None, hoje)]

        def base(achados):
            return lambda termo, desde, ate, **extras: pedidos.append(extras) or achados
        with patch.dict(bases.BASES, {"OpenAlex": base(openalex), "Crossref": base(crossref), "arXiv": base(arxiv)}):
            escolhe = lambda **c: [a["doi"] for a in bases.busca_artigos("x", criterio=dict(quantos=2, ordem="proximos", minimo=0) | c)[0]]
            self.assertEqual(escolhe(quantos=1), ["10.1/perto"])
            self.assertEqual(escolhe(ordem="citados"), ["10.1/antigo", "10.1/novo"])
            self.assertEqual(escolhe(ordem="por_ano"), ["10.1/novo", "10.1/perto"])
            self.assertEqual(escolhe(minimo=7, quantos=100), ["10.1/perto", "10.1/antigo", "10.1/novo"])
        self.assertEqual([p["quantos"] for p in pedidos[::3]], [3, 6, 6, bases.MAIS_PROXIMOS])

    def test_cada_base_recebe_o_periodo(self):
        de, ate = bases.date(2018, 1, 1), bases.date(2022, 12, 31)
        casos = [(de, ate, "from_publication_date:2018-01-01,to_publication_date:2022-12-31", ",from-pub-date:2018-01-01,until-pub-date:2022-12-31", "[201801010000 TO 202212312359]"),
                 (de, None, "from_publication_date:2018-01-01", ",from-pub-date:2018-01-01", "[201801010000 TO 299912312359]"),
                 (None, ate, "to_publication_date:2022-12-31", ",until-pub-date:2022-12-31", "[190001010000 TO 202212312359]")]
        with patch.object(bases, "consulta") as api, patch.object(bases.time, "sleep"):
            api.return_value.json.return_value = {"results": [], "message": {"items": []}}
            api.return_value.content = b"<feed/>"
            for inicio, fim, openalex, crossref, arxiv in casos:
                pedidos = [(busca_na_base("x", inicio, fim), api.call_args.args[1])[1] for busca_na_base in bases.BASES.values()]
                self.assertEqual(pedidos[0]["filter"], openalex)
                self.assertEqual(pedidos[1]["filter"], "type:journal-article,type:proceedings-article" + crossref)
                self.assertEqual(pedidos[2]["search_query"], "all:x AND submittedDate:" + arxiv)

    def test_espera_o_tempo_pedido_e_depois_desiste(self):
        cheia, boa = (SimpleNamespace(status_code=c, ok=c == 200, headers={"Retry-After": "7"}) for c in (429, 200))
        with patch.object(bases.time, "sleep") as pausa, patch.object(bases.requests, "get", side_effect=[cheia, boa, cheia, cheia]):
            self.assertIs(bases.consulta("u", {}), boa)
            pausa.assert_called_once_with(8)
            with self.assertRaises(bases.Limite):
                bases.consulta("u", {})


if __name__ == "__main__":
    unittest.main()
