"""Os testes nao podem escrever no registro de uso de verdade."""
import tempfile
from pathlib import Path
from mapa import uso

PASTA_DO_USO = tempfile.TemporaryDirectory()
uso.REGISTRO = Path(PASTA_DO_USO.name) / "uso.jsonl"
