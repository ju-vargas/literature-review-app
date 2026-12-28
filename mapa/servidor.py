"""Serve a pagina so neste computador e liga os botoes aos comandos.

Outro site aberto no navegador nao pode agir aqui: cada acao exige a chave da sessao, que so a propria pagina recebe.
"""
import json, mimetypes, secrets, shutil, signal, sys, webbrowser
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from urllib.request import url2pathname
from mapa import busca, colunas, marcas
from mapa.avaliacao import GABARITO
from mapa.bases import busca_artigos
from mapa.classificacao import chave_artigo, le_nos, le_salvo, perguntas_que_faltam
from mapa.config import GRAFO, MODELO, MODELO_PERGUNTAR, MODELO_TEMAS, MODELOS_AVALIADOS, PAGINA
from mapa.matriz import publica_matriz
from mapa.pesquisa import MAIOR_TERMO, le_pesquisas
from mapa.tarefas import COM_CLAUDE, SEM_USAR_CLAUDE, Ocupado, Tarefas
from mapa.temas import le_divisao

MARCA_DA_CHAVE = '<meta name="chave" content="">'
MAIOR_PEDIDO = 5_000_000
LIMITES = dict(pergunta=2000, busca=MAIOR_TERMO, nome_da_coluna=40, pergunta_da_coluna=500)  # em caracteres; a pagina recebe em /api/estado


def falta(chave, tipo, modelo, perguntas, refazer=False):
    return bool(perguntas_que_faltam(le_salvo(chave, tipo, modelo), perguntas, refazer))


def previas(nos):
    """O que cada botao do Claude vai gastar: modelo e quantidade de artigos e de chamadas."""
    nos = marcas.em_uso(nos)
    perguntas = colunas.ativas()
    com_resumo = [chave_artigo(n) for n in nos if n["resumo"]]
    agrupados = le_divisao()["artigos"]
    novos = sum(falta(c, "resumo", MODELO, perguntas) for c in com_resumo)
    antigos = sum(falta(c, "resumo", MODELO, perguntas, True) for c in com_resumo)
    sem_tema = sum(chave_artigo(n) not in agrupados for n in nos)
    avaliar = sum(falta(c, tipo, m, colunas.INICIAIS, True) for m in MODELOS_AVALIADOS for c, tipo in GABARITO)
    uma = lambda modelo, artigos: dict(modelo=modelo, artigos=artigos, chamadas=min(artigos, 1))
    return dict(classificar=dict(modelo=MODELO, artigos=novos, chamadas=novos), reclassificar=dict(modelo=MODELO, artigos=antigos, chamadas=antigos),
                agrupar=uma(MODELO_TEMAS, sem_tema), reagrupar=uma(MODELO_TEMAS, len(nos)), texto=uma(MODELO, 1),
                perguntar=uma(MODELO_PERGUNTAR, len(nos)), pesquisar=dict(modelo=MODELO_PERGUNTAR, artigos=len(nos), chamadas=1),
                avaliar=dict(modelo=" e ".join(MODELOS_AVALIADOS), artigos=len({c for c, _ in GABARITO}), chamadas=avaliar))


class Erro(Exception):
    def __init__(self, codigo, texto):
        super().__init__(texto)
        self.codigo = codigo


class Servidor(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, porta, tarefas=None):
        super().__init__(("127.0.0.1", porta), Pedido)
        self.chave, self.tarefas, self.achados = secrets.token_urlsafe(24), tarefas or Tarefas(), {}
        self.enderecos = {f"{nome}:{self.server_address[1]}" for nome in ("127.0.0.1", "localhost")}


class Pedido(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        self.atende({"/api/estado": self.estado, "/api/buscar": self.busca})

    def do_POST(self):
        self.atende({"/api/rodar": self.roda, "/api/cancelar": self.cancela, "/api/incluir": self.inclui, "/api/retirar": self.retira,
                     "/api/coluna": self.muda_colunas, "/api/marcar": self.marca, "/api/esquecer": self.esquece})

    def atende(self, rotas):
        try:
            url = urlsplit(self.path)
            self.consulta = {k: v[0] for k, v in parse_qs(url.query).items()}
            self.confere_origem(url.path)
            if url.path.startswith("/api/"):
                if not secrets.compare_digest(self.headers.get("X-Chave", "").encode(), self.server.chave.encode()):
                    raise Erro(403, "A página é de outra sessão. Recarregue.")
                if url.path not in rotas:
                    raise Erro(404, "Ação desconhecida.")
                self.responde(200, json.dumps(rotas[url.path](), ensure_ascii=False).encode(), "application/json")
            elif self.command == "GET":
                self.serve_arquivo(unquote(url.path))
            else:
                raise Erro(404, "Não encontrado.")
        except Erro as e:
            self.responde(e.codigo, json.dumps(dict(erro=str(e)), ensure_ascii=False).encode(), "application/json")
        except (BrokenPipeError, ConnectionResetError):
            pass

    def confere_origem(self, caminho):
        """Recusa pedidos feitos por outros sites, inclusive para ler os dados da pesquisa."""
        origem = self.headers.get("Origin")
        if self.headers.get("Host") not in self.server.enderecos or (origem and urlsplit(origem).netloc not in self.server.enderecos):
            raise Erro(403, "Origem recusada.")
        if self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin") and caminho != "/":
            raise Erro(403, "Origem recusada.")

    def cabecalho(self, codigo, tipo, tamanho):
        self.send_response(codigo)
        for nome, valor in (("Content-Type", tipo), ("Content-Length", tamanho), ("Cache-Control", "no-store"),
                            ("X-Content-Type-Options", "nosniff"), ("X-Frame-Options", "DENY"), ("Referrer-Policy", "no-referrer")):
            self.send_header(nome, str(valor))
        self.end_headers()

    def responde(self, codigo, corpo, tipo):
        self.cabecalho(codigo, tipo + "; charset=utf-8", len(corpo))
        self.wfile.write(corpo)

    def serve_arquivo(self, caminho):
        if caminho == "/pdf":
            return self.envia(self.caminho_do_pdf(), "application/pdf")
        if caminho in ("/", "/index.html"):
            texto = (PAGINA / "index.html").read_text().replace(MARCA_DA_CHAVE, f'<meta name="chave" content="{self.server.chave}">')
            return self.responde(200, texto.encode(), "text/html")
        arq = (PAGINA / caminho.lstrip("/")).resolve()
        if not arq.is_relative_to(PAGINA) or not arq.is_file():
            raise Erro(404, "Não encontrado.")
        self.envia(arq, mimetypes.guess_type(arq.name)[0] or "application/octet-stream")

    def envia(self, arq, tipo):
        with arq.open("rb") as f:
            self.cabecalho(200, tipo, arq.stat().st_size)
            shutil.copyfileobj(f, self.wfile)

    def caminho_do_pdf(self):
        pdf = next((n["pdf"] for n in self.nos() if chave_artigo(n) == self.consulta.get("chave")), None)
        arq = Path(url2pathname(urlsplit(pdf).path)) if pdf else None
        if not arq or not arq.is_file():
            raise Erro(404, "PDF não encontrado. Atualize os artigos.")
        return arq

    def nos(self):
        return le_nos() if GRAFO.exists() else []

    def corpo(self):
        tamanho = int(self.headers.get("Content-Length") or 0)
        if tamanho > MAIOR_PEDIDO:
            raise Erro(413, "O texto é grande demais.")
        try:
            dados = json.loads(self.rfile.read(tamanho) or b"{}")
        except ValueError:
            dados = None
        if not isinstance(dados, dict) or not all(isinstance(v, str) for v in dados.values()):
            raise Erro(400, "Pedido inválido.")
        return dados

    def estado(self):
        tarefas, nos = self.server.tarefas, self.nos()
        no_mapa = {n["doi"] for n in nos}
        incluidos = [i | dict(no_mapa=i["doi"] in no_mapa) for i in busca.le_incluidos()]
        return dict(tarefa=tarefas.atual, previas=None if tarefas.rodando() else previas(nos), incluidos=incluidos, buscas=busca.le_buscas(), marcas=marcas.le_marcas(), limites=LIMITES)

    def roda(self):
        pedido = self.corpo()
        acao, doi, entrada = pedido.get("acao"), pedido.get("doi"), pedido.get("texto", "")
        if acao not in COM_CLAUDE and acao not in SEM_USAR_CLAUDE:
            raise Erro(400, "Ação desconhecida.")
        if acao == "texto" and doi not in {n["doi"] for n in self.nos() if n["doi"]}:
            raise Erro(400, "Artigo fora da pesquisa. Nada foi enviado ao Claude.")
        if acao in ("texto", "perguntar", "pesquisar") and not entrada.strip():
            raise Erro(400, "O texto está vazio. Nada foi enviado ao Claude.")
        if acao in ("perguntar", "pesquisar") and len(entrada) > LIMITES["pergunta"]:
            raise Erro(400, "A pergunta é longa demais. Nada foi enviado ao Claude.")
        try:
            return self.server.tarefas.inicia(acao, doi, entrada)
        except Ocupado:
            raise Erro(409, "Já há uma tarefa em andamento. Espere ou cancele.")

    def cancela(self):
        self.server.tarefas.cancela()
        return self.server.tarefas.atual

    def busca(self):
        termo = self.consulta.get("termo", "").strip()
        if not termo:
            raise Erro(400, "Escreva o que buscar.")
        if len(termo) > LIMITES["busca"]:
            raise Erro(400, "O texto da busca é longo demais.")
        try:
            artigos, avisos = busca_artigos(termo)
        except RuntimeError as e:
            raise Erro(502, str(e))
        self.server.achados |= {a["doi"]: a for a in artigos if a["doi"]}
        with self.sem_tarefa():
            busca.registra(termo, artigos)
        return dict(artigos=artigos, avisos=avisos)

    @contextmanager
    def sem_tarefa(self):
        """As tarefas gravam os mesmos arquivos em outro processo."""
        with self.server.tarefas.trava:
            if self.server.tarefas.rodando():
                raise Erro(409, "Espere a tarefa em andamento terminar.")
            yield

    def esquece(self):
        termo = self.corpo().get("termo")
        with self.sem_tarefa():
            busca.esquece(termo)
        return self.estado()

    def inclui(self):
        doi = self.corpo().get("doi")
        guardados = [*busca.le_buscas()["novos"], *(a for p in le_pesquisas() for a in p["artigos"])]
        artigo = self.server.achados.get(doi) or next((a for a in guardados if a["doi"] == doi), None)
        if not artigo:
            raise Erro(400, "Busque o artigo de novo antes de incluir.")
        self.muda_incluidos(lambda: busca.inclui(artigo))
        return self.estado()

    def retira(self):
        doi = self.corpo().get("doi")
        self.muda_incluidos(lambda: busca.retira(doi))
        return self.estado()

    def marca(self):
        pedido = self.corpo()
        chave, qual = pedido.get("chave"), pedido.get("marca")
        if qual not in (marcas.FORA, marcas.LIDO) or chave not in {chave_artigo(n) for n in self.nos()}:
            raise Erro(400, "Artigo ou marca desconhecida. Recarregue a página.")
        with self.server.tarefas.trava:
            marcas.marca(chave, qual, pedido.get("ligada") == "sim")
        return self.estado()

    def muda_colunas(self):
        """Muda a matriz com as respostas que ja existem; preencher o que falta e outra acao, com confirmacao."""
        pedido = self.corpo()
        id, nome, texto = (pedido.get(c, "") for c in ("id", "nome", "texto"))
        if len(nome) > LIMITES["nome_da_coluna"] or len(texto) > LIMITES["pergunta_da_coluna"]:
            raise Erro(400, "O nome ou a pergunta é longa demais.")
        with self.sem_tarefa():
            try:
                if pedido.get("acao") == "adicionar":
                    colunas.adiciona(nome, texto)
                elif pedido.get("acao") in ("retirar", "repor"):
                    colunas.muda(id, pedido["acao"] == "repor")
                else:
                    raise Erro(400, "Ação desconhecida.")
            except ValueError as e:
                raise Erro(400, str(e))
            publica_matriz()
        return colunas.le_colunas()

    def muda_incluidos(self, muda):
        with self.server.tarefas.trava:
            muda()


def abre(porta, com_navegador):
    try:
        servidor = Servidor(porta)
    except OSError:
        raise SystemExit(f"A porta {porta} está ocupada. A página já pode estar aberta em http://127.0.0.1:{porta}; se não estiver, use --porta com outro número.")
    endereco = f"http://127.0.0.1:{servidor.server_address[1]}"
    print(f"Página aberta em {endereco}. Deixe este terminal aberto; Ctrl+C encerra.", flush=True)
    for sinal in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(sinal, lambda *_: sys.exit())
    if com_navegador:
        webbrowser.open(endereco)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrado.")
    finally:
        servidor.tarefas.cancela()
        servidor.server_close()
