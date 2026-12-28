import http.client, json, os, re, sys, tempfile, threading, time, unittest
from pathlib import Path
from unittest.mock import patch
from mapa import busca, classificacao, colunas, config, grafo, matriz, pergunta, servidor
from mapa.cli import cria_leitor
from mapa.tarefas import COM_CLAUDE, SEM_USAR_CLAUDE, Ocupado, Tarefas

NOS = [dict(doi="10.1/a", titulo="A", resumo="ra", ano=2020, curto="A 2020", pdf=None), dict(doi=None, titulo="B", resumo="", ano=2021, curto="B 2021", pdf=None)]


def programa(codigo):
    """Troca o mapa por um trecho de Python; os argumentos do comando chegam em sys.argv."""
    return (sys.executable, "-u", "-c", codigo)


class ComPasta(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.pasta = Path(pasta.name)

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


class ServePagina(ComPasta):
    def setUp(self):
        super().setUp()
        (self.pasta / "bruto").mkdir()
        self.troca(busca, INCLUIDOS=self.pasta / "incluidos.json")
        self.troca(servidor, GRAFO=self.pasta, le_nos=lambda: NOS, le_divisao=lambda: dict(temas=[], artigos={}))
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
        for corpo in (dict(acao="rm"), dict(acao="perguntar", texto=" "), dict(acao="texto", doi="10.1/fora", texto="x"), dict(acao=["avaliar"]), []):
            self.assertEqual(self.pede("/api/rodar", corpo)[0], 400, corpo)
        self.assertIsNone(self.servidor.tarefas.atual)

    def test_roda_e_conta_o_que_falta(self):
        self.assertEqual(self.pede("/api/rodar", dict(acao="copiar"))[0], 200)
        self.servidor.tarefas.linha.join(10)
        with patch.object(classificacao, "CLASSIFICACOES", self.pasta):
            estado = json.loads(self.pede("/api/estado")[1])
        self.assertEqual(estado["tarefa"]["mensagens"], ["feito"])
        self.assertEqual(estado["limites"], servidor.LIMITES)
        self.assertEqual({a: p["artigos"] for a, p in estado["previas"].items() if a in ("classificar", "agrupar")}, dict(classificar=1, agrupar=2))

    def test_inclui_so_o_que_veio_da_busca(self):
        self.assertEqual(self.pede("/api/incluir", dict(doi="10.1/n"))[0], 400)
        achado = busca.resultado(dict(doi="https://doi.org/10.1/N", title="Um <i>novo</i>", publication_year=2024))
        with patch.object(servidor.busca, "busca_artigos", return_value=[achado]):
            self.pede("/api/buscar?termo=novo")
        for _ in range(2):
            estado = json.loads(self.pede("/api/incluir", dict(doi="10.1/n"))[1])
        self.assertEqual(estado["incluidos"], [dict(doi="10.1/n", titulo="Um novo", ano=2024, no_mapa=False)])
        self.assertEqual(json.loads(self.pede("/api/retirar", dict(doi="10.1/n"))[1])["incluidos"], [])

    def test_adiciona_tira_e_repoe_colunas_sem_usar_o_claude(self):
        self.troca(colunas, COLUNAS=self.pasta / "perguntas.json")
        self.troca(classificacao, CLASSIFICACOES=self.pasta)
        self.troca(matriz, PAGINA=self.pasta, le_nos=lambda: NOS)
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


class Matriz(ComPasta):
    def test_gravar_usa_so_o_que_esta_salvo(self):
        self.troca(classificacao, CLASSIFICACOES=self.pasta)
        self.troca(matriz, PAGINA=self.pasta, le_nos=lambda: NOS)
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
    def responde(self, *partes):
        self.troca(pergunta, RESPOSTAS=self.pasta / "respostas.json", PAGINA=self.pasta, le_nos=lambda: NOS)
        resposta = dict(partes=[dict(texto="t", artigos=a) for a in partes], limites="")
        with patch.object(pergunta, "chama_skill", return_value=dict(structured_output=resposta)):
            return pergunta.responde("Quem?")

    def test_guarda_a_chave_dos_artigos_e_as_perguntas_anteriores(self):
        self.assertEqual(self.responde([2, 1, 2])["partes"][0]["artigos"], ["t:B", "10.1/a"])
        self.responde()
        self.assertEqual(len(pergunta.le_respostas()), 2)

    def test_recusa_artigo_inventado_ou_parte_sem_artigo(self):
        for artigos in ([3], [0], []):
            with self.assertRaises(RuntimeError):
                self.responde(artigos)
        self.assertEqual(pergunta.le_respostas(), [])


if __name__ == "__main__":
    unittest.main()
