import json
from unittest.mock import patch
from mapa import anotacoes, explicacao, leitura
from mapa.tarefas import RESULTADO, Tarefas
from testes.test_servidor import NOS, ComPasta, ComServidor, programa


def trecho(texto="um trecho", pagina=1, **campos):
    return dict(texto=texto, pagina=pagina, retangulos=[[10, 20, 30.5, 40]], antes="veja ", depois=".", arquivo="abc") | campos


class Anotacoes(ComPasta):
    def grifa(self, *textos, grupo=""):
        for texto in textos:
            anotacoes.muda("grifar", dict(artigo="10.1/a", cor="rosa", grupo=grupo, trechos=[trecho(texto)]))
        return [i["id"] for i in anotacoes.le_anotacoes()["itens"]][-len(textos):]

    def grupo(self, titulo):
        return anotacoes.muda("criar_grupo", dict(titulo=titulo))["grupos"][-1]["id"]

    def textos(self, grupo=""):
        itens = [i for i in anotacoes.le_anotacoes()["itens"] if i["grupo"] == grupo]
        self.assertEqual([i["ordem"] for i in itens], list(range(len(itens))))
        return [i["texto"] for i in itens]

    def test_grifo_guarda_o_que_leva_de_volta_ao_trecho(self):
        self.grifa("um")
        item = anotacoes.le_anotacoes()["itens"][0]
        self.assertEqual({c: item[c] for c in ("tipo", "artigo", "texto", "cor", "pagina", "grupo", "ordem", "ancora")},
                         dict(tipo="citation", artigo="10.1/a", texto="um", cor="rosa", pagina=1, grupo="", ordem=0,
                              ancora=dict(retangulos=[[10, 20, 30.5, 40]], antes="veja", depois=".", arquivo="abc")))
        self.assertIn("ANOTACOES", (self.pasta / "anotacoes.js").read_text())

    def test_selecao_em_duas_paginas_vira_dois_itens_ligados(self):
        a = anotacoes.muda("grifar", dict(artigo="10.1/a", cor="azul", grupo="", trechos=[trecho("fim"), trecho("começo", 2)]))
        self.assertEqual([i["pagina"] for i in a["itens"]], [1, 2])
        self.assertEqual(a["ligacoes"], [dict(origem=a["itens"][0]["id"], destino=a["itens"][1]["id"], rotulo="continua")])

    def test_pedido_ruim_nao_grava_nada(self):
        base = dict(artigo="10.1/a", cor="rosa", grupo="", trechos=[trecho()])
        ruins = [dict(cor="verde"), dict(grupo="x"), dict(trechos=[]), dict(trechos=[trecho()] * 6), dict(trechos=[trecho(), trecho(" ")]), dict(cor=["rosa"]),
                 *(dict(trechos=[trecho(**t)]) for t in (dict(pagina=0), dict(pagina=True), dict(pagina="1"), dict(retangulos=[]), dict(retangulos=[[1, 2, 3]]),
                                                         dict(retangulos=[[1, 2, 3, float("nan")]]), dict(retangulos=[[1, 2, 3, "4"]]), dict(texto="x" * 10_001), dict(arquivo=None)))]
        for ruim in ruins:
            with self.assertRaises(ValueError, msg=ruim):
                anotacoes.muda("grifar", base | ruim)
        with self.assertRaises(ValueError):
            anotacoes.muda("apagar_tudo", {})
        self.assertFalse(anotacoes.ANOTACOES.exists())

    def test_ordena_no_grupo_e_entre_grupos(self):
        a, b, c = self.grifa("a", "b", "c")
        g = self.grupo("Método")
        move = lambda id, grupo, antes="": anotacoes.muda("mover", dict(id=id, grupo=grupo, antes=antes))
        move(c, "", a)
        self.assertEqual(self.textos(), ["c", "a", "b"])
        move(c, "", b)
        self.assertEqual(self.textos(), ["a", "c", "b"])
        move(a, "", a)
        self.assertEqual(self.textos(), ["a", "c", "b"])
        move(a, g)
        move(b, g, a)
        self.assertEqual((self.textos(), self.textos(g)), (["c"], ["b", "a"]))
        with self.assertRaises(ValueError):
            move(c, "", a)

    def test_excluir_grupo_nao_apaga_os_trechos(self):
        self.grifa("solto")
        g, h = self.grupo("Um"), self.grupo("Dois")
        self.grifa("a", "b", grupo=g)
        anotacoes.muda("mover_grupo", dict(id=h, antes=g))
        self.assertEqual([x["titulo"] for x in anotacoes.muda("renomear_grupo", dict(id=h, titulo=" Três "))["grupos"]], ["Três", "Um"])
        anotacoes.muda("excluir_grupo", dict(id=g))
        self.assertEqual(self.textos(), ["solto", "a", "b"])

    def test_ligacao_nao_repete_nem_sobra(self):
        a, b, c = self.grifa("a", "b", "c")
        liga = lambda origem, destino: anotacoes.muda("ligar", dict(origem=origem, destino=destino, rotulo="contradiz"))["ligacoes"]
        self.assertEqual(liga(a, b), [dict(origem=a, destino=b, rotulo="contradiz")])
        for par in ((b, a), (a, a), (a, "x")):
            with self.assertRaises(ValueError):
                liga(*par)
        liga(b, c)
        self.assertEqual(len(anotacoes.muda("desligar", dict(origem=c, destino=b))["ligacoes"]), 1)
        self.assertEqual(anotacoes.muda("excluir", dict(id=a))["ligacoes"], [])

    def test_resposta_do_claude_com_e_sem_trecho(self):
        nota = dict(artigo="10.1/a", grupo="", texto="Quer dizer que...", pergunta="O que é?")
        anotacoes.muda("anotar", nota)
        com, sem = anotacoes.muda("anotar", nota | dict(trecho=trecho("LDL", 3)))["itens"][::-1]
        self.assertEqual((com["tipo"], com["citado"], com["pagina"]), ("claude_note", "LDL", 3))
        self.assertEqual((sem["citado"], sem["pagina"], sem["ancora"]), (None, None, None))
        with self.assertRaises(ValueError):
            anotacoes.muda("pintar", dict(id=sem["id"], cor="rosa"))

    def test_resposta_acompanha_a_citacao(self):
        g = self.grupo("Método")
        nota = dict(artigo="10.1/a", grupo="", texto="Quer dizer que...", pergunta="O que é?")
        for t in (trecho("LDL"), trecho("LDL", retangulos=[[10.1, 20, 30, 40]]), trecho("LDL", 2), trecho("LDL", antes="outro", retangulos=[[1, 2, 3, 4]]), None):
            anotacoes.muda("anotar", nota | dict(trecho=t))
        citacao, = self.grifa("LDL")
        respostas = lambda: [i["resposta_de"] for i in anotacoes.le_anotacoes()["itens"] if i["tipo"] == "claude_note"]
        self.assertEqual(respostas(), [citacao, citacao, None, None, None])
        anotacoes.muda("mover", dict(id=citacao, grupo=g))
        self.assertEqual((len(self.textos(g)), len(self.textos())), (3, 3))
        anotacoes.muda("excluir", dict(id=citacao))
        self.assertEqual((respostas(), len(self.textos(g))), ([None] * 5, 2))

    def test_respostas_ja_salvas_se_aninham_ao_abrir(self):
        anotacoes.atualiza()
        self.assertFalse(anotacoes.ANOTACOES.exists())
        citacao, = self.grifa("LDL")
        antigas = anotacoes.muda("anotar", dict(artigo="10.1/a", grupo="", texto="É assim.", pergunta="O que é?", trecho=trecho("LDL")))
        for item in antigas["itens"]:
            del item["resposta_de"]
        anotacoes.ANOTACOES.write_text(json.dumps(antigas))
        anotacoes.atualiza()
        self.assertEqual([i["resposta_de"] for i in anotacoes.le_anotacoes()["itens"]], [None, citacao])
        self.assertIn(citacao, (self.pasta / "anotacoes.js").read_text().split("resposta_de")[-1])

    def test_anotacao_da_pessoa_no_cartao(self):
        a, b = self.grifa("a", "b")
        comenta = lambda id, texto: [i.get("anotacao") for i in anotacoes.muda("comentar", dict(id=id, texto=texto))["itens"]]
        self.assertEqual(comenta(a, " usar na introdução\n\nver b "), ["usar na introdução\n\nver b", None])
        anotacoes.muda("mover", dict(id=a, grupo=self.grupo("Método")))
        for id, texto in ((a, "x" * (anotacoes.TEXTO + 1)), ("x", "oi")):
            with self.assertRaises(ValueError):
                comenta(id, texto)
        self.assertIn("usar na introdução\n\nver b", comenta(b, "outra"))
        self.assertIn("", comenta(a, " "))


class NaPagina(ComServidor):
    def muda(self, acao, dados):
        return self.pede("/api/anotacoes", dict(acao=acao, dados=json.dumps(dados)))

    def test_grifa_durante_uma_tarefa_e_so_em_artigo_da_pesquisa(self):
        self.servidor.tarefas.atual = dict(estado="rodando")
        grifo = dict(artigo="10.1/a", cor="rosa", grupo="", trechos=[trecho()])
        codigo, texto = self.muda("grifar", grifo)
        self.assertEqual((codigo, len(json.loads(texto)["itens"])), (200, 1))
        for artigo in ("10.1/fora", ["10.1/a"], None):
            self.assertEqual(self.muda("grifar", grifo | dict(artigo=artigo))[0], 400)
        for dados in ("[]", "{", "1"):
            self.assertEqual(self.pede("/api/anotacoes", dict(acao="criar_grupo", dados=dados))[0], 400)
        self.assertEqual(self.pede("/api/anotacoes", dict(acao="criar_grupo", dados="{}"), chave=False)[0], 403)
        self.servidor.tarefas.atual = None

    def test_duvida_ruim_nao_chega_ao_claude(self):
        self.troca(leitura, LEITURAS=self.pasta / "leituras.json")
        boa = dict(artigo="10.1/a", pergunta="O que é?", trecho="LDL")
        roda = lambda pedido: self.pede("/api/rodar", dict(acao="explicar", texto=json.dumps(pedido)))[0]
        for ruim in (boa | dict(artigo="10.1/x"), boa | dict(pergunta=" "), boa | dict(trecho=""), boa | dict(trecho=1), boa | dict(entorno="x" * 4001), []):
            self.assertEqual(roda(ruim), 400, ruim)
        self.assertIsNone(self.servidor.tarefas.atual)
        self.assertEqual(roda(boa), 200)

    def test_resultado_vai_para_a_pagina_e_nao_para_as_mensagens(self):
        t = Tarefas(programa(f"print('lendo'); print({RESULTADO!r} + '{{\"resposta\": \"é\"}}')"))
        t.inicia("explicar")
        t.linha.join(10)
        self.assertEqual((t.atual["mensagens"], t.atual["resultado"]), (["lendo"], dict(resposta="é")))


class Explicacao(ComPasta):
    def explica(self, **pedido):
        resposta = dict(structured_output=dict(resposta=" É assim. ", limites=""))
        with patch.object(explicacao, "chama_skill", return_value=resposta) as skill, patch.object(explicacao, "le_nos", lambda: NOS), patch("builtins.print") as mostra:
            explicacao.explica(json.dumps(dict(artigo="10.1/a", pergunta="O que é?") | pedido))
        return skill.call_args.args[1], json.loads(mostra.call_args.args[0].removeprefix(RESULTADO))

    def test_com_trecho_envia_so_ele_e_o_entorno(self):
        enviado, resultado = self.explica(trecho="LDL", entorno="usa LDL aqui")
        self.assertIn("<trecho>\nLDL\n</trecho>\n<entorno>\nusa LDL aqui", enviado)
        self.assertNotIn("<texto>", enviado)
        self.assertEqual((resultado["resposta"], resultado["cortado"]), ("É assim.", False))
        self.assertFalse((self.pasta / "respostas.json").exists())

    def test_sem_trecho_envia_o_texto_sem_referencias_ate_o_limite(self):
        arquivo = self.pasta / "a.md"
        arquivo.write_text("corpo " * 20_000 + "\n# References\n[1] Fulano")
        leitura.LEITURAS.write_text(json.dumps({"10.1/a": dict(arquivo=str(arquivo))}))
        enviado, resultado = self.explica()
        self.assertTrue(resultado["cortado"])
        self.assertLess(len(enviado), explicacao.ARTIGO + 500)
        arquivo.write_text("corpo curto\n# References\n[1] Fulano")
        enviado, resultado = self.explica()
        self.assertNotIn("Fulano", enviado)
        self.assertFalse(resultado["cortado"])
