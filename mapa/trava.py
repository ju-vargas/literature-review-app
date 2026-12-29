"""Os alertas rodam sozinhos, fora do servidor. A trava impede que dois comandos gravem o mesmo projeto ao mesmo tempo."""
import fcntl, time
from contextlib import contextmanager
from mapa.config import PASTA

PAUSA = 1


class EmUso(Exception):
    pass


@contextmanager
def travado(espera=0, pasta=None):
    """Vale ate o fim do bloco, e o sistema solta sozinho se o processo morrer."""
    pasta = pasta or PASTA
    if not pasta.is_dir():
        yield
        return
    limite = time.monotonic() + espera
    with (pasta / "trava").open("a") as arquivo:
        while True:
            try:
                fcntl.flock(arquivo, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= limite:
                    raise EmUso("Outra tarefa está usando este projeto. Pode ser a busca dos alertas: tente de novo em alguns minutos.") from None
                time.sleep(PAUSA)
        yield
