import json, tempfile, unittest
from json import dumps
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from mapa import classificacao, config, fontes as bases, grafo, temas
from mapa.acervo import dois_do_bib
from mapa.avaliacao import GABARITO
from mapa.caminho import monta_evolucao
from mapa.classificacao import Leitura, arquivo, chave_artigo, classifica_texto_completo, classificar, problemas
from mapa.colunas import INICIAIS
from mapa.copia import confere, copia_dados
from mapa.latex import chaves_dos_bibs, poe_latex
from mapa.linhas import autores_frequentes, da_nomes, divide
from mapa.textos import limpa_doi, norm, parecido

IDS = [p["id"] for p in INICIAIS]
LEITURA = Leitura("10.1/a", "resumo", "texto", "haiku")
RESPOSTA = {"structured_output": {p: dict(resposta="nao_informado", trecho="", justificativa="x") for p in IDS}, "usage": {}, "duration_ms": 1}


def fontes(**crossref):
    return dict(openalex={}, semantic={}, crossref=crossref, refs_openalex={})


def obra(sobrenome, ano, *refs):
    return {"author": [{"family": sobrenome}], "issued": {"date-parts": [[ano]]}, "reference": [{"DOI": r} for r in refs]}


def artigo(doi, titulo):
    return dict(doi=doi, titulo=titulo, pdf="/x/" + doi + ".pdf")


class Textos(unittest.TestCase):
    def test_norm_ignora_acentos_marcacao_e_pontuacao(self):
        self.assertEqual(norm("<i>Detecção</i> em MIMO-OFDM"), "deteccaoemmimoofdm")

    def test_parecido(self):
        self.assertEqual(parecido("Massive MIMO", "massive-mimo"), 1)
        self.assertLess(parecido("Massive MIMO detection", "Noise covariance"), 0.9)

    def test_limpa_doi(self):
        self.assertEqual(limpa_doi("https://doi.org/10.1/ABC"), "10.1/abc")
        self.assertIsNone(limpa_doi(None))

    def test_dois_do_bib(self):
        self.assertEqual(dois_do_bib("@article{a,\n title = {Um Titulo},\n doi = {10.1/X}\n}\n@misc{b,\n title = {Sem DOI},\n}"), {"umtitulo": "10.1/x"})


class Grafo(unittest.TestCase):
    def test_uniao_liga_doi_e_titulo_da_mesma_obra(self):
        u, titulo = grafo.Uniao(), "A sufficiently long paper title"
        a, b = u.add("10.1/a", titulo), u.add(None, titulo)
        self.assertEqual(u.raiz(a), u.raiz(b))

    def test_uniao_ignora_titulo_curto_sem_doi(self):
        self.assertIsNone(grafo.Uniao().add(None, "Curto"))

    def test_titulos_parecidos_com_dois_dois_nao_se_juntam(self):
        u, t1, t2 = grafo.Uniao(), "Decentralized massive MIMO detection part 1", "Decentralized massive MIMO detection part 2"
        nomes = grafo.registra_referencias(u, {"x": [("10.1/a", t1), ("10.1/b", t2)]})
        grafo.junta_titulos_parecidos(u, nomes)
        self.assertNotEqual(u.raiz("d:10.1/a"), u.raiz("d:10.1/b"))

    def test_citacoes_e_referencias_em_comum(self):
        g = grafo.monta_grafo([artigo("a", "A"), artigo("b", "B")], fontes(a=obra("Li", 2017, "b", "c"), b=obra("Wu", 2018, "c")))
        self.assertEqual(g["citacoes"], [dict(de=0, para=1)])
        self.assertEqual(g["comuns"], [dict(de=0, para=1, peso=1, titulos=["c"])])

    def test_artigo_novo_muda_o_nome_curto_mas_nao_a_chave(self):
        antigos, cr = [artigo("a", "A"), artigo("b", "B")], fontes(n=obra("Li", 2017), a=obra("Li", 2017), b=obra("Li", 2017))
        antes = {n["titulo"]: n for n in grafo.monta_grafo(antigos, cr)["nos"]}
        depois = {n["titulo"]: n for n in grafo.monta_grafo([artigo("n", "N"), *antigos], cr)["nos"]}
        self.assertEqual((antes["A"]["curto"], depois["A"]["curto"]), ("Li 2017a", "Li 2017b"))
        self.assertEqual(chave_artigo(antes["A"]), chave_artigo(depois["A"]))


class Caminho(unittest.TestCase):
    """Citacoes escritas como (citado, quem cita)."""
    def evolucao(self, *pares, anos=None):
        return monta_evolucao([dict(de=b, para=a) for a, b in pares], anos or [2000 + i for i in range(9)])

    def marcadas(self, evolucao, campo):
        return {(l["de"], l["para"]) for l in evolucao["ligacoes"] if l[campo]}

    def test_spc_conta_os_caminhos_que_passam_por_cada_ligacao(self):
        e = self.evolucao((0, 2), (1, 2), (2, 3), (3, 4), (3, 5), (0, 5))
        self.assertEqual({(l["de"], l["para"]): l["spc"] for l in e["ligacoes"]}, {(0, 2): 2, (1, 2): 2, (2, 3): 4, (3, 4): 2, (3, 5): 2, (0, 5): 1})

    def test_empates_ficam_no_caminho(self):
        e = self.evolucao((0, 1), (1, 2), (1, 3))
        self.assertEqual(e["principal"], [0, 1, 2, 3])
        self.assertEqual(self.marcadas(e, "principal"), {(0, 1), (1, 2), (1, 3)})

    def test_ramo_menos_percorrido_fica_fora(self):
        self.assertEqual(self.evolucao((0, 1), (1, 2), (2, 3), (4, 3))["principal"], [0, 1, 2, 3])

    def test_citacao_que_pula_etapas_nao_e_direta(self):
        self.assertEqual(self.marcadas(self.evolucao((0, 1), (1, 2), (0, 2)), "direta"), {(0, 1), (1, 2)})

    def test_ciclo_perde_a_ligacao_que_volta_no_tempo(self):
        e = self.evolucao((0, 1), (1, 2), (2, 0))
        self.assertEqual(e["retiradas"], [dict(de=2, para=0)])
        self.assertEqual(e["principal"], [0, 1, 2])

    def test_sem_citacoes(self):
        self.assertEqual(self.evolucao(), dict(principal=[], retiradas=[], ligacoes=[]))


class Linhas(unittest.TestCase):
    A, B = [{f"a{k}" for k in range(10)} | {f"so{i}"} for i in range(4)], [{f"b{k}" for k in range(10)} | {f"so{i}"} for i in range(4, 8)]

    def test_separa_quem_cita_fontes_diferentes(self):
        self.assertEqual(divide([*self.A, *self.B, {"z"}]), ([[0, 1, 2, 3], [4, 5, 6, 7]], [], [8]))

    def test_quem_se_divide_entre_dois_grupos_fica_na_fronteira(self):
        meio = {f"{g}{k}" for g in "ab" for k in range(5)}
        firmes, fronteira, _ = divide([*self.A, *self.B, meio])
        self.assertEqual((firmes, fronteira), ([[0, 1, 2, 3], [4, 5, 6, 7]], [8]))

    def test_sem_referencias_em_comum(self):
        self.assertEqual(divide([{"a"}, {"b"}, set()]), ([], [], [0, 1, 2]))

    def test_nome_segue_o_artigo_de_referencia(self):
        nos = [dict(doi=d, curto=d, citado=c) for d, c in (("n", 1), ("a", 0), ("b", 5), ("c", 9))]
        nomes = [dict(artigo="b", nome="Linha B"), dict(artigo="sumiu", nome="X")]
        self.assertEqual(da_nomes([[0, 1], [2], [3]], nos, nomes), [("Linha B", [2]), ("Linha de n", [0, 1]), ("Linha de c", [3])])

    def test_autores_frequentes_junta_nome_abreviado(self):
        nos = [dict(autores=["C. Studer", "Ana Sá"]), dict(autores=["Christoph Studer"]), dict(autores=["Bo Li"])]
        self.assertEqual(autores_frequentes(nos), [dict(nome="Christoph Studer", artigos=2)])


class Cache(unittest.TestCase):
    def test_lista_de_artigos_diferente_nao_reaproveita_a_resposta_antiga(self):
        def responde(metodo, url, json=None, **_):
            obras = [{"title": i} for i in json["ids"]]
            return SimpleNamespace(ok=True, status_code=200, text=dumps(obras), json=lambda: obras, raise_for_status=lambda: None)

        with tempfile.TemporaryDirectory() as pasta, patch.object(bases, "BRUTO", Path(pasta)), \
                patch.object(bases.requests, "request", side_effect=responde) as rede:
            bases.obras_semantic(["b"])
            self.assertEqual(bases.obras_semantic(["a", "b"]), {"a": {"title": "DOI:a"}, "b": {"title": "DOI:b"}})
            bases.obras_semantic(["a", "b"])
        self.assertEqual(rede.call_count, 2)


class Copia(unittest.TestCase):
    def test_copia_confere_e_percebe_diferenca(self):
        with tempfile.TemporaryDirectory() as raiz:
            origem = Path(raiz) / "dados"
            origem.mkdir()
            (origem / "a.json").write_text("1")
            destino = copia_dados(origem, Path(raiz) / "copias")
            self.assertEqual(confere(destino, origem), 1)
            (origem / "a.json").write_text("2")
            with self.assertRaises(RuntimeError):
                confere(destino, origem)


class Latex(unittest.TestCase):
    def test_usa_a_chave_do_bib_e_cria_uma_unica_para_os_outros(self):
        chaves = chaves_dos_bibs(["@article{meu-li,\n title={A},\n doi = {10.1/A}\n}", "@ARTICLE{999,\n doi={10.1/a}}\n@misc{b,\n title={Sem DOI}\n}"])
        self.assertEqual(chaves, {"10.1/a": "meu-li"})
        nos = [dict(doi=d, titulo="On R&amp;D <i>costs</i> 50%", autores=["Ana Müller"], ano=2020, veiculo="Rev") for d in ("10.1/a", "10.1/b", "10.1/c")]
        obra = {"type": "journal-article", "author": [{"family": "Müller", "given": "Ana"}], "volume": "3", "page": "1-9"}
        poe_latex(nos, {"10.1/b": obra}, chaves)
        self.assertEqual([n["latex"]["chave"] for n in nos], ["meu-li", "muller2020costs", "muller2020costs-2"])
        self.assertEqual(nos[1]["latex"]["bibtex"], "@article{muller2020costs, author = {Müller, Ana}, title = {{On R\\&D costs 50\\%}}, "
                         "journal = {Rev}, year = {2020}, volume = {3}, pages = {1--9}, doi = {10.1/b}}")


class Classificacao(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        colunas = patch.object(classificacao, "ativas", return_value=INICIAIS)
        colunas.start()
        self.addCleanup(colunas.stop)
        for alvo, valor in (("CLASSIFICACOES", Path(pasta.name)), ("chama_skill", None)):
            p = patch.object(classificacao, alvo, valor) if valor else patch.object(classificacao, alvo, return_value=RESPOSTA)
            self.skill = p.start()
            self.addCleanup(p.stop)

    def test_reaproveita_o_que_ja_foi_classificado(self):
        for _ in range(2):
            classificar(LEITURA)
        self.assertEqual(self.skill.call_count, 1)

    def test_refazer_repete_so_o_que_veio_de_outra_skill(self):
        classificar(LEITURA)
        classificar(LEITURA, refazer=True)
        self.assertEqual(self.skill.call_count, 1)
        with patch.object(classificacao, "versao", return_value="outra"):
            classificar(LEITURA)
            self.assertEqual(self.skill.call_count, 1)
            classificar(LEITURA, refazer=True)
        self.assertEqual(self.skill.call_count, 2)

    def test_coluna_nova_pergunta_so_o_que_falta_e_guarda_o_resto(self):
        classificar(LEITURA)
        nova = dict(id="codigo", nome="Código", texto="ha codigo aberto?")
        item = dict(resposta="sim", trecho="ausente", justificativa="x")
        self.skill.return_value = dict(structured_output=dict(codigo=item), usage={}, duration_ms=1)
        r = classificar(LEITURA, perguntas=[*INICIAIS, nova])
        self.assertEqual(list(r["respostas"]), [*IDS, "codigo"])
        self.assertEqual(r["problemas"], ["codigo: trecho nao existe no texto"])
        self.assertIn("ha codigo aberto?", self.skill.call_args.args[1])
        self.assertNotIn(INICIAIS[0]["texto"], self.skill.call_args.args[1])
        self.assertEqual(self.skill.call_args.args[3]["required"], ["codigo"])

    def test_respostas_de_quando_as_perguntas_ficavam_na_skill_continuam_valendo(self):
        for skill, faltam in ((classificacao.SKILL_COM_PERGUNTAS, 0), ("outra", len(IDS))):
            arquivo("10.1/a", "resumo", "haiku").write_text(dumps(dict(skill=skill, respostas=RESPOSTA["structured_output"], problemas=[])))
            salvo = classificacao.le_salvo("10.1/a", "resumo", "haiku")
            self.assertEqual(len(classificacao.perguntas_que_faltam(salvo, INICIAIS, True)), faltam)

    def test_texto_completo_aceita_link_e_recusa_doi_fora_do_acervo(self):
        with patch.object(classificacao, "le_nos", return_value=[dict(doi="10.1/a", titulo="A")]):
            self.assertEqual(classifica_texto_completo("https://doi.org/10.1/A", "texto", "haiku")["chave"], "10.1/a")
            with self.assertRaises(SystemExit):
                classifica_texto_completo("10.1/errado", "texto", "haiku")
        self.assertEqual(self.skill.call_count, 1)

    def test_problemas(self):
        def erros(resposta, trecho, tipo="resumo"):
            return problemas({"p": dict(resposta=resposta, trecho=trecho)}, "We use an\nFP-\nGA design", tipo)
        self.assertEqual(erros("sim", "an FPGA design"), [])
        self.assertEqual(erros("nao", "", "completo"), [])
        self.assertTrue(erros("sim", "a quantum FPGA"))
        self.assertTrue(erros("sim", ""))
        self.assertTrue(erros("nao", ""))

    def test_artigos_sem_doi_nao_dividem_a_mesma_chave(self):
        self.assertNotEqual(chave_artigo(dict(doi=None, titulo="A")), chave_artigo(dict(doi=None, titulo="B")))


class Temas(unittest.TestCase):
    A, B = (dict(doi=d, titulo=d.upper(), resumo="", pdf="/pasta-antiga/x.pdf") for d in "ab")
    LISTA = [dict(nome="T1", descricao=""), dict(nome="T2", descricao="")]

    def agrupa(self, nos, divisao, *escolhas, **resto):
        resposta = dict(artigos=[dict(numero=n, tema=t) for n, t in escolhas], **resto)
        with patch.object(temas, "chama_skill", return_value=dict(structured_output=resposta)) as self.skill:
            return temas.agrupa(nos, divisao)

    def test_cria_a_divisao_sem_enviar_a_pasta(self):
        d = self.agrupa([self.A, self.B], dict(temas=[], artigos={}), (2, "T1"), (1, "T2"), temas=self.LISTA)
        self.assertEqual(d, dict(temas=self.LISTA, artigos={"a": 1, "b": 0}))
        self.assertNotIn("pasta-antiga", self.skill.call_args.args[1])

    def test_so_o_artigo_novo_e_enviado_e_os_antigos_nao_mudam(self):
        antiga = dict(temas=self.LISTA, artigos={"a": 1})
        self.assertEqual(self.agrupa([self.A, self.B], antiga, (1, "nenhum"))["artigos"], {"a": 1, "b": None})
        self.assertNotIn("] A", self.skill.call_args.args[1])
        self.agrupa([self.A], antiga)
        self.skill.assert_not_called()

    def test_recusa_resposta_incompleta_ou_com_tema_inventado(self):
        for escolhas in ([(1, "T1")], [(1, "T1"), (1, "T2")], [(1, "T1"), (2, "T9")]):
            with self.assertRaises(RuntimeError):
                self.agrupa([self.A, self.B], dict(temas=self.LISTA, artigos={}), *escolhas)


class Perguntas(unittest.TestCase):
    def test_gabarito_usa_as_perguntas_iniciais(self):
        for esperado in GABARITO.values():
            self.assertEqual(list(esperado), IDS)


@unittest.skipUnless(config.GRAFO.exists(), "sem dados locais")
class DadosReais(unittest.TestCase):
    def test_nome_do_arquivo_corresponde_ao_conteudo(self):
        for arq in config.CLASSIFICACOES.glob("*.json"):
            r = json.loads(arq.read_text())
            self.assertEqual(arq, arquivo(r["chave"], r["tipo"], r["modelo"]))


if __name__ == "__main__":
    unittest.main()
