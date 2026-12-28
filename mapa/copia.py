"""Copia privada da pasta dados/, que fica fora do git."""
import tarfile
from datetime import datetime
from mapa.config import COPIAS, DADOS


def confere(destino, origem):
    """Compara o conteudo da copia com a pasta original."""
    with tarfile.open(destino) as tar:
        copiados = {m.name: tar.extractfile(m).read() for m in tar if m.isfile()}
    originais = {str(a.relative_to(origem.parent)): a.read_bytes() for a in origem.rglob("*") if a.is_file()}
    if copiados != originais:
        raise RuntimeError(f"a copia {destino} nao confere com {origem}")
    return len(copiados)


def copia_dados(origem=DADOS, pasta=COPIAS):
    pasta.mkdir(parents=True, exist_ok=True, mode=0o700)
    destino = pasta / f"dados_{datetime.now():%Y-%m-%d_%H%M%S}.tar.gz"
    with tarfile.open(destino, "x:gz") as tar:
        tar.add(origem, arcname=origem.name)
    destino.chmod(0o600)
    print(confere(destino, origem), "arquivos copiados e conferidos em", destino)
    return destino
