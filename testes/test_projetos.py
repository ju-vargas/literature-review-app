import json, os, sys, tarfile, tempfile, unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from mapa import agenda, classificacao, cli, copia, fontes, grafo, projetos, servidor
from mapa.trava import travado
from testes.test_servidor import ComServidor


def lixeira_de_teste(caminho):
    """Nenhum teste pode mexer na lixeira de verdade."""
    os.replace(caminho, projetos.RAIZ / f"lixeira-{caminho.name}")


class ComProjetos(unittest.TestCase):
    def setUp(self):
        temporaria = tempfile.TemporaryDirectory()
        self.addCleanup(temporaria.cleanup)
        self.raiz = Path(temporaria.name)
        (self.raiz / "pagina").mkdir()
        (self.raiz / "projetos").mkdir()
        trocas = dict(RAIZ=self.raiz, PROJETOS=self.raiz / "projetos", ATALHO=self.raiz / "pagina/projeto", ANTIGOS=self.raiz / "dados",
                      RESUMO_ANTIGO=self.raiz / "resumo_tcc.txt", ACERVO_ANTIGO=self.raiz / "pdfs")
        for p in (patch.multiple(projetos, **trocas), patch.dict(os.environ), patch.object(projetos, "poe_na_lixeira", lixeira_de_teste)):
            p.start()
            self.addCleanup(p.stop)
        for nome in (projetos.VARIAVEL, "MAPA_ACERVO"):
            os.environ.pop(nome, None)


class Projetos(ComProjetos):
    def test_cria_um_projeto_vazio_que_a_pagina_consegue_abrir(self):
        id = projetos.cria(" Visão  computacional ", "Meu resumo")
        pasta = projetos.pasta(id)
        self.assertEqual((id, projetos.le(id)["nome"], projetos.acervo(id)), ("visao-computacional", "Visão computacional", pasta / "referencias"))
        self.assertTrue(projetos.acervo(id).is_dir())
        self.assertEqual(json.loads((pasta / "dados/perguntas.json").read_text()), [])
        self.assertEqual({a.name for a in (pasta / "pagina").iterdir()}, {"dados.js", "matriz.js", "projeto.js"})
        self.assertEqual(projetos.conta(id), dict(id=id, nome="Visão computacional", resumo="Meu resumo\n", artigos=0, lidos=0))

    def test_recusa_nome_repetido_e_caminho_que_nao_existe(self):
        projetos.cria("A")
        for campos in (dict(nome=" "), dict(nome="a"), dict(nome="B", pdfs="/nao/existe"), dict(nome="B", pdfs="relativo"), dict(nome="B", bib=str(self.raiz))):
            with self.assertRaises(ValueError, msg=campos):
                projetos.cria(**campos)
        self.assertEqual(projetos.lista(), ["a"])

    def test_nomes_diferentes_com_o_mesmo_id_nao_se_misturam(self):
        self.assertEqual([projetos.cria(nome) for nome in ("C++", "C--", "???")], ["c", "c-2", "projeto"])

    def test_editar_mantem_o_que_o_formulario_nao_mostra(self):
        id = projetos.cria("A")
        projetos.guarda(id, dict(titulos={"x.pdf": "X"}), "")
        projetos.edita(id, "A", "novo", str(self.raiz), "")
        self.assertEqual((projetos.le(id)["titulos"], projetos.le_resumo(id), projetos.acervo(id)), ({"x.pdf": "X"}, "novo\n", self.raiz))

    def test_escolhe_o_da_variavel_depois_o_ultimo_aberto(self):
        self.assertEqual(projetos.atual(), projetos.SEM_PROJETO)
        for nome in ("A", "B", "C"):
            projetos.cria(nome)
        self.assertEqual(projetos.atual(), "a")
        projetos.marca_atual("b")
        self.assertEqual(projetos.atual(), "b")
        self.assertEqual(projetos.ATALHO.resolve(), (projetos.pasta("b") / "pagina").resolve())
        projetos.marca_atual("c")
        self.assertEqual(projetos.ATALHO.resolve(), (projetos.pasta("c") / "pagina").resolve())
        os.environ[projetos.VARIAVEL] = "a"
        self.assertEqual(projetos.atual(), "a")
        os.environ[projetos.VARIAVEL] = "../fora"
        with self.assertRaises(SystemExit):
            projetos.atual()

    def test_sem_projeto_nenhum_comando_chega_ao_claude(self):
        with patch.object(classificacao.subprocess, "run") as claude, patch.object(sys, "argv", ["mapa", "sugerir", "uma duvida"]):
            with self.assertRaisesRegex(SystemExit, "No projects yet"):
                cli.main()
        claude.assert_not_called()

    def test_copia_todos_os_projetos_sem_os_pdfs(self):
        projetos.cria("A")
        projetos.cria("B")
        (projetos.pasta("a") / "referencias/x.pdf").write_text("pdf")
        destino = copia.copia_dados(projetos.PROJETOS, self.raiz / "copias")
        with tarfile.open(destino) as tar:
            nomes = tar.getnames()
        self.assertIn("projetos/b/projeto.json", nomes)
        self.assertFalse([n for n in nomes if "referencias" in n])


class Migracao(ComProjetos):
    def setUp(self):
        super().setUp()
        (projetos.ANTIGOS / "classificacao").mkdir(parents=True)
        (projetos.ANTIGOS / "grafo.json").write_text(json.dumps(dict(nos=[dict(titulo="A")])))
        (projetos.ANTIGOS / "classificacao/a.json").write_text("{}")
        (self.raiz / "pagina/dados.js").write_text("const DADOS = 1;")
        projetos.RESUMO_ANTIGO.write_text("resumo")

    def test_a_pesquisa_de_antes_vira_o_tcc_e_os_originais_ficam(self):
        projetos.migra()
        pasta = projetos.pasta("tcc")
        self.assertEqual((projetos.atual(), projetos.conta("tcc")["artigos"], projetos.le_resumo("tcc")), ("tcc", 1, "resumo"))
        self.assertTrue((pasta / "dados/classificacao/a.json").exists() and (pasta / "nomes_linhas.json").exists())
        self.assertEqual((self.raiz / "pagina/projeto/dados.js").read_text(), "const DADOS = 1;")
        self.assertTrue((projetos.ANTIGOS / "grafo.json").exists())

    def test_so_acontece_uma_vez(self):
        projetos.migra()
        projetos.edita("tcc", "Outro nome", "", "", "")
        projetos.migra()
        self.assertEqual((projetos.lista(), projetos.le("tcc")["nome"]), (["tcc"], "Outro nome"))

    def test_apagar_o_ultimo_projeto_nao_traz_o_antigo_de_volta(self):
        projetos.migra()
        projetos.exclui("tcc")
        projetos.migra()
        self.assertEqual((projetos.lista(), projetos.atual()), ([], projetos.SEM_PROJETO))
        self.assertFalse(projetos.ATALHO.is_symlink())


class Lixeira(unittest.TestCase):
    def test_se_a_lixeira_falhar_a_pasta_fica(self):
        with tempfile.TemporaryDirectory() as pasta:
            for resposta in (dict(return_value=SimpleNamespace(returncode=1, stderr="cheia")), dict(return_value=SimpleNamespace(returncode=0, stderr="")), dict(side_effect=FileNotFoundError)):
                with patch.object(projetos.subprocess, "run", **resposta), self.assertRaisesRegex(ValueError, "trash"):
                    projetos.poe_na_lixeira(Path(pasta))
            self.assertTrue(Path(pasta).is_dir())


class TrocaDeProjeto(ComServidor):
    """Herda o servidor de teste; os projetos ficam em outra pasta temporaria."""
    def setUp(self):
        super().setUp()
        ComProjetos.setUp(self)
        projetos.cria("A")
        projetos.cria("B")
        self.troca(servidor, PROJETO="a", GERADOS=projetos.pasta("a") / "pagina")

    def test_abrir_outro_encerra_este_servidor_depois_de_responder(self):
        codigo, texto = self.pede("/api/projeto", dict(acao="abrir", id="b"))
        self.assertEqual((codigo, json.loads(texto), self.servidor.proximo), (200, dict(id="b", reinicia=True), "b"))

    def test_renomear_mantem_a_pasta_e_o_resto_do_projeto(self):
        projetos.guarda("b", dict(titulos={"x.pdf": "X"}), "resumo")
        codigo, texto = self.pede("/api/projeto", dict(acao="renomear", id="b", nome=" Novo  nome "))
        self.assertEqual((codigo, [p["nome"] for p in json.loads(texto)["projetos"]]), (200, ["A", "Novo nome"]))
        self.assertEqual((projetos.lista(), projetos.le("b")["titulos"], projetos.le_resumo("b")), (["a", "b"], {"x.pdf": "X"}, "resumo\n"))
        self.assertIn("Novo nome", (projetos.pasta("b") / "pagina/projeto.js").read_text())
        for id, nome in (("b", "a"), ("b", " "), ("../a", "C"), ("b", "x" * 61)):
            self.assertEqual(self.pede("/api/projeto", dict(acao="renomear", id=id, nome=nome))[0], 400, (id, nome))
        self.assertIsNone(self.servidor.proximo)

    def test_apagar_outro_projeto_poupa_os_pdfs_de_fora(self):
        fora = self.raiz / "meus-pdfs"
        fora.mkdir()
        (fora / "x.pdf").write_text("pdf")
        projetos.edita("b", "B", "", str(fora), "")
        codigo, texto = self.pede("/api/projeto", dict(acao="excluir", id="b"))
        self.assertEqual((codigo, [p["id"] for p in json.loads(texto)["projetos"]]), (200, ["a"]))
        self.assertTrue((fora / "x.pdf").exists() and (self.raiz / "lixeira-b/projeto.json").exists())
        self.assertIsNone(self.servidor.proximo)

    def test_apagar_o_aberto_reinicia_em_outro_ou_sem_projeto(self):
        self.assertEqual(json.loads(self.pede("/api/projeto", dict(acao="excluir", id="a"))[1]), dict(id="b", reinicia=True))
        self.assertEqual((projetos.lista(), self.servidor.proximo), (["b"], "b"))

    def test_apagar_o_unico_reinicia_sem_projeto(self):
        projetos.exclui("b")
        self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id="a"))[0], 200)
        self.assertEqual((projetos.lista(), self.servidor.proximo), ([], projetos.SEM_PROJETO))

    def test_nao_apaga_projeto_desconhecido_nem_em_uso(self):
        for id in ("../a", "", "c"):
            self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id=id))[0], 400, id)
        with travado(pasta=projetos.pasta("b")):
            self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id="b"))[0], 409)
        self.servidor.tarefas.atual = dict(estado="rodando")
        self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id="b"))[0], 409)
        self.servidor.tarefas.atual = None
        self.assertEqual(projetos.lista(), ["a", "b"])

    def test_apagar_desliga_os_alertas_e_religa_se_a_lixeira_falhar(self):
        projetos.anota("b", alertas=True)
        with patch.object(agenda, "instala") as instala, patch.object(agenda, "remove") as remove:
            with patch.object(projetos, "poe_na_lixeira", side_effect=ValueError("cheia")):
                self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id="b"))[0], 400)
            self.assertEqual((projetos.le("b")["alertas"], instala.call_count, remove.call_count), (True, 1, 1))
            self.assertEqual(self.pede("/api/projeto", dict(acao="excluir", id="b"))[0], 200)
            self.assertEqual((projetos.lista(), instala.call_count, remove.call_count), (["a"], 1, 2))

    def test_abrir_o_mesmo_nao_reinicia(self):
        self.assertEqual(json.loads(self.pede("/api/projeto", dict(acao="abrir", id="a"))[1]), dict(id="a", reinicia=False))
        self.assertIsNone(self.servidor.proximo)

    def test_nao_troca_durante_uma_tarefa_nem_para_projeto_desconhecido(self):
        self.assertEqual(self.pede("/api/projeto", dict(acao="abrir", id="../a"))[0], 400)
        self.assertEqual(self.pede("/api/projeto", dict(acao="criar", nome="x" * 61))[0], 400)
        self.servidor.tarefas.atual = dict(estado="rodando")
        self.assertEqual(self.pede("/api/projeto", dict(acao="abrir", id="b"))[0], 409)
        self.servidor.tarefas.atual = None
        self.assertIsNone(self.servidor.proximo)

    def test_serve_os_dados_do_proprio_projeto_e_nada_alem_deles(self):
        projetos.marca_atual("b")
        self.assertIn('"id": "a"', self.pede("/projeto/projeto.js")[1])
        for rota in ("/projeto/../projeto.json", "/projeto/%2e%2e/resumo.txt", "/projeto//etc/passwd"):
            self.assertEqual(self.pede(rota)[0], 404, rota)


class ProjetoVazio(unittest.TestCase):
    def test_coletar_sem_artigos_nao_usa_a_internet(self):
        with patch.object(fontes.requests, "request") as rede:
            fontes.coleta_fontes([])
        rede.assert_not_called()

    def test_limite_da_openalex_para_na_hora_com_uma_explicacao(self):
        cheia = SimpleNamespace(status_code=429, ok=False, headers={"Retry-After": "22334"})
        with tempfile.TemporaryDirectory() as pasta, patch.object(fontes, "BRUTO", Path(pasta)), patch.object(fontes.time, "sleep") as pausa, \
                patch.dict(os.environ), patch.object(fontes.requests, "request", return_value=cheia) as rede:
            os.environ.pop(fontes.CHAVE_OPENALEX, None)
            with self.assertRaisesRegex(SystemExit, "api.openalex.org .* 6 h 13 min.*" + fontes.CHAVE_OPENALEX):
                fontes.coleta_fontes(["10.1/a"])
            self.assertEqual(rede.call_args.kwargs["headers"], {})
            os.environ[fontes.CHAVE_OPENALEX] = "segredo"
            with self.assertRaises(SystemExit) as erro:
                fontes.coleta_fontes(["10.1/a"])
            self.assertEqual(rede.call_args.kwargs["headers"], {"Authorization": "Bearer segredo"})
            self.assertNotIn("segredo", str(rede.call_args.kwargs["params"]))
            self.assertNotIn("segredo", str(erro.exception))
            with ThreadPoolExecutor(2) as ex:
                refs, faltas = fontes.referencias_openalex(["W1"], ex)
            self.assertEqual(refs, {})
            self.assertEqual((faltas["faltam"], faltas["total"], bool(faltas["volta"])), (1, 1, True))
            self.assertIn("6 h 13 min", faltas["aviso"])
        pausa.assert_not_called()
        self.assertEqual(rede.call_count, 3)

    def test_a_coleta_grava_o_que_faltou_baixar(self):
        faltas = dict(faltam=50, total=120, volta=None, aviso="limite")
        fontes_vazias = dict(openalex={}, semantic={}, crossref={}, refs_openalex={}, faltas=faltas)
        with tempfile.TemporaryDirectory() as pasta, patch.multiple(grafo, ARTIGOS=Path(pasta) / "artigos.json", FALTAS=Path(pasta) / "faltas.json", GRAFO=Path(pasta) / "grafo.json", GERADOS=Path(pasta),
                le_incluidos=lambda: [], coleta_fontes=lambda dois: fontes_vazias, une_versoes=lambda artigos, fontes: artigos, monta_grafo=lambda *a: dict(nos=[]), confere_versoes=lambda: None, mostra_resumo=lambda g: None,
                poe_latex=lambda *a: None, textos_dos_bibs=lambda: []), patch.object(grafo.versoes, "solta_diferentes", side_effect=lambda a: a):
            self.assertEqual(grafo.coleta(), "limite")
            self.assertEqual(json.loads((Path(pasta) / "faltas.json").read_text()), faltas)

    def test_coleta_os_aceitos_na_busca_mesmo_sem_nenhum_pdf_identificado(self):
        with tempfile.TemporaryDirectory() as pasta, patch.object(grafo, "ARTIGOS", Path(pasta) / "artigos.json"), \
                patch.object(grafo, "le_incluidos", return_value=[dict(doi="10.1/n", titulo="Novo")]), patch.object(grafo.versoes, "solta_diferentes", side_effect=lambda a: a), \
                patch.object(grafo, "coleta_fontes", side_effect=InterruptedError) as fontes_pedidas, self.assertRaises(InterruptedError):
            grafo.coleta()
        fontes_pedidas.assert_called_once_with(["10.1/n"])
