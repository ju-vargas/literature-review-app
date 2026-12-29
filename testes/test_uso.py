import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch
from mapa import classificacao, fontes, uso
from testes.test_servidor import ComServidor

PLANO = "You are using your subscription\n\nCurrent session: 4% used · 25m of 5h · resets Dec 29, 4:40pm (America/Sao_Paulo)\nCurrent week (all models): 37% used · day 6 of 7 · resets Dec 31, 2am\n\nWhat's contributing?\n  13%  Trim ~/segredo/PROGRAM.md"


def resposta(status=200, **cabecalhos):
    return SimpleNamespace(status_code=status, ok=status < 400, headers={k.replace("_", "-"): v for k, v in cabecalhos.items()})


class Uso(ComServidor):
    def setUp(self):
        super().setUp()
        self.troca(uso, REGISTRO=self.pasta / "projetos/uso.jsonl")

    def test_chamadas_ao_mesmo_tempo_nao_se_perdem(self):
        with ThreadPoolExecutor(16) as ex:
            list(ex.map(lambda _: uso.registra_resposta(fontes.CROSSREF, resposta(X_Rate_Limit_Limit="1", X_Rate_Limit_Interval="1s")), range(300)))
        crossref = uso.resumo()["bases"]["Crossref"]
        self.assertEqual((crossref["hoje"], crossref["total"], crossref["ritmo"]), (300, 300, "1 per 1s"))

    def test_uma_linha_cortada_ou_uma_pasta_sem_permissao_nao_para_o_programa(self):
        uso.registra_resposta(fontes.CROSSREF, resposta())
        with uso.REGISTRO.open("a") as f:
            f.write('{"quando": "20')
        self.assertEqual(uso.resumo()["bases"]["Crossref"]["total"], 1)
        self.troca(uso, REGISTRO=self.pasta)
        self.assertEqual(uso.registra_resposta(fontes.CROSSREF, resposta()).status_code, 200)

    def test_o_limite_da_openalex_vale_ate_recomecar(self):
        uso.registra_resposta(fontes.OPENALEX, resposta(429, X_RateLimit_Limit="1000", X_RateLimit_Remaining="0", X_RateLimit_Reset="3600"))
        antes = uso.resumo()["bases"]["OpenAlex"]
        self.assertEqual((antes["limite"], antes["restam"], antes["recusadas"]), (1000, 0, 1))
        with patch.object(uso, "agora", return_value=datetime.now() + timedelta(hours=2)):
            depois = uso.resumo()["bases"]["OpenAlex"]
        self.assertEqual((depois["limite"], depois["restam"], depois["volta"], depois["total"]), (None, None, None, 1))

    def test_conta_o_claude_mesmo_quando_ele_responde_com_erro(self):
        certa = dict(structured_output={}, usage=dict(input_tokens=10, cache_read_input_tokens=5, output_tokens=3), total_cost_usd=0.5)
        saidas = [SimpleNamespace(stdout=json.dumps(s), stderr="") for s in (certa, dict(is_error=True, result="limite", usage=None))]
        with patch.dict(os.environ), patch.object(classificacao.subprocess, "run", side_effect=saidas):
            os.environ.pop(classificacao.SEM_CLAUDE, None)
            classificacao.chama_skill("sugerir-termos", "pergunta sigilosa", "sonnet", {})
            with self.assertRaises(RuntimeError):
                classificacao.chama_skill("sugerir-termos", "x", "sonnet", {})
        self.assertEqual(uso.resumo()["claude"]["acoes"], [dict(skill="sugerir-termos", modelo="sonnet", entrada=15, saida=3, custo=0.5, chamadas=2, erros=1)])
        self.assertNotIn("sigilosa", uso.REGISTRO.read_text())

    def test_le_so_os_limites_do_plano(self):
        roda = lambda saida: patch.object(uso.subprocess, "run", **saida)
        with roda(dict(return_value=SimpleNamespace(stdout=json.dumps(dict(local_command="usage", result=PLANO))))):
            plano = uso.le_plano()
        self.assertEqual(plano, dict(erro="", limites=[dict(nome="Current session", usado=4, volta="Dec 29, 4:40pm (America/Sao_Paulo)"), dict(nome="Current week (all models)", usado=37, volta="Dec 31, 2am")]))
        for falha in (dict(side_effect=FileNotFoundError), dict(side_effect=subprocess.TimeoutExpired("claude", 1)), dict(return_value=SimpleNamespace(stdout="nada")),
                      dict(return_value=SimpleNamespace(stdout=json.dumps(dict(result=PLANO))))):
            with roda(falha):
                self.assertTrue(uso.le_plano()["erro"], falha)

    def test_a_pagina_recebe_o_uso_sem_a_chave(self):
        cheia = resposta(X_RateLimit_Limit="1000", X_RateLimit_Remaining="7", X_RateLimit_Reset="3600")
        with patch.dict(os.environ, {fontes.CHAVE_OPENALEX: "segredo"}), patch.object(fontes.requests, "get", return_value=cheia) as rede:
            codigo, texto = self.pede("/api/openalex", {})
            self.assertEqual(self.pede("/api/uso", chave=False)[0], 403)
        self.assertEqual((codigo, json.loads(texto)["bases"]["OpenAlex"]["restam"], json.loads(texto)["chave_openalex"]), (200, 7, True))
        self.assertEqual(rede.call_args.kwargs["headers"], {"Authorization": "Bearer segredo"})
        self.assertNotIn("segredo", texto + uso.REGISTRO.read_text())
        with patch.object(fontes.requests, "get", side_effect=fontes.requests.ConnectionError):
            self.assertEqual(self.pede("/api/openalex", {})[0], 502)
