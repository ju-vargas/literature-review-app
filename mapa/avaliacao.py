"""Compara a skill com um gabarito das perguntas iniciais, escrito antes de rodar. So usa resumos abertos e a versao do arXiv."""
from mapa.classificacao import Leitura, chave_artigo, classifica_varios, le_nos, texto_do_resumo, tokens
from mapa.colunas import INICIAIS
from mapa.config import DADOS, MODELOS_AVALIADOS

S, N, I = {"sim"}, {"nao"}, {"nao_informado"}
NI = N | I  # as duas leituras sao aceitaveis pelo resumo
GABARITO = {
    ("10.1109/jsac.2025.3531524", "resumo"): dict(ruido_colorido=S, descentralizado=S, inversao_explicita=I, fpga_asic=NI, ponto_fixo_ser=I, prazo_coerencia=I),
    ("10.1109/globecom46510.2021.9685271", "resumo"): dict(ruido_colorido=S, descentralizado=S, inversao_explicita=I, fpga_asic=NI, ponto_fixo_ser=I, prazo_coerencia=I),
    ("10.1109/tcsi.2021.3097042", "resumo"): dict(ruido_colorido=I, descentralizado=S, inversao_explicita=NI, fpga_asic=S, ponto_fixo_ser=I, prazo_coerencia=I),
    ("10.1109/acssc.2016.7869171", "resumo"): dict(ruido_colorido=I, descentralizado=I, inversao_explicita=S, fpga_asic=S, ponto_fixo_ser=I, prazo_coerencia=I),
    ("10.1109/acssc.2017.8335613", "resumo"): dict(ruido_colorido=I, descentralizado=S, inversao_explicita=NI, fpga_asic=S, ponto_fixo_ser=I, prazo_coerencia=I),
    ("10.1109/globecom46510.2021.9685271", "completo"): dict(ruido_colorido=S, descentralizado=S, inversao_explicita=S, fpga_asic=N, ponto_fixo_ser=N, prazo_coerencia=N),
}


def confere(resultado, esperado):
    """Perguntas em que a resposta nao esta entre as aceitas."""
    return [p for p, aceitas in esperado.items() if resultado["respostas"][p]["resposta"] not in aceitas]


def avalia_modelo(modelo, nos):
    texto_completo = (DADOS / "abertos/zhao2021_arxiv.txt").read_text()
    leituras = [Leitura(chave, tipo, texto_completo if tipo == "completo" else texto_do_resumo(nos[chave]), modelo) for chave, tipo in GABARITO]
    certos = total = gastos = 0
    for ((chave, tipo), esperado), r in zip(GABARITO.items(), classifica_varios(leituras, em_paralelo=3, refazer=True, perguntas=INICIAIS)):
        if isinstance(r, Exception):
            print("ERROR", modelo, chave, r)
            continue
        erradas = confere(r, esperado)
        certos, total, gastos = certos + len(esperado) - len(erradas), total + len(esperado), gastos + tokens(r)
        for p in erradas:
            dado = r["respostas"][p]
            print(f"  DIFFERS {modelo} {chave} {p}: expected {esperado[p]}, got {dado['resposta']} | {dado['trecho'][:160]} | {dado['justificativa']}")
        print(f"{modelo:7} {chave:30} {tipo:9} {tokens(r):6} tokens {r['ms'] / 1000:5.1f}s problems: {r['problemas']}")
    print(f"== {modelo}: {certos}/{total} match the answer key, {gastos} tokens\n")


def avalia():
    nos = {chave_artigo(n): n for n in le_nos()}
    for modelo in MODELOS_AVALIADOS:
        avalia_modelo(modelo, nos)
