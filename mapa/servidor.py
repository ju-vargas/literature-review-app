"""Serve a pagina so neste computador e liga os botoes aos comandos.

Outro site aberto no navegador nao pode agir aqui: cada acao exige a chave da sessao, que so a propria pagina recebe.
"""
import json, mimetypes, os, secrets, shutil, signal, sys, webbrowser
import requests
from contextlib import contextmanager, nullcontext
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from urllib.request import url2pathname
from mapa import acervo, agenda, alertas, anotacoes, benchmarks, busca, citacoes, colunas, comunidades, confronto, etiquetas, explicacao, grupos, leitura, marcas, prisma, projetos, redundancia, termos, trechos, uso, versoes
from mapa.avaliacao import GABARITO
from mapa.classificacao import chave_artigo, le_nos, le_salvo, perguntas_que_faltam
from mapa.config import CONTEXTOS, FALTAS, GERADOS, GRAFO, MODELO, MODELO_PERGUNTAR, MODELO_TEMAS, MODELOS_AVALIADOS, PAGINA, PROJETO
from mapa.fontes import CHAVE_OPENALEX, confere_openalex
from mapa.matriz import publica_matriz
from mapa.tarefas import COM_CLAUDE, SEM_USAR_CLAUDE, Ocupado, Tarefas
from mapa.temas import le_divisao
from mapa.trava import EmUso, travado

MARCA_DA_CHAVE = '<meta name="chave" content="">'
PERGUNTAS = ("perguntar", "consultar", "consultarLidos")
MAIOR_PEDIDO = 5_000_000
LIMITES = dict(pergunta=2000, termos=20_000, nome_da_coluna=colunas.NOME, pergunta_da_coluna=colunas.TEXTO, motivo=120, nome_do_projeto=60, resumo=20_000, caminho=1000, etiqueta=etiquetas.NOME, titulo_do_grupo=anotacoes.TITULO, rotulo=anotacoes.ROTULO, anotacao=anotacoes.TEXTO)  # em caracteres; a pagina recebe em /api/estado


def falta(chave, tipo, modelo, perguntas, refazer=False):
    return bool(perguntas_que_faltam(le_salvo(chave, tipo, modelo), perguntas, refazer))


def previas(nos):
    """O que cada botao do Claude vai gastar: modelo e quantidade de artigos e de chamadas."""
    todos, nos = nos, marcas.em_uso(nos)
    perguntas = colunas.ativas()
    com_resumo = [chave_artigo(n) for n in nos if n["resumo"]]
    agrupados = le_divisao()["artigos"]
    novos = sum(falta(c, "resumo", MODELO, perguntas) for c in com_resumo)
    antigos = sum(falta(c, "resumo", MODELO, perguntas, True) for c in com_resumo)
    sem_tema = sum(chave_artigo(n) not in agrupados for n in nos)
    avaliar = sum(falta(c, tipo, m, colunas.INICIAIS, True) for m in MODELOS_AVALIADOS for c, tipo in GABARITO)
    uma = lambda modelo, artigos: dict(modelo=modelo, artigos=artigos, chamadas=min(artigos, 1))
    varias = lambda artigos: dict(modelo=MODELO_TEMAS, artigos=artigos, chamadas=grupos.chamadas(artigos))
    contas = dict(classificar=dict(modelo=MODELO, artigos=novos, chamadas=novos), reclassificar=dict(modelo=MODELO, artigos=antigos, chamadas=antigos),
                agrupar=uma(MODELO_TEMAS, sem_tema), reagrupar=uma(MODELO_TEMAS, len(nos)), texto=uma(MODELO, 1),
                perguntar=uma(MODELO_PERGUNTAR, len(nos)), sugerir=dict(modelo=MODELO_PERGUNTAR, artigos=len(nos), chamadas=1), sugerirColunas=uma(MODELO_PERGUNTAR, len(nos)),
                separar=varias(len(grupos.sem_grupo())), reseparar=varias(len(busca.pendentes())))
    contas["confrontar"] = uma(MODELO_PERGUNTAR, len(busca.pendentes()))  # a pagina mostra so os escolhidos
    if {c for c, _ in GABARITO} <= {chave_artigo(n) for n in todos}:  # o gabarito e do TCC
        contas["avaliar"] = dict(modelo=" and ".join(MODELOS_AVALIADOS), artigos=len({c for c, _ in GABARITO}), chamadas=avaliar)
    contas["explicar"] = uma(MODELO_PERGUNTAR, 1)
    esperam, pares = len(citacoes.sem_intencao()), len(redundancia.sem_comparacao())
    contas["intencoes"] = dict(modelo=MODELO_PERGUNTAR, artigos=esperam, chamadas=-(-esperam // citacoes.POR_CHAMADA))
    contas["comparar"] = dict(modelo=MODELO_PERGUNTAR, artigos=pares, chamadas=pares)
    sem_benchmark = len(benchmarks.por_ler(nos))
    contas["benchmarks"] = dict(modelo=MODELO_PERGUNTAR, artigos=sem_benchmark, chamadas=benchmarks.chamadas(sem_benchmark))
    for acao, so_lidos in (("consultar", False), ("consultarLidos", True)):
        quantos = len(trechos.com_texto(nos, so_lidos))
        contas[acao] = dict(modelo=MODELO_PERGUNTAR, artigos=quantos, chamadas=2 if quantos else 0)
    return contas


class Erro(Exception):
    def __init__(self, codigo, texto):
        super().__init__(texto)
        self.codigo = codigo


class Servidor(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, porta, tarefas=None):
        super().__init__(("127.0.0.1", porta), Pedido)
        self.chave, self.tarefas = secrets.token_urlsafe(24), tarefas or Tarefas()
        self.proximo = None  # o projeto que abre depois que este servidor terminar
        self.enderecos = {f"{nome}:{self.server_address[1]}" for nome in ("127.0.0.1", "localhost")}


class Pedido(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        self.atende({"/api/estado": self.estado, "/api/projetos": self.projetos, "/api/autores": self.autores, "/api/uso": self.uso, "/api/plano": uso.le_plano, "/api/prisma": lambda: prisma.conta(self.nos())})

    def do_POST(self):
        self.atende({"/api/rodar": self.roda, "/api/cancelar": self.cancela, "/api/termos": self.muda_termos, "/api/decidir": self.decide,
                     "/api/coluna": self.muda_colunas, "/api/marcar": self.marca, "/api/etiquetas": self.muda_etiquetas, "/api/projeto": self.muda_projeto, "/api/versao": self.decide_versao, "/api/alertas": self.muda_alertas, "/api/anotacoes": self.muda_anotacoes, "/api/openalex": self.confere_openalex})
        if self.server.proximo:  # so depois de responder
            self.server.shutdown()

    def atende(self, rotas):
        try:
            url = urlsplit(self.path)
            self.consulta = {k: v[0] for k, v in parse_qs(url.query).items()}
            self.confere_origem(url.path)
            if url.path.startswith("/api/"):
                if not secrets.compare_digest(self.headers.get("X-Chave", "").encode(), self.server.chave.encode()):
                    raise Erro(403, "This page is from another session. Reload it.")
                if url.path not in rotas:
                    raise Erro(404, "Unknown action.")
                self.responde(200, json.dumps(rotas[url.path](), ensure_ascii=False).encode(), "application/json")
            elif self.command == "GET":
                self.serve_arquivo(unquote(url.path))
            else:
                raise Erro(404, "Not found.")
        except Erro as e:
            self.responde(e.codigo, json.dumps(dict(erro=str(e)), ensure_ascii=False).encode(), "application/json")
        except (BrokenPipeError, ConnectionResetError):
            pass

    def confere_origem(self, caminho):
        """Recusa pedidos feitos por outros sites, inclusive para ler os dados da pesquisa."""
        origem = self.headers.get("Origin")
        if self.headers.get("Host") not in self.server.enderecos or (origem and urlsplit(origem).netloc not in self.server.enderecos):
            raise Erro(403, "Origin refused.")
        if self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin") and caminho != "/":
            raise Erro(403, "Origin refused.")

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
        if caminho in ("/", "/index.html", "/projetos.html"):
            sem_projeto = PROJETO == projetos.SEM_PROJETO
            texto = (PAGINA / ("projetos.html" if sem_projeto or caminho == "/projetos.html" else "index.html")).read_text().replace(MARCA_DA_CHAVE, f'<meta name="chave" content="{self.server.chave}">')
            return self.responde(200, texto.encode(), "text/html")
        # os dados vem do projeto deste servidor, e nao do atalho, que outro servidor pode ter mudado
        pasta, resto = (GERADOS, caminho.removeprefix("/projeto/")) if caminho.startswith("/projeto/") else (PAGINA, caminho.lstrip("/"))
        arq = (pasta / resto).resolve()
        if not arq.is_relative_to(pasta) or not arq.is_file():
            raise Erro(404, "Not found.")
        self.envia(arq, mimetypes.guess_type(arq.name)[0] or "application/octet-stream")

    def envia(self, arq, tipo):
        with arq.open("rb") as f:
            self.cabecalho(200, tipo, arq.stat().st_size)
            shutil.copyfileobj(f, self.wfile)

    def caminho_do_pdf(self):
        pdf = next((n["pdf"] for n in self.nos() if chave_artigo(n) == self.consulta.get("chave")), None)
        arq = Path(url2pathname(urlsplit(pdf).path)) if pdf else None
        if not arq or not arq.is_file():
            raise Erro(404, "PDF not found. If it was moved, use Add PDFs from the folder, in Search articles.")
        return arq

    def nos(self):
        return le_nos() if GRAFO.exists() else []

    def corpo(self):
        tamanho = int(self.headers.get("Content-Length") or 0)
        if tamanho > MAIOR_PEDIDO:
            raise Erro(413, "The text is too large.")
        try:
            dados = json.loads(self.rfile.read(tamanho) or b"{}")
        except ValueError:
            dados = None
        if not isinstance(dados, dict) or not all(isinstance(v, str) for v in dados.values()):
            raise Erro(400, "Invalid request.")
        return dados

    def estado(self):
        tarefas, nos = self.server.tarefas, self.nos()
        recusados = busca.le_recusados()
        no_mapa = {c for n in nos for c in busca.chaves(n)}
        com_pdf = {c for n in nos if n["pdf"] for c in busca.chaves(n)}
        incluidos = [dict(doi=i["doi"], titulo=i["titulo"], pdf_aberto=i.get("pdf_aberto"), no_mapa=not no_mapa.isdisjoint(busca.chaves(i)), tem_pdf=not com_pdf.isdisjoint(busca.chaves(i))) for i in busca.le_incluidos()]
        return dict(tarefa=tarefas.atual, previas=None if tarefas.rodando() else previas(nos), incluidos=incluidos, de_saida=self.quantos_saem(nos), faltas=busca.le_json(FALTAS, None), pdfs_novos=len(acervo.pdfs_novos()),
                    termos=busca.termos_e_buscas(), pendentes=[a["doi"] for a in busca.pendentes()], recusados=[r["doi"] for r in recusados], motivos={r["doi"]: r["motivo"] for r in recusados},
                    versoes=self.versoes(nos), parecidos=redundancia.do_projeto(), alertas=alertas.le_alertas() | dict(ligados=bool(projetos.le(PROJETO).get("alertas"))), marcas=marcas.le_marcas(), limites=LIMITES)

    @staticmethod
    def quantos_saem(nos):
        achados = {c for a in busca.le_candidatos() for c in busca.chaves(a)}
        return sum(not achados.isdisjoint(busca.chaves(n)) for n in busca.de_saida(nos))

    @staticmethod
    def uso():
        return uso.resumo() | dict(chave_openalex=bool(os.environ.get(CHAVE_OPENALEX)), nome_da_chave=CHAVE_OPENALEX)

    def confere_openalex(self):
        try:
            confere_openalex()
        except requests.RequestException:
            raise Erro(502, "OpenAlex did not answer. Check your connection and try again.")
        return self.uso()

    def roda(self):
        pedido = self.corpo()
        acao, doi, entrada = pedido.get("acao"), pedido.get("doi"), pedido.get("texto", "")
        if acao not in COM_CLAUDE and acao not in SEM_USAR_CLAUDE:
            raise Erro(400, "Unknown action.")
        if acao == "texto" and doi not in {n["doi"] for n in self.nos() if n["doi"]}:
            raise Erro(400, "Article not in the project. Nothing was sent to Claude.")
        if acao in ("texto", *PERGUNTAS) and not entrada.strip():
            raise Erro(400, "The text is empty. Nothing was sent to Claude.")
        if acao in ("sugerir", *PERGUNTAS) and len(entrada) > LIMITES["pergunta"]:
            raise Erro(400, "The question is too long. Nothing was sent to Claude.")
        if acao == "confrontar" and not confronto.le_resumo():
            raise Erro(400, "First write your research summary, on the Project screen. Nothing was sent to Claude.")
        if acao == "confrontar" and not self.pode_confrontar(entrada):
            raise Erro(400, "The chosen articles are no longer waiting to be screened in this group. Reload the page. Nothing was sent to Claude.")
        if acao == "explicar":
            self.confere_duvida(entrada)
        if acao == "buscar":
            self.confere_busca(entrada)
        try:
            return self.server.tarefas.inicia(acao, doi, entrada)
        except Ocupado:
            raise Erro(409, "A task is already running. Wait for it or cancel it.")

    @staticmethod
    def pode_confrontar(entrada):
        try:
            return bool(confronto.escolhidos(entrada)[1])
        except ValueError:
            return False

    def confere_duvida(self, entrada):
        try:
            no, _, trecho, _ = explicacao.le_pedido(entrada, self.nos())
            if not trecho:
                explicacao.texto_do_artigo(no)
        except ValueError as e:
            raise Erro(400, f"{e} Nothing was sent to Claude.")

    @staticmethod
    def confere_busca(entrada):
        try:
            busca.le_pedido(entrada)
        except ValueError as e:
            raise Erro(400, f"{e} Nothing was searched.")

    def cancela(self):
        self.server.tarefas.cancela()
        return self.server.tarefas.atual

    @contextmanager
    def sem_tarefa(self):
        """As tarefas gravam os mesmos arquivos em outro processo."""
        with self.server.tarefas.trava:
            if self.server.tarefas.rodando():
                raise Erro(409, "Wait for the current task to finish.")
            try:
                with travado():
                    yield
            except EmUso as e:
                raise Erro(409, str(e))

    def muda_termos(self):
        pedido = self.corpo()
        acao, texto = pedido.get("acao"), pedido.get("termos", "")
        if len(texto) > LIMITES["termos"]:
            raise Erro(400, "Too many terms at once.")
        with self.sem_tarefa():
            try:
                if acao == "cadastrar":
                    termos.cadastra(texto)
                elif acao in ("aprovar", "recusar"):
                    termos.decide(texto.splitlines(), termos.APROVADO if acao == "aprovar" else termos.RECUSADO)
                else:
                    raise Erro(400, "Unknown action.")
            except ValueError as e:
                raise Erro(400, str(e))
        return self.estado()

    def decide(self):
        """Pode acontecer durante uma busca: as tarefas nao gravam as decisoes."""
        pedido = self.corpo()
        with self.server.tarefas.trava:
            try:
                busca.decide(pedido.get("dois", "").splitlines(), pedido.get("decisao"), self.motivo(pedido))
            except ValueError as e:
                raise Erro(400, str(e))
        return self.estado()

    @staticmethod
    def motivo(pedido):
        motivo = " ".join(pedido.get("motivo", "").split())
        if len(motivo) > LIMITES["motivo"]:
            raise Erro(400, "The reason is too long.")
        return motivo

    def versoes(self, nos):
        """Os pares unidos, inclusive os que o programa uniu sozinho, para a pessoa poder separar."""
        salvas, titulo = versoes.le_versoes(), {n["doi"]: n["titulo"] for n in nos}
        no_mapa = [[de, n["doi"]] for n in nos for de in n.get("outros_dois", [])]
        manuais = [p for p in salvas["mesma"] if p not in no_mapa]
        esperam = [p for p in manuais if set(p) <= titulo.keys()] + [p for p in salvas["diferentes"] if p in no_mapa]
        return dict(duvidas=salvas["duvidas"], esperam=len(esperam),
                    unidas=[dict(preprint=de, publicado=para, titulo=titulo.get(para, para)) for de, para in [*no_mapa, *manuais] if [de, para] not in salvas["diferentes"]])

    def autores(self):
        return dict(autores=alertas.autores_da_base(self.nos(), marcas.le_marcas()[marcas.ESSENCIAL]))

    def muda_alertas(self):
        pedido = self.corpo()
        acao = pedido.get("acao")
        with self.sem_tarefa():
            try:
                if acao in ("ligar", "desligar"):
                    agenda.liga(PROJETO, acao == "ligar")
                elif acao in ("seguir", "deixar"):
                    alertas.segue(pedido.get("autor"), self.nos(), acao == "seguir")
                else:
                    raise Erro(400, "Unknown action.")
            except ValueError as e:
                raise Erro(400, str(e))
        return self.estado()

    def decide_versao(self):
        pedido = self.corpo()
        with self.sem_tarefa():
            try:
                versoes.decide(pedido.get("preprint"), pedido.get("publicado"), pedido.get("decisao"))
            except ValueError as e:
                raise Erro(400, str(e))
        return self.estado()

    def marca(self):
        pedido = self.corpo()
        chave, qual = pedido.get("chave"), pedido.get("marca")
        if qual not in (*marcas.TODAS, "motivo") or chave not in {chave_artigo(n) for n in self.nos()}:
            raise Erro(400, "Unknown article or mark. Reload the page.")
        with self.server.tarefas.trava:
            if qual == "motivo":
                marcas.anota_motivo(chave, self.motivo(pedido))
            else:
                marcas.marca(chave, qual, pedido.get("ligada") == "sim")
        return self.estado()

    def muda_etiquetas(self):
        pedido = self.corpo()
        acao, id, nome, cor, chave = (pedido.get(c, "") for c in ("acao", "id", "nome", "cor", "chave"))
        if acao in ("criar", "por", "tirar") and chave not in {chave_artigo(n) for n in self.nos()}:
            raise Erro(400, "Article not in the project. Reload the page.")
        with self.server.tarefas.trava:
            try:
                if acao == "criar":
                    etiquetas.cria(nome, cor, chave)
                elif acao == "editar":
                    etiquetas.edita(id, nome, cor)
                elif acao == "excluir":
                    etiquetas.exclui(id)
                elif acao in ("por", "tirar"):
                    etiquetas.poe(id, chave, acao == "por")
                else:
                    raise Erro(400, "Unknown action.")
            except ValueError as e:
                raise Erro(400, str(e))
        return self.estado()

    def muda_anotacoes(self):
        """Pode acontecer durante uma tarefa: so a pagina grava este arquivo."""
        pedido = self.corpo()
        try:
            dados = json.loads(pedido.get("dados", "{}"))
            if not isinstance(dados, dict):
                raise ValueError("Invalid request.")
            if pedido.get("acao") in ("grifar", "anotar") and dados.get("artigo") not in [chave_artigo(n) for n in self.nos()]:
                raise ValueError("Article not in the project. Reload the page.")
            with self.server.tarefas.trava:
                return anotacoes.muda(pedido.get("acao"), dados)
        except json.JSONDecodeError:
            raise Erro(400, "Invalid request.")
        except ValueError as e:
            raise Erro(400, str(e))

    def projetos(self):
        return dict(atual=PROJETO, limites=LIMITES, projetos=[projetos.conta(id) for id in projetos.lista()])

    def muda_projeto(self):
        """Abrir outro projeto reinicia o servidor. A chave muda junto: uma aba antiga nao grava no projeto novo."""
        pedido = self.corpo()
        acao, id = pedido.get("acao"), pedido.get("id", "")
        nome, resumo, pdfs, bib = (pedido.get(c, "") for c in ("nome", "resumo", "pdfs", "bib"))
        if any(len(texto) > LIMITES[limite] for texto, limite in ((nome, "nome_do_projeto"), (resumo, "resumo"), (pdfs, "caminho"), (bib, "caminho"))):
            raise Erro(400, "The text is too long.")
        with self.sem_tarefa():
            try:
                if acao == "criar":
                    id = projetos.cria(nome, resumo, pdfs, bib)
                elif acao == "editar" and PROJETO in projetos.lista():
                    projetos.edita(PROJETO, nome, resumo, pdfs, bib)
                    return self.projetos()
                elif acao == "renomear" and id in projetos.lista():
                    projetos.renomeia(id, nome)
                    return self.projetos()
                elif acao == "excluir" and id in projetos.lista():
                    self.exclui_projeto(id)
                    if id != PROJETO:
                        return self.projetos()
                    id = next(iter(projetos.lista()), projetos.SEM_PROJETO)
                elif acao != "abrir" or id not in projetos.lista():
                    raise Erro(400, "Unknown project or action. Reload the page.")
            except ValueError as e:
                raise Erro(400, str(e))
            if id != PROJETO:
                self.server.proximo = id
        return dict(id=id, reinicia=id != PROJETO)

    @staticmethod
    def exclui_projeto(id):
        """Dentro de sem_tarefa, que ja trava o projeto aberto. Os alertas saem antes: depois, o agendador ficaria ligado sem projeto."""
        with nullcontext() if id == PROJETO else travado(pasta=projetos.pasta(id)):
            com_alertas = projetos.le(id).get("alertas")
            if com_alertas:
                agenda.liga(id, False)
            try:
                projetos.exclui(id)
            except ValueError:
                if com_alertas and id in projetos.lista():
                    agenda.liga(id, True)
                raise

    def muda_colunas(self):
        """Muda a matriz com as respostas que ja existem; preencher o que falta e outra acao, com confirmacao."""
        pedido = self.corpo()
        id, nome, texto = (pedido.get(c, "") for c in ("id", "nome", "texto"))
        if len(nome) > LIMITES["nome_da_coluna"] or len(texto) > LIMITES["pergunta_da_coluna"]:
            raise Erro(400, "The name or the question is too long.")
        with self.sem_tarefa():
            try:
                if pedido.get("acao") == "adicionar":
                    colunas.adiciona(nome, texto)
                elif pedido.get("acao") in ("retirar", "repor"):
                    colunas.muda(id, pedido["acao"] == "repor")
                else:
                    raise Erro(400, "Unknown action.")
            except ValueError as e:
                raise Erro(400, str(e))
            publica_matriz()
        return colunas.le_colunas()


def abre(porta, com_navegador):
    try:
        servidor = Servidor(porta)
    except OSError:
        raise SystemExit(f"Port {porta} is in use. The page may already be open at http://127.0.0.1:{porta}; if not, use --porta with another number.")
    if PROJETO != projetos.SEM_PROJETO:
        os.environ[projetos.VARIAVEL] = PROJETO  # as tarefas rodam no mesmo projeto
        projetos.publica(PROJETO)
        projetos.marca_atual(PROJETO)
        leitura.atualiza()
        anotacoes.atualiza()
        if GRAFO.exists() and not CONTEXTOS.exists():
            citacoes.atualiza()
        if GRAFO.exists():
            comunidades.publica(json.loads(GRAFO.read_text()), le_divisao())
    porta = servidor.server_address[1]
    endereco = f"http://127.0.0.1:{porta}"
    print(f"Page open at {endereco}. Keep this terminal open; Ctrl+C stops the program.", flush=True)
    for sinal in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(sinal, lambda *_: sys.exit())
    if com_navegador:
        webbrowser.open(endereco + "/projetos.html")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        servidor.tarefas.cancela()
        servidor.server_close()
    if servidor.proximo:
        if servidor.proximo == projetos.SEM_PROJETO:
            os.environ.pop(projetos.VARIAVEL, None)
        else:
            os.environ[projetos.VARIAVEL] = servidor.proximo
        os.execv(sys.executable, [sys.executable, "-m", "mapa", "abrir", "--porta", str(porta), "--sem-navegador"])
