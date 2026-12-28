"""Gravacao dos dados que a pagina le."""
import json, os


def para_json(dado):
    return json.dumps(dado, ensure_ascii=False, indent=1)


def grava(arquivo, texto):
    """Troca o arquivo de uma vez: cancelar no meio nao deixa um arquivo pela metade."""
    provisorio = arquivo.with_name(arquivo.name + ".tmp")
    provisorio.write_text(texto)
    os.replace(provisorio, arquivo)


def grava_js(arquivo, **constantes):
    """A pagina abre direto do disco, onde fetch() nao funciona; por isso os dados viram <script>."""
    grava(arquivo, "".join(f"const {nome} = {para_json(v)};\n".replace("</", "<\\/") for nome, v in constantes.items()))
