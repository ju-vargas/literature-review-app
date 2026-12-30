"""Roda as acoes da pagina, uma por vez, como comandos separados que podem ser cancelados."""
import itertools, json, os, signal, subprocess, sys, tempfile, threading
from mapa.classificacao import SEM_CLAUDE
from mapa.config import RAIZ

# So o que esta aqui pode ser chamado pela pagina
COM_CLAUDE = {
    "classificar": [["classificar"]],
    "reclassificar": [["classificar", "--refazer"]],
    "agrupar": [["agrupar"]],
    "reagrupar": [["agrupar", "--refazer"]],
    "avaliar": [["avaliar"]],
    "texto": [["classificar-texto", "--", None, "-"]],  # None: o DOI, ja conferido
    "perguntar": [["perguntar", "-"]],
    "sugerir": [["sugerir", "-"]],
    "sugerirColunas": [["sugerir-colunas"]],
    "consultar": [["consultar", "-"]],
    "consultarLidos": [["consultar", "--lidos", "-"]],
    "intencoes": [["intencoes"]],
    "comparar": [["comparar"]],
    "benchmarks": [["benchmarks"]],
    "separar": [["separar"]],
    "reseparar": [["separar", "--refazer"]],
    "confrontar": [["confrontar", "-"]],
    "explicar": [["explicar", "-"]],
}
SEM_USAR_CLAUDE = {
    "atualizar": [["identificar"], ["coletar"]],
    "coletar": [["coletar"]],
    "buscar": [["buscar", "--pedido", "-"]],  # vazio: todos os anos, sem criterio
    "novidades": [["buscar", "--novidades"]],
    "tendencias": [["tendencias"]],
    "metricas": [["metricas"]],
    "vigiar": [["vigiar"]],
    "copiar": [["copiar"]],
}
LINHAS_GUARDADAS = 400
RESULTADO = "RESULTADO "  # comeca a linha que leva a resposta, em JSON, direto para a pagina
PRAZO_PARA_SAIR = 3


class Ocupado(Exception):
    pass


class Tarefas:
    def __init__(self, programa=(sys.executable, "-u", "-m", "mapa")):
        self.programa, self.trava, self.ids = programa, threading.Lock(), itertools.count(1)
        self.atual = self.processo = self.linha = None
        self.cancelada = False

    def rodando(self):
        return bool(self.atual) and self.atual["estado"] == "rodando"

    def inicia(self, acao, doi=None, entrada=""):
        comandos = COM_CLAUDE.get(acao) or SEM_USAR_CLAUDE[acao]
        comandos = [[doi if parte is None else parte for parte in c] for c in comandos]
        with self.trava:
            if self.rodando():
                raise Ocupado
            self.cancelada = False
            self.atual = dict(id=next(self.ids), acao=acao, claude=acao in COM_CLAUDE, estado="rodando", mensagens=[])
            self.linha = threading.Thread(target=self._roda, args=(comandos, entrada), daemon=True)
            self.linha.start()
            return self.atual

    def _roda(self, comandos, entrada):
        estado = "erro"
        try:
            codigos = (self._roda_um(c, entrada) for c in comandos)
            estado = "pronta" if all(codigo == 0 for codigo in codigos) else "erro"
        except Exception as e:
            self._anota(f"ERROR {e}")
        with self.trava:
            self.processo = None
            self.atual["estado"] = "cancelada" if self.cancelada else estado

    def _roda_um(self, comando, entrada):
        ambiente = dict(os.environ)
        ambiente.pop(SEM_CLAUDE, None)
        if not self.atual["claude"]:
            ambiente[SEM_CLAUDE] = "1"
        with tempfile.TemporaryFile() as arquivo:
            arquivo.write(entrada.encode())
            arquivo.seek(0)
            with self.trava:
                if self.cancelada:
                    return 1
                # sessao propria: cancelar encerra tambem o claude que o comando abriu
                self.processo = subprocess.Popen([*self.programa, *comando], stdin=arquivo, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                                 text=True, errors="replace", cwd=RAIZ, env=ambiente, start_new_session=True)
            with self.processo.stdout as saida:
                for texto in saida:
                    self._anota(texto.rstrip())
            return self.processo.wait()

    def _anota(self, texto):
        with self.trava:
            if texto.startswith(RESULTADO):
                self.atual["resultado"] = json.loads(texto.removeprefix(RESULTADO))
                return
            self.atual["mensagens"] = [*self.atual["mensagens"], texto][-LINHAS_GUARDADAS:]

    def cancela(self):
        with self.trava:
            if not self.rodando():
                return
            self.cancelada = True
            grupo = self.processo and self.processo.pid
        if grupo:
            self._sinaliza(grupo, signal.SIGTERM)
            self.linha.join(PRAZO_PARA_SAIR)
            self._sinaliza(grupo, signal.SIGKILL)
        self.linha.join(PRAZO_PARA_SAIR)

    @staticmethod
    def _sinaliza(grupo, sinal):
        try:
            os.killpg(grupo, sinal)
        except ProcessLookupError:
            pass
