"""Copia privada de todos os projetos, que ficam fora do git. Os PDFs nao entram."""
import tarfile
from datetime import datetime
from mapa.config import COPIAS
from mapa.projetos import PASTA_DOS_PDFS, PROJETOS


def sem_pdfs(membro):
    partes = membro.name.split("/")
    return None if len(partes) > 2 and partes[2] == PASTA_DOS_PDFS else membro


def confere(destino, origem):
    """Compara o conteudo da copia com a pasta original."""
    with tarfile.open(destino) as tar:
        copiados = {m.name: tar.extractfile(m).read() for m in tar if m.isfile()}
    originais = {str(a.relative_to(origem.parent)): a.read_bytes() for a in origem.rglob("*") if a.is_file() and a.relative_to(origem).parts[1:2] != (PASTA_DOS_PDFS,)}
    if copiados != originais:
        raise RuntimeError(f"a copia {destino} nao confere com {origem}")
    return len(copiados)


def copia_dados(origem=PROJETOS, pasta=COPIAS):
    pasta.mkdir(parents=True, exist_ok=True, mode=0o700)
    destino = pasta / f"projetos_{datetime.now():%Y-%m-%d_%H%M%S}.tar.gz"
    with tarfile.open(destino, "x:gz") as tar:
        tar.add(origem, arcname=origem.name, filter=sem_pdfs)
    destino.chmod(0o600)
    print(confere(destino, origem), "arquivos copiados e conferidos em", destino)
    return destino
