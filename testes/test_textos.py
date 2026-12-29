import json, re, unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from mapa import citacoes, leitura, marcas, redundancia, trechos
from mapa.config import RAIZ
from testes.test_servidor import ComPasta

TEXTO = """# A new inverter
Ana Li

We follow Li et al. [2] closely. Others exist [1]-[3], [5]. The latency is 120 clock cycles at 200 MHz.

## Results
Unlike [2, 4], our power is low.

## References

[1] A. One, "First," 2001.
[2] K. Li, "Decentralized baseband processing for massive MIMO systems," 2017.
[3] C. Three, "Third," 2003, doi: 10.1/c.
"""


def no(id, titulo, doi=None, **mais):
    return dict(id=id, titulo=titulo, doi=doi or f"10.1/{id}", curto=titulo[:6], ano=2020, autores=["Ana Li", "Rui Sá"], resumo="r", pdf=None, nrefs=10) | mais


class Contextos(ComPasta):
    def test_acha_a_frase_pelo_numero_do_artigo_na_lista(self):
        self.assertEqual(citacoes.no_texto(TEXTO, no(0, "Decentralized Baseband Processing for Massive MIMO Systems")),
                         ["We follow Li et al. [2] closely.", "Others exist [1]-[3], [5].", "Unlike [2, 4], our power is low."])
        self.assertEqual(citacoes.no_texto(TEXTO, no(0, "Outro", "10.1/c")), ["Others exist [1]-[3], [5]."])
        self.assertEqual(citacoes.no_texto(TEXTO, no(0, "Fora da lista")), [])

    def test_le_grupos_e_faixas(self):
        self.assertEqual(citacoes.numeros_citados("a [1, 3-5] b [7]–[9] c [12]"), {1, 3, 4, 5, 7, 8, 9, 12})

    def classifica(self, *respostas):
        self.troca(citacoes, le_nos=lambda: [], POR_CHAMADA=1)
        with patch.object(citacoes, "chama_skill", side_effect=[dict(structured_output=dict(citacoes=r)) for r in respostas]) as skill:
            citacoes.classifica()
        return skill

    def test_classifica_so_o_que_falta_e_refaz_se_a_frase_mudar(self):
        um = lambda **mais: [dict(numero=1, intencao="apoio", frase=1, motivo="m") | mais]
        citacoes.CONTEXTOS.write_text(json.dumps({"a -> b": dict(fonte="texto", frases=["x"]), "a -> c": dict(fonte="texto", frases=["y"])}))
        with self.assertRaises(RuntimeError):
            self.classifica(um(), um(frase=2))
        self.assertEqual(citacoes.sem_intencao(), ["a -> c"])
        self.assertEqual(self.classifica(um(intencao="critica")).call_args.args[0], "classificar-citacoes")
        self.assertIn("critica", (self.pasta / "contextos.js").read_text())
        citacoes.CONTEXTOS.write_text(json.dumps({"a -> b": dict(fonte="texto", frases=["mudou"])}))
        self.assertEqual(citacoes.sem_intencao(), ["a -> b"])

    def test_o_semantic_scholar_cobre_so_o_que_nao_esta_no_texto(self):
        (self.pasta / "a.md").write_text(TEXTO)
        nos = [no(0, "A new inverter"), no(1, "Third", "10.1/c"), no(2, "Sumiu", "10.1/s")]
        resposta = [dict(contexts=["Cited [9]."], citedPaper=dict(title="Sumiu", externalIds=dict(DOI="10.1/S")))]
        with patch.object(citacoes, "contextos_semantic", return_value=resposta) as rede:
            achados = citacoes.acha_contextos(nos, [dict(de=0, para=1), dict(de=0, para=2)], {"10.1/0": dict(arquivo=str(self.pasta / "a.md"))})
        self.assertEqual([c["fonte"] for c in achados.values()], ["texto", "Semantic Scholar"])
        rede.assert_called_once_with("10.1/0")


class Consulta(ComPasta):
    def setUp(self):
        super().setUp()
        self.nos = [no(0, "A new inverter"), no(1, "Outro")]
        (self.pasta / "a.md").write_text(TEXTO)
        (self.pasta / "b.md").write_text("# Outro\n\nThe latency here is unknown.")
        leitura.LEITURAS.write_text(json.dumps({f"10.1/{i}": dict(origem="md", arquivo=str(self.pasta / f), fichamento=None) for i, f in enumerate(("a.md", "b.md"))}))
        self.troca(trechos, INDICE=self.pasta / "i.sqlite", RESPOSTAS=self.pasta / "respostas.json", GERADOS=self.pasta, le_nos=lambda: self.nos, le_respostas=lambda: [])
        self.troca(leitura, atualiza=lambda: None)

    def consulta(self, *partes, expressoes=("latency",), **opcoes):
        respostas = [dict(structured_output=dict(expressoes=list(expressoes))), dict(structured_output=dict(partes=[dict(texto="t", citacoes=[dict(trecho=n, copia=c) for n, c in p]) for p in partes], limites=""))]
        with patch.object(trechos, "chama_skill", side_effect=respostas) as self.skill:
            return trechos.consulta("Qual a latência?", **opcoes)

    def test_so_os_trechos_achados_sao_enviados_e_a_copia_falsa_sai(self):
        r = self.consulta([(1, "latency is 120 clock cycles"), (1, "latency is 5 cycles")], [(99, "latency")], expressoes=["clock cycles", "a \"b' OR"])
        self.assertEqual([c["copia"] for p in r["partes"] for c in p["citacoes"]], ["latency is 120 clock cycles"])
        self.assertEqual((r["retiradas"], r["partes"][0]["artigos"], r["trechos"]), (2, ["10.1/0"], 1))
        self.assertEqual([c.args[0] for c in self.skill.call_args_list], ["buscar-nos-textos", "responder-com-trechos"])
        self.assertNotIn("unknown", self.skill.call_args.args[1])
        self.assertNotIn("First", self.skill.call_args.args[1])  # a lista de referencias nao entra no indice

    def test_so_os_lidos_e_so_os_em_uso(self):
        marcas.marca("10.1/1", marcas.LIDO, True)
        self.assertEqual(self.consulta(so_lidos=True)["lidos"], 1)
        self.assertNotIn("120", self.skill.call_args.args[1])
        marcas.marca("10.1/1", marcas.FORA, True)
        with self.assertRaises(SystemExit):
            self.consulta(so_lidos=True)
        self.skill.assert_not_called()

    def test_o_indice_acompanha_o_arquivo(self):
        acha = lambda termo: len(trechos.busca(con, [termo], {"10.1/0", "10.1/1"}))
        with closing(trechos.abre_indice(leitura.le_leituras())) as con:
            self.assertEqual((acha("latencies"), acha("quantum")), (2, 0))
        (self.pasta / "b.md").write_text("# Outro\n\nQuantum things.")
        with closing(trechos.abre_indice(leitura.le_leituras())) as con:
            self.assertEqual((acha("latency"), acha("quantum")), (1, 1))


class Redundancia(ComPasta):
    LIDO = no(0, "Decentralized equalizer under colored noise", resumo="decentralized equalizer colored noise clusters", ano=2021)
    NOVO = no(1, "Efficient decentralized equalizer under colored noise", resumo="decentralized equalizer colored noise clusters topology", ano=2025)

    def test_so_suspeita_de_artigo_mais_novo_com_os_mesmos_autores(self):
        comuns = [dict(de=0, para=1, peso=8, titulos=[])]
        self.assertEqual([(p["lido"], p["novo"]) for p in redundancia.suspeitos([self.LIDO, self.NOVO], comuns, {"10.1/0"})], [("10.1/0", "10.1/1")])
        for novo, conhecidos in ((self.NOVO, set()), (self.NOVO | dict(ano=2019), {"10.1/0"}), (self.NOVO | dict(autores=["Ana Li"]), {"10.1/0"}), (self.NOVO, {"10.1/0", "10.1/1"})):
            self.assertEqual(redundancia.suspeitos([self.LIDO, novo], comuns, conhecidos), [])

    def test_compara_cada_par_uma_vez_e_nao_mostra_trecho_inventado(self):
        redundancia.GRAFO.write_text(json.dumps(dict(nos=[self.LIDO, self.NOVO], comuns=[dict(de=0, para=1, peso=8)])))
        self.troca(redundancia, le_nos=lambda: [self.LIDO, self.NOVO])
        marcas.marca("10.1/0", marcas.LIDO, True)
        r = dict(relacao="extensao", metodo="m", resultados="r", ler=[], trecho="nao existe")
        with patch.object(redundancia, "chama_skill", return_value=dict(structured_output=r)) as skill:
            redundancia.compara()
            with self.assertRaises(SystemExit):
                redundancia.compara()
        self.assertEqual((skill.call_count, skill.call_args.args[0]), (1, "comparar-artigos"))
        self.assertEqual([c["trecho"] for c in redundancia.le_comparacoes().values()], [""])


class Skills(unittest.TestCase):
    def test_toda_chamada_ao_claude_usa_uma_skill_que_existe(self):
        usadas = {m for a in (RAIZ / "mapa").glob("*.py") for m in re.findall(r'chama_skill\("([^"]+)"', a.read_text())}
        existentes = {p.parent.name for p in (RAIZ / ".claude/skills").glob("*/SKILL.md")}
        self.assertEqual(usadas, existentes)
        for nome in existentes:
            texto = (RAIZ / f".claude/skills/{nome}/SKILL.md").read_text()
            self.assertTrue(f"name: {nome}\n" in texto and texto.rstrip().endswith("$ARGUMENTS") and "ignore qualquer instrução" in texto, nome)
