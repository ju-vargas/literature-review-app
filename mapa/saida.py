"""Gravacao dos dados que a pagina le."""
import json


def para_json(dado):
    return json.dumps(dado, ensure_ascii=False, indent=1)


def grava_js(arquivo, **constantes):
    """A pagina abre direto do disco, onde fetch() nao funciona; por isso os dados viram <script>."""
    arquivo.write_text("".join(f"const {nome} = {para_json(v)};\n".replace("</", "<\\/") for nome, v in constantes.items()))
