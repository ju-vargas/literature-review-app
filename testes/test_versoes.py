import json, unittest
from unittest.mock import patch
from mapa import bases, busca, classificacao, etiquetas, grafo, marcas, prisma, servidor, versoes
from testes.test_servidor import NOS, ComPasta, ComServidor, achado

TITULO = "Decentralized Baseband Processing for Massive MIMO"
ARXIV, REVISTA = "10.48550/arxiv.1", "10.1109/x.1"


def obra(doi, titulo=TITULO, ano=2020, autores=("Ana Li",), **mais):
    return achado(doi, titulo) | dict(ano=ano, autores=list(autores)) | mais


class Compara(unittest.TestCase):
    def test_so_une_preprint_com_publicado_de_mesmos_autores_e_epoca(self):
        preprint = obra(ARXIV)
        self.assertEqual(versoes.compara(preprint, obra(REVISTA, TITULO.upper(), 2021, ["A. Li", "B. Sá"])), "mesma")
        self.assertEqual(versoes.compara(obra(REVISTA, TITULO + " Systems on GPUs", 2021), preprint), "duvida")
        self.assertEqual(versoes.compara(preprint, obra(REVISTA, autores=[])), "duvida")
        for outro in (obra("10.48550/arxiv.2"), obra(REVISTA, "Another subject entirely"), obra(REVISTA, autores=["Rui Sá"]), obra(REVISTA, ano=2030), obra(None)):
            self.assertIsNone(versoes.compara(preprint, outro), outro)
        self.assertIsNone(versoes.compara(obra("10.1109/conferencia"), obra("10.1109/periodico", ano=2021)))


class Une(ComPasta):
    def test_a_decisao_da_pessoa_vale_mais_que_o_titulo(self):
        artigos = [obra(ARXIV, pdf="/x.pdf"), obra(REVISTA, pdf=None)]
        unidos, trocas = versoes.une(artigos)
        self.assertEqual((trocas, [(a["doi"], a["outros_dois"], a["pdf"]) for a in unidos]), ({ARXIV: REVISTA}, [(REVISTA, [ARXIV], "/x.pdf")]))
        versoes.decide(ARXIV, REVISTA, versoes.DIFERENTES)
        self.assertEqual(versoes.une(artigos), (artigos, {}))
        self.assertEqual(versoes.solta_diferentes([obra(REVISTA, outros_dois=[ARXIV])])[0]["outros_dois"], [])
        outro = [obra(ARXIV), obra(REVISTA, "Totally different words here")]
        versoes.decide(ARXIV, REVISTA, versoes.MESMA)
        self.assertEqual(versoes.une(outro)[1], {ARXIV: REVISTA})
        with self.assertRaises(ValueError):
            versoes.decide(REVISTA, ARXIV, versoes.MESMA)

    def test_o_grafo_soma_as_referencias_e_as_citacoes_das_duas_versoes(self):
        cr = {ARXIV: {"reference": [{"DOI": "10.1/r1"}]}, REVISTA: {"reference": [{"DOI": "10.1/r2"}]}, "10.1/c": {"reference": [{"DOI": ARXIV}]}}
        artigos = [dict(doi=REVISTA, titulo=TITULO, pdf=None, outros_dois=[ARXIV]), dict(doi="10.1/c", titulo="Quem cita o preprint", pdf=None)]
        g = grafo.monta_grafo(artigos, dict(openalex={}, semantic={}, crossref=cr, refs_openalex={}))
        self.assertEqual((g["nos"][0]["nrefs"], g["nos"][0]["outros_dois"], g["citacoes"]), (2, [ARXIV], [dict(de=1, para=0)]))
        self.assertNotIn("outros_dois", g["nos"][1])

    def test_marcas_assunto_e_matriz_passam_para_a_publicacao_e_os_originais_ficam(self):
        marcas.marca(ARXIV, marcas.LIDO, True)
        etiquetas.cria("Core", "azul", ARXIV)
        versoes.TEMAS.write_text(json.dumps(dict(temas=[], artigos={ARXIV: 2})))
        versoes.CLASSIFICACOES.mkdir()
        self.troca(classificacao, CLASSIFICACOES=versoes.CLASSIFICACOES)
        classificacao.arquivo(ARXIV, "resumo", "haiku").write_text(json.dumps(dict(chave=ARXIV, tipo="resumo", modelo="haiku", versoes={}, respostas={"a": 1})))
        versoes.leva_o_que_ja_foi_feito({ARXIV: REVISTA})
        self.assertEqual(marcas.le_marcas()["lido"], [ARXIV, REVISTA])
        self.assertEqual(marcas.le_marcas()["etiquetas"][0]["artigos"], [ARXIV, REVISTA])
        self.assertEqual(json.loads(versoes.TEMAS.read_text())["artigos"], {ARXIV: 2, REVISTA: 2})
        self.assertEqual([classificacao.le_salvo(d, "resumo", "haiku")["respostas"] for d in (ARXIV, REVISTA)], [{"a": 1}] * 2)

    def test_pdf_do_preprint_nao_esconde_a_publicacao_aceita(self):
        com_pdf = [dict(pdf="/x.pdf", titulo=TITULO, doi=ARXIV)]
        self.assertEqual([a["doi"] for a in grafo.junta_incluidos(com_pdf, [obra(REVISTA)])], [ARXIV, REVISTA])


class NaBusca(ComPasta):
    def test_a_publicacao_vira_o_doi_principal_dentro_e_entre_buscas(self):
        juntos = bases.junta({"arXiv": [obra(ARXIV)], "OpenAlex": [obra(REVISTA), obra(REVISTA)]})
        self.assertEqual([(a["doi"], a["outros_dois"], a["registros"]) for a in juntos], [(REVISTA, [ARXIV], {"arXiv": 1, "OpenAlex": 2})])
        busca.registra("um", [obra(ARXIV)])
        busca.grava(busca.GRUPOS, json.dumps(dict(temas=[], artigos={ARXIV: 0})))
        busca.registra("dois", [obra(REVISTA)])
        self.assertEqual([(a["doi"], a["outros_dois"]) for a in busca.pendentes()], [(REVISTA, [ARXIV])])
        self.assertEqual(busca.le_grupos()["artigos"], {REVISTA: 0})

    def test_decisao_ja_tomada_nao_se_perde_quando_a_publicacao_aparece(self):
        busca.registra("um", [obra(ARXIV)])
        busca.decide([ARXIV], busca.RECUSAR, "Fora do tema")
        busca.registra("dois", [obra(REVISTA)])
        self.assertEqual(busca.pendentes(), [])

    def test_titulo_mudado_vira_duvida_e_a_resposta_tira_o_preprint_da_fila(self):
        busca.registra("um", [obra(ARXIV), obra(REVISTA, TITULO + " Systems on GPUs")])
        self.assertEqual(len(busca.confere_versoes()), 1)
        versoes.decide(ARXIV, REVISTA, versoes.MESMA)
        self.assertEqual(([a["doi"] for a in busca.pendentes()], versoes.le_versoes()["duvidas"]), ([REVISTA], []))


class Prisma(ComPasta):
    def test_todo_registro_achado_tem_um_destino(self):
        busca.registra("um", [obra("10.1/n", "Primeiro trabalho achado na busca") | dict(registros={"OpenAlex": 2, "Crossref": 1}), obra(None, "Sem DOI"), achado("10.1/a")])
        busca.registra("dois", [obra("10.1/n", "Primeiro trabalho achado na busca"), obra("10.1/m", "Segundo trabalho achado na busca"), obra("10.1/k", "Terceiro trabalho achado na busca")])
        busca.decide(["10.1/m"], busca.RECUSAR, "Fora do tema")
        busca.decide(["10.1/n"], busca.ACEITAR)
        nos = [dict(n, id=i) for i, n in enumerate([*NOS, dict(doi="10.1/n", titulo="Primeiro trabalho achado na busca", resumo="", pdf="file:///n.pdf")])]
        nos[0]["pdf"] = "file:///a.pdf"
        marcas.marca("10.1/a", marcas.FORA, True)
        marcas.anota_motivo("10.1/a", "Sem resultados")
        p = prisma.conta(nos)
        self.assertEqual((p["registros"], p["duplicados"], p["sem_doi"], p["ja_na_base"], p["triados"]), (8, 3, 1, 1, 3))
        self.assertEqual(p["registros"], p["duplicados"] + p["sem_doi"] + p["ja_na_base"] + p["triados"])
        self.assertEqual((p["pendentes"], p["recusados"]), (1, [dict(motivo="Fora do tema", quantos=1)]))
        self.assertEqual(p["da_busca"], dict(procurados=1, sem_texto=0, avaliados=1, excluidos=[], incluidos=1, por_ler=1))
        self.assertEqual(p["outras"], dict(procurados=2, sem_texto=1, avaliados=1, excluidos=[dict(motivo="Sem resultados", quantos=1)], incluidos=0, por_ler=0))

    def test_aceito_que_ainda_nao_entrou_no_mapa_conta_como_sem_texto(self):
        busca.registra("um", [achado("10.1/n")])
        busca.decide(["10.1/n"], busca.ACEITAR)
        p = prisma.conta([])
        self.assertEqual((p["da_busca"]["procurados"], p["da_busca"]["sem_texto"], p["incluidos"]), (1, 1, 0))

    def test_quem_voltou_para_a_triagem_e_ainda_esta_no_mapa_so_conta_como_pendente(self):
        no = dict(id=0, doi="10.1/n", titulo="N", resumo="", pdf=None)
        busca.registra("um", [achado("10.1/n")])
        self.troca(busca, le_nos=lambda: [no])
        for decisao, pendentes, recusados in ((busca.REABRIR, 1, []), (busca.RECUSAR, 0, [dict(motivo=prisma.SEM_MOTIVO, quantos=1)])):
            busca.decide(["10.1/n"], busca.ACEITAR)
            self.assertEqual(prisma.conta([no])["da_busca"]["procurados"], 1)
            busca.decide(["10.1/n"], decisao)
            p = prisma.conta([no])
            self.assertEqual((p["pendentes"], p["recusados"], p["da_busca"]["procurados"], p["outras"]["procurados"]), (pendentes, recusados, 0, 0))

    def test_le_recusas_antigas_sem_motivo(self):
        busca.RECUSADOS.write_text('["10.1/n"]')
        self.assertEqual(busca.le_recusados(), [dict(doi="10.1/n", motivo="", quando=None)])


class PelaPagina(ComServidor):
    def test_decide_versoes_motivos_e_prisma(self):
        busca.registra("um", [obra(ARXIV), obra(REVISTA, TITULO + " Systems on GPUs"), achado("10.1/m")])
        busca.confere_versoes()
        with patch.object(classificacao, "CLASSIFICACOES", self.pasta):
            pede = lambda rota, **corpo: self.pede(rota, corpo)
            self.assertEqual(len(json.loads(self.pede("/api/estado")[1])["versoes"]["duvidas"]), 1)
            estado = json.loads(pede("/api/versao", preprint=ARXIV, publicado=REVISTA, decisao="mesma")[1])
            self.assertEqual((estado["versoes"]["duvidas"], len(estado["versoes"]["unidas"]), estado["pendentes"]), ([], 1, [REVISTA, "10.1/m"]))
            self.assertEqual(pede("/api/versao", preprint=ARXIV, publicado=REVISTA, decisao="x")[0], 400)
            self.assertEqual(json.loads(pede("/api/decidir", dois="10.1/m", decisao="recusar", motivo=" Fora  do tema ")[1])["motivos"], {"10.1/m": "Fora do tema"})
            self.assertEqual(pede("/api/decidir", dois="10.1/m", decisao="recusar", motivo="x" * 121)[0], 400)
            self.assertEqual(json.loads(pede("/api/marcar", chave="10.1/a", marca="motivo", motivo="Repetido")[1])["marcas"]["motivos"], {"10.1/a": "Repetido"})
        with patch.object(servidor, "le_nos", lambda: [dict(n, id=i) for i, n in enumerate(NOS)]):
            self.assertEqual(json.loads(self.pede("/api/prisma")[1])["triados"], 2)
