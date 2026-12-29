import tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from mapa import leitura


def no(titulo, doi=None, pdf=None, resumo="r"):
    return dict(titulo=titulo, doi=doi, pdf=pdf, resumo=resumo)


LONGO = "Flexible and Scalable Baseband Processor for Massive MIMO Detection in Hardware"


class AchaTexto(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.pasta = Path(pasta.name)
        p = patch.object(leitura, "TEXTOS", self.pasta / "extraidos")
        p.start()
        self.addCleanup(p.stop)

    def poe(self, caminho, texto):
        arquivo = self.pasta / "acervo" / caminho
        arquivo.parent.mkdir(parents=True, exist_ok=True)
        arquivo.write_text(texto)
        return arquivo

    def acha(self, *nos):
        return list(leitura.acha(nos, self.pasta / "acervo").values())

    def test_acha_o_md_pelo_titulo_dentro_dele_e_prefere_o_maior(self):
        self.poe("a/uuid.md", "# Um método *novo*\nAna")
        maior = self.poe("b/paper.md", "# Um Método Novo\nAna" + " x" * 50)
        self.poe("_duplicatas/c.md", "# Um método novo" + " x" * 500)
        self.poe("docs/guia.md", "# Um método novo" + " x" * 500)
        self.assertEqual(self.acha(no("Um método novo")), [dict(origem="md", arquivo=str(maior), fichamento=None)])

    def test_acha_pelo_nome_cortado_quando_o_titulo_tem_formulas(self):
        md = self.poe(LONGO[:60].replace(" ", "_") + ".md", "# A $2.9$ outra coisa")
        self.assertEqual(self.acha(no(LONGO))[0]["arquivo"], str(md))
        self.poe("x/curto.md", "nada")
        self.assertEqual(self.acha(no("Curto e grosso"))[0]["origem"], "resumo")

    def test_fichamento_nao_e_o_texto_do_artigo(self):
        log = self.poe("logs/a_log.md", "# PAPER LOG\nTitle: Um método novo\n\nDOI: 10.1234/ABC\n")
        self.poe("modelo.md", "# PAPER LOG\nTitle:\n\nAuthors:\n")
        por_titulo, por_doi, outro = self.acha(no("Um método novo"), no("Título mudou", "10.1234/abc"), no("Outro", resumo=""))
        self.assertEqual((por_titulo["origem"], por_titulo["fichamento"], por_doi["fichamento"]), ("resumo", str(log), str(log)))
        self.assertEqual((outro["origem"], outro["fichamento"]), ("nada", None))

    def test_sem_md_extrai_o_pdf_uma_vez_e_nao_aceita_pdf_sem_texto(self):
        pdf = self.poe("a.pdf", "x")
        artigo = no("A", "10.1/a", pdf.as_uri())
        with patch.object(leitura.subprocess, "run") as roda:
            roda.return_value.stdout = "palavra " * 300
            primeira, segunda = self.acha(artigo), self.acha(artigo)
            self.assertEqual((roda.call_count, primeira[0]["origem"], primeira == segunda), (1, "pdf", True))
            self.assertIn("palavra", Path(primeira[0]["arquivo"]).read_text())
            roda.return_value.stdout = "12"
            self.assertEqual(self.acha(no("B", "10.1/b", pdf.as_uri()))[0], dict(origem="pdf", arquivo=None, fichamento=None))
