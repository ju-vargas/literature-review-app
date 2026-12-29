"""Liga e desliga a busca semanal no systemd da propria pessoa. So existe enquanto algum projeto usa alertas."""
import os, subprocess, sys
from pathlib import Path
from mapa import projetos
from mapa.saida import grava

NOME = "mapa-artigos-alertas"
QUANDO = "Mon *-*-* 09:00"


def pasta():
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "systemd/user"


def entre_aspas(texto):
    """O systemd interpreta %, $ e aspas."""
    return '"' + str(texto).replace("\\", "\\\\").replace('"', '\\"').replace("%", "%%").replace("$", "$$") + '"'


def unidades():
    servico = f"""[Unit]
Description=Busca semanal de artigos novos

[Service]
Type=oneshot
WorkingDirectory={str(projetos.RAIZ).replace("%", "%%")}
ExecStart={entre_aspas(sys.executable)} -m mapa vigiar --todos
"""
    relogio = f"""[Unit]
Description=Busca semanal de artigos novos

[Timer]
OnCalendar={QUANDO}
Persistent=true

[Install]
WantedBy=timers.target
"""
    return {f"{NOME}.service": servico, f"{NOME}.timer": relogio}


def systemctl(*partes):
    try:
        r = subprocess.run(["systemctl", "--user", *partes], capture_output=True, text=True, timeout=30)
    except (FileNotFoundError, subprocess.TimeoutExpired):
        raise ValueError("O agendador do sistema (systemd) não respondeu. Os alertas não mudaram.")
    if r.returncode:
        raise ValueError(f"O agendador do sistema recusou: {r.stderr.strip()[:300]}")


def instala():
    pasta().mkdir(parents=True, exist_ok=True)
    for nome, texto in unidades().items():
        grava(pasta() / nome, texto)
    systemctl("daemon-reload")
    systemctl("enable", "--now", f"{NOME}.timer")


def remove():
    if not (pasta() / f"{NOME}.timer").exists():
        return
    systemctl("disable", "--now", f"{NOME}.timer")
    for nome in unidades():
        (pasta() / nome).unlink(missing_ok=True)
    systemctl("daemon-reload")


def liga(id, sim):
    """So anota no projeto depois que o systemd aceitou."""
    outros = [p for p in projetos.lista() if p != id and projetos.le(p).get("alertas")]
    if sim:
        instala()
    elif not outros:
        remove()
    projetos.anota(id, alertas=sim)
