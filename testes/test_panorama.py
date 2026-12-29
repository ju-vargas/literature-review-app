import json, os, unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from mapa import agenda, alertas, bases, benchmarks, busca, comunidades, leitura, projetos, tendencias, termos, trava, trechos
from testes.test_projetos import ComProjetos
from testes.test_servidor import ComPasta, ComServidor, achado


def no(id, ano, *autores):
    return dict(id=id, doi=f"10.1/{id}", titulo=str(id), ano=ano, autores=list(autores), curto=str(id), pdf=None, resumo="")


class Comunidades(unittest.TestCase):
    def test_iniciais_juntam_a_mesma_pessoa_mas_nao_parentes_de_sobrenome(self):
        for a, b, igual in (("H. Prabhu", "Hemanth Prabhu", True), ("Jesús Rodríguez Sánchez", "Jesus Rodriguez Sanchez", True), ("Yuan-Hao Huang", "Yongming Huang", False), ("Ana", "Ana", True), ("", "Ana", False)):
            self.assertEqual(comunidades.mesma_pessoa(a, b), igual, (a, b))

    def test_bolha_e_citacao_nos_dois_sentidos_e_silencio_so_quando_dava_para_citar(self):
        nos = [no(0, 2018, "Ana Li"), no(1, 2020, "A. Li", "Rui Sá"), no(2, 2019, "Bo Wu"), no(3, 2021, "Bo Wu"), no(4, 2023, "Eva Reis"), no(5, 2010, "Ivo Dias")]
        cita = [dict(de=1, para=2), dict(de=3, para=0), dict(de=4, para=5)]
        c = comunidades.calcula(nos, cita, {f"10.1/{i}": 0 for i in range(5)})
        donos = [set(e["artigos"]) for e in c["equipes"]]
        self.assertEqual(donos[:2], [{"10.1/0", "10.1/1"}, {"10.1/2", "10.1/3"}])
        self.assertEqual(c["bolhas"], [[0, 1]])
        self.assertEqual(c["ignoram"], [])  # Eva podia citar so dois de cada equipe
        nos.append(no(6, 2024, "Eva Reis"))
        c = comunidades.calcula(nos, cita, {f"10.1/{i}": 0 for i in range(7)})
        self.assertEqual([p["possiveis"] for p in c["ignoram"]], [4, 4])
        self.assertEqual(comunidades.calcula([], [], {})["equipes"], [])


class Tendencias(ComPasta):
    def setUp(self):
        super().setUp()
        self.troca(tendencias, TENDENCIAS=self.pasta / "tendencias.json", GERADOS=self.pasta)

    def coleta(self, *respostas):
        with patch.object(tendencias, "consulta", side_effect=respostas) as api:
            tendencias.coleta()
        return api

    def test_completa_os_anos_vazios_e_guarda_o_que_deu_certo(self):
        hoje, boa = date.today().year, SimpleNamespace(json=lambda: dict(group_by=[dict(key=str(date.today().year - 1), count=7), dict(key="unknown", count=1)]))
        with self.assertRaises(SystemExit):
            self.coleta()
        termos.cadastra("um\ndois")
        with self.assertRaises(SystemExit):
            self.coleta(boa, bases.Limite("limite"))
        anos = tendencias.le_tendencias()["um"]["anos"]
        self.assertEqual((len(anos), anos[str(hoje - 1)], anos[str(hoje)]), (tendencias.ANOS, 7, 0))
        self.coleta(boa, boa)
        termos.decide(["um"], termos.RECUSADO)
        self.coleta(boa)
        self.assertEqual(list(tendencias.le_tendencias()), ["dois"])


class Benchmarks(ComPasta):
    def setUp(self):
        super().setUp()
        self.nos = [no(0, 2020, "A"), no(1, 2021, "B")]
        for i, texto in enumerate(("Synthesis results on a Virtex-7 FPGA show gains.", "The testbed is an fpga board.")):
            (self.pasta / f"{i}.md").write_text(texto)
        leitura.LEITURAS.write_text(json.dumps({f"10.1/{i}": dict(origem="md", arquivo=str(self.pasta / f"{i}.md"), fichamento=None) for i in range(2)}))
        self.troca(leitura, atualiza=lambda: None)
        self.troca(trechos, INDICE=self.pasta / "i.sqlite")
        self.troca(benchmarks, BENCHMARKS=self.pasta / "benchmarks.json", GERADOS=self.pasta, POR_CHAMADA=1, le_nos=lambda: self.nos)

    def test_mesmo_nome_com_outra_grafia_e_um_so_e_copia_falsa_sai(self):
        item = lambda nome, copia: dict(tipo="plataforma", nome=nome, copia=copia)
        respostas = [dict(structured_output=dict(artigos=[dict(numero=1, itens=i)])) for i in ([item("FPGA", "Virtex-7 FPGA"), item("GPU", "on a GPU")], [item("fpga", "an fpga board")])]
        with patch.object(benchmarks, "chama_skill", side_effect=respostas) as skill:
            benchmarks.extrai()
            self.assertIn("plataforma: FPGA", skill.call_args.args[1])
            with self.assertRaises(SystemExit):
                benchmarks.extrai()
        self.assertEqual([[i["nome"] for i in a["itens"]] for a in benchmarks.le_benchmarks().values()], [["FPGA"], ["FPGA"]])
        self.assertEqual(skill.call_count, 2)


class Alertas(ComPasta):
    def setUp(self):
        super().setUp()
        self.troca(alertas, ALERTAS=self.pasta / "alertas.json", BRUTO=self.pasta)
        obra = dict(doi="https://doi.org/10.1/0", authorships=[dict(author=dict(id="https://openalex.org/A1", display_name="Ana Li"))])
        (self.pasta / "oa_artigos_x.json").write_text(json.dumps(dict(results=[obra, obra | dict(doi="https://doi.org/10.1/fora")])))
        self.nos = [no(0, 2020, "Ana Li")]

    def vigia(self, achados=(), falhas=None, autor=()):
        with patch.object(busca, "busca_artigos", return_value=(list(achados), falhas or {})) as self.api, patch.object(alertas, "busca_autor", return_value=list(autor)) as self.do_autor:
            return alertas.vigia()

    def test_so_segue_autor_da_base(self):
        self.assertEqual(alertas.autores_da_base(self.nos, ["10.1/0"]), [dict(id="A1", nome="Ana Li", artigos=1, essenciais=1)])
        alertas.segue("A1", self.nos)
        with self.assertRaises(ValueError):
            alertas.segue("A9", self.nos)
        self.assertEqual(alertas.le_alertas()["autores"], [dict(id="A1", nome="Ana Li")])
        alertas.segue("A1", self.nos, False)
        self.assertEqual(alertas.le_alertas()["autores"], [])

    def test_avisa_so_o_que_e_novo_e_continua_da_ultima_vez(self):
        with self.assertRaises(SystemExit):
            self.vigia()
        termos.cadastra("um")
        alertas.segue("A1", self.nos)
        busca.registra("antes", [achado("10.1/v")])
        self.assertEqual(self.vigia([achado("10.1/v"), achado("10.1/n")], autor=[achado("10.1/m")]), ["10.1/n", "10.1/m"])
        self.assertEqual(self.vigia([achado("10.1/n")]), [])
        self.assertEqual(self.api.call_args.args[1], date.today() - alertas.FOLGA)
        self.assertEqual(alertas.le_alertas()["novos"], ["10.1/n", "10.1/m"])
        self.assertEqual(next(a for a in busca.pendentes() if a["doi"] == "10.1/m")["termos"], ["autor: Ana Li"])
        busca.decide(["10.1/n"], busca.RECUSAR)
        self.vigia()
        self.assertEqual(alertas.le_alertas()["novos"], ["10.1/m"])

    def test_falha_nao_adianta_a_data(self):
        termos.cadastra("um")
        alertas.segue("A1", self.nos)
        self.vigia(falhas={"OpenAlex": bases.Limite("limite")})
        salvo = alertas.le_alertas()
        self.assertEqual((salvo["ultima"], salvo["tentada"], len(salvo["falhas"])), (None, str(date.today()), 2))
        self.do_autor.assert_not_called()  # a OpenAlex ja tinha pedido para parar


class Agenda(ComProjetos):
    def setUp(self):
        super().setUp()
        os.environ["XDG_CONFIG_HOME"] = str(self.raiz / "config")
        projetos.cria("A")
        projetos.cria("B")

    def test_instala_com_o_primeiro_projeto_e_remove_com_o_ultimo(self):
        with patch.object(agenda.subprocess, "run", return_value=SimpleNamespace(returncode=0, stderr="")) as sistema:
            agenda.liga("a", True)
            agenda.liga("b", True)
            agenda.liga("a", False)
            self.assertEqual({a.name for a in agenda.pasta().iterdir()}, {"mapa-artigos-alertas.service", "mapa-artigos-alertas.timer"})
            agenda.liga("b", False)
        self.assertEqual(list(agenda.pasta().iterdir()), [])
        self.assertTrue(all(c.args[0][:2] == ["systemctl", "--user"] for c in sistema.call_args_list))

    def test_se_o_sistema_recusar_o_projeto_continua_desligado(self):
        with patch.object(agenda.subprocess, "run", return_value=SimpleNamespace(returncode=1, stderr="nao")), self.assertRaises(ValueError):
            agenda.liga("a", True)
        self.assertFalse(projetos.le("a").get("alertas"))

    def test_vigia_so_os_projetos_ligados_e_sem_claude(self):
        projetos.anota("b", alertas=True)
        with patch.object(alertas.subprocess, "run", return_value=SimpleNamespace(returncode=0)) as roda:
            alertas.vigia_todos()
        self.assertEqual([(c.kwargs["env"][projetos.VARIAVEL], c.kwargs["env"]["MAPA_SEM_CLAUDE"]) for c in roda.call_args_list], [("b", "1")])


class Trava(ComServidor):
    def test_dois_comandos_nao_gravam_juntos(self):
        with trava.travado(pasta=self.pasta), self.assertRaises(trava.EmUso):
            with trava.travado(pasta=self.pasta):
                pass
        with trava.travado(pasta=self.pasta):
            pass

    def test_a_pagina_espera_os_alertas_para_mexer_nos_termos(self):
        self.troca(trava, PASTA=self.pasta)
        with trava.travado():
            self.assertEqual(self.pede("/api/termos", dict(acao="cadastrar", termos="x"))[0], 409)
        self.assertEqual(self.pede("/api/termos", dict(acao="cadastrar", termos="x"))[0], 200)
