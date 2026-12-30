import json
from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import patch
from mapa import metricas
from mapa.bases import Limite
from mapa.fontes import FONTES_OPENALEX
from testes.test_servidor import ComPasta

W, S = "https://openalex.org/W", "https://openalex.org/S"


def obra(n, doi, refs=(), citado=0, anos=(), fonte=None):
    return dict(id=f"{W}{n}", doi="https://doi.org/" + doi, cited_by_count=citado, counts_by_year=[dict(year=a, cited_by_count=c) for a, c in anos], fwci=None, publication_date="2026-03-15",
                primary_location=dict(source=dict(id=f"{S}{fonte}")) if fonte else None, referenced_works=[f"{W}{r}" for r in refs])


class Metricas(ComPasta):
    NO_PROJETO = [dict(doi="10.1/a", titulo="A", outros_dois=["10.48550/arxiv.1"]), dict(doi="10.1/b", titulo="B")]

    def setUp(self):
        super().setUp()
        self.candidatos = [dict(doi="10.1/c", titulo="C"), dict(doi="10.1/sumiu", titulo="D")]
        self.troca(metricas, METRICAS=self.pasta / "metricas.json", GERADOS=self.pasta, GRAFO=self.pasta, le_nos=lambda: self.NO_PROJETO, le_incluidos=lambda: [], le_candidatos=lambda: self.candidatos)
        self.obras = [obra(1, "10.1/a", [9], fonte=1), obra(2, "10.1/b", [3], fonte=2), obra(3, "10.1/c", [4, 2, 77], 5, [(2024, 3), (2022, 2)], 1), obra(4, "10.48550/arxiv.1", [3])]
        self.citadas = [120] * 100 + [110] * 5 + [50] * 200  # h = 105, na segunda pagina
        self.pedidos = []

    def responde(self, url, params):
        self.pedidos.append((url, params))
        if url == FONTES_OPENALEX:
            ids = params["filter"].removeprefix("ids.openalex:").split("|")
            corpo = dict(results=[dict(id="https://openalex.org/" + i, display_name=i, type="journal" if i == "S1" else "repository", summary_stats={"2yr_mean_citedness": 7.9}) for i in ids])
        elif "sort" in params:
            inicio = (params["page"] - 1) * 100
            corpo = dict(meta=dict(count=len(self.citadas)), results=[dict(cited_by_count=c) for c in self.citadas[inicio:inicio + 100]])
        else:
            pedidos = params["filter"].removeprefix("doi:").split("|")
            corpo = dict(results=[o for o in self.obras if o["doi"].removeprefix("https://doi.org/") in pedidos])
        return SimpleNamespace(json=lambda: corpo)

    def atualiza(self, responde=None):
        with patch.object(metricas, "consulta", side_effect=responde or self.responde):
            metricas.atualiza()

    def na_pagina(self):
        return json.loads((self.pasta / "metricas.js").read_text().removeprefix("const METRICAS = ").removesuffix(";\n"))

    def test_guarda_as_citacoes_de_cada_ano_e_distingue_quem_a_openalex_nao_tem(self):
        self.atualiza()
        artigos = self.na_pagina()["artigos"]
        self.assertEqual((artigos["10.1/c"]["total"], artigos["10.1/c"]["anos"]), (5, {"2024": 3, "2022": 2}))
        self.assertIsNone(artigos["10.1/sumiu"])
        self.assertNotIn("referencias", artigos["10.1/c"])
        self.assertEqual(artigos["10.1/c"]["publicado"], "2026-03-15")

    def test_liga_ao_projeto_nos_dois_sentidos_e_o_preprint_conta_como_o_artigo(self):
        self.atualiza()
        c = self.na_pagina()["artigos"]["10.1/c"]
        self.assertEqual((c["cita"], c["citado_por"]), (["10.1/a", "10.1/b"], ["10.1/a", "10.1/b"]))

    def test_h5_passa_da_primeira_pagina_e_so_vale_para_quem_publica(self):
        self.atualiza()
        v = self.na_pagina()["veiculos"]
        self.assertEqual((v["S1"]["h5"], v["S1"]["media"], v["S1"]["artigos_no_periodo"]), (105, 7.9, 305))
        self.assertEqual((v["S2"]["h5"], v["S2"]["media"]), (None, None))
        ultimo = date.today().year - 1
        self.assertIn(f"publication_year:{ultimo - 4}-{ultimo}", next(p["filter"] for _, p in self.pedidos if "sort" in p))

    def test_h5_nos_limites(self):
        for citadas, esperado in (([], None), ([0, 0], 0), ([5, 5], 2), ([9, 4, 3, 3], 3), ([200] * 100, 100)):
            self.citadas = citadas
            with patch.object(metricas, "consulta", side_effect=self.responde):
                self.assertEqual(metricas.baixa_h5("S1"), (esperado, len(citadas)), citadas[:4])

    def test_nota_recente_do_veiculo_nao_e_baixada_de_novo(self):
        self.atualiza()
        self.pedidos.clear()
        self.atualiza()
        self.assertEqual(len(self.pedidos), 1)  # so os artigos
        salvas = metricas.le_metricas()
        salvas["veiculos"]["S1"]["quando"] = str(date.today() - timedelta(days=31))
        metricas.METRICAS.write_text(json.dumps(salvas))
        self.atualiza()
        self.assertTrue(any("sort" in p for _, p in self.pedidos))

    def test_limite_no_meio_guarda_e_publica_o_que_ja_veio(self):
        def para_nos_veiculos(url, params):
            if url == FONTES_OPENALEX:
                raise Limite("search limit reached")
            return self.responde(url, params)
        with self.assertRaisesRegex(SystemExit, "limit reached"):
            self.atualiza(para_nos_veiculos)
        self.assertEqual(self.na_pagina()["artigos"]["10.1/c"]["total"], 5)
        self.atualiza()
        self.assertEqual(self.na_pagina()["veiculos"]["S1"]["h5"], 105)

    def test_sem_artigos_nao_pergunta_nada(self):
        self.candidatos = []
        self.troca(metricas, le_nos=lambda: [])
        with self.assertRaisesRegex(SystemExit, "No articles yet"):
            self.atualiza()
        self.assertEqual(self.pedidos, [])
