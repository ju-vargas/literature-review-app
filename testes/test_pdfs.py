import json
from pathlib import Path
from unittest.mock import patch
from mapa import acervo, bases, busca, grafo
from testes.test_servidor import ComServidor

TITULO = "Decentralized Detection for Massive MIMO"
ABERTO = "https://arxiv.org/pdf/2401.00001"


class Pdfs(ComServidor):
    def setUp(self):
        super().setUp()
        self.pdfs = self.pasta / "referencias"
        (self.pdfs / "_duplicatas").mkdir(parents=True)
        self.troca(acervo, ACERVO=self.pdfs, ARTIGOS=self.pasta / "artigos.json", BIB="", TITULOS={})

    def aceita(self):
        obra = dict(doi="https://doi.org/10.1/n", title=TITULO, publication_year=2024)
        self.troca(bases, BASES={"Crossref": lambda *_: [bases.de_openalex(obra)], "OpenAlex": lambda *_: [bases.de_openalex(obra | dict(best_oa_location=dict(pdf_url=ABERTO)))]})
        busca.registra("x", bases.busca_artigos("x")[0])
        busca.decide(["10.1/n"], busca.ACEITAR)

    def test_o_link_do_pdf_vai_da_busca_ate_a_pagina(self):
        self.aceita()
        incluido, = json.loads(self.pede("/api/estado")[1])["incluidos"]
        self.assertEqual((incluido["pdf_aberto"], incluido["tem_pdf"]), (ABERTO, False))

    def test_so_aceita_link_da_web(self):
        self.assertIsNone(bases.link_seguro("javascript:alert(1)"))

    def test_pdf_com_nome_qualquer_vira_o_artigo_aceito(self):
        self.aceita()
        for nome in ("2401.00001v2.pdf", "download.pdf", "_duplicatas/x.pdf"):
            (self.pdfs / nome).write_text("")
        self.assertEqual(json.loads(self.pede("/api/estado")[1])["pdfs_novos"], 2)
        with patch.object(acervo, "comeco_do_pdf", lambda _: acervo.norm("IEEE 2024\n" + TITULO + "\nAna Li")), patch.object(acervo, "consulta_crossref") as crossref:
            acervo.identifica_acervo()
        crossref.assert_not_called()
        self.assertEqual({(Path(a["pdf"]).name, a["doi"]) for a in json.loads(acervo.ARTIGOS.read_text())}, {("2401.00001v2.pdf", "10.1/n"), ("download.pdf", "10.1/n")})
        self.assertEqual(acervo.pdfs_novos(), [])

    def test_o_pdf_nao_perde_o_que_a_busca_trouxe(self):
        aceito = dict(doi="10.1/n", titulo=TITULO, ano=2024, autores=["Ana Li"], resumo="r", veiculo="V", outros_dois=["10.48550/arxiv.1"])
        (self.pdfs / "x.pdf").write_text("")
        with patch.object(acervo, "comeco_do_pdf", lambda _: acervo.norm(TITULO)), patch.object(acervo, "le_incluidos", lambda: [aceito]):
            acervo.identifica_acervo()
        artigos = grafo.junta_incluidos(json.loads(acervo.ARTIGOS.read_text()), [aceito])
        no, = grafo.monta_grafo(artigos, dict(openalex={}, semantic={}, crossref={}, refs_openalex={}))["nos"]
        self.assertEqual([no[c] for c in ("autores", "ano", "resumo", "outros_dois")], [["Ana Li"], 2024, "r", ["10.48550/arxiv.1"]])
        self.assertTrue(no["pdf"].endswith("x.pdf"))

    def test_artigo_ja_na_base_nao_e_trocado_por_um_aceito(self):
        pdf = self.pdfs / "x.pdf"
        pdf.write_text("")
        acervo.ARTIGOS.write_text(json.dumps([dict(pdf=str(pdf), titulo="Outro", doi="10.1/velho", origem="crossref")]))
        with patch.object(acervo, "comeco_do_pdf", lambda _: acervo.norm(TITULO)), patch.object(acervo, "le_incluidos", lambda: [dict(doi="10.1/n", titulo=TITULO)]), \
                patch.object(acervo, "identifica", lambda *_: (1, "10.1/velho", "Outro", "crossref")):
            acervo.identifica_acervo()
        self.assertEqual(json.loads(acervo.ARTIGOS.read_text())[0]["doi"], "10.1/velho")

    def test_entre_dois_titulos_vale_o_mais_longo(self):
        curto, longo = dict(doi="10.1/c", titulo="Massive MIMO Detection"), dict(doi="10.1/l", titulo="Fully Decentralized Massive MIMO Detection Based on Recursive Methods")
        with patch.object(acervo, "comeco_do_pdf", lambda _: acervo.norm(longo["titulo"])):
            self.assertEqual(acervo.aceito_do_pdf(Path("a.pdf"), [curto, longo]), longo)

    def test_outro_pdf_nao_vira_o_aceito(self):
        with patch.object(acervo, "comeco_do_pdf", lambda _: "outrotexto"):
            self.assertIsNone(acervo.aceito_do_pdf(Path("a.pdf"), [dict(doi="10.1/n", titulo=TITULO)]))
