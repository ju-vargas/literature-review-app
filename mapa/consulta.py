"""Le um termo de pesquisa com AND, OR, aspas e parenteses e o traduz para cada base."""
import re

PECA = re.compile(r'"[^"]*"|[()]|[^\s()"]+')
OPERADORES = ("AND", "OR", "NOT")


def palavras(texto):
    return " ".join(re.findall(r"\w+", texto.lower()))


class Leitor:
    """Uma folha e um texto; um ramo e (operador, partes). Palavras lado a lado valem como AND."""
    def __init__(self, termo):
        self.pecas = PECA.findall(termo)

    def proxima(self):
        return self.pecas[0] if self.pecas else None

    def alternativas(self):
        partes = [self.juntas()]
        while self.proxima() == "OR":
            self.pecas.pop(0)
            partes.append(self.juntas())
        return partes[0] if len(partes) == 1 else ("OR", partes)

    def juntas(self):
        partes = [self.item()]
        while self.proxima() not in (None, "OR", ")"):
            if self.proxima() == "AND":
                self.pecas.pop(0)
            partes.append(self.item())
        return partes[0] if len(partes) == 1 else ("AND", partes)

    def item(self):
        peca = self.pecas.pop(0) if self.pecas else None
        if peca == "NOT":
            raise ValueError("NOT is not accepted")
        if peca in (None, ")", *OPERADORES):
            raise ValueError("a word is missing next to an operator or parenthesis")
        if peca == "(":
            dentro = self.alternativas()
            if self.proxima() != ")":
                raise ValueError("a parenthesis is not closed")
            self.pecas.pop(0)
            return dentro
        if not palavras(peca):
            raise ValueError(f"{peca} has no words")
        return palavras(peca)


def le(termo):
    if termo.count('"') % 2:
        raise ValueError("the quotes are not closed")
    leitor = Leitor(termo)
    arvore = leitor.alternativas()
    if leitor.pecas:
        raise ValueError("there is an extra parenthesis")
    return arvore


def estruturado(termo):
    return any(p in OPERADORES or p[0] in '"(' for p in PECA.findall(termo))


def para_arxiv(arvore):
    if isinstance(arvore, str):
        return f'all:"{arvore}"' if " " in arvore else f"all:{arvore}"
    operador, partes = arvore
    return "(" + f" {operador} ".join(map(para_arxiv, partes)) + ")"


def em_palavras(arvore):
    """Para a Crossref, que nao entende operadores."""
    return arvore if isinstance(arvore, str) else " ".join(map(em_palavras, arvore[1]))


def casa(arvore, texto):
    """O texto cumpre o termo? Palavra inteira, com ou sem o s do plural: ASIC nao casa com basic."""
    texto = palavras(texto)
    def cumpre(no):
        if isinstance(no, str):
            return bool(re.search(rf"\b{no}s?\b", texto))
        return (all if no[0] == "AND" else any)(map(cumpre, no[1]))
    return cumpre(arvore)
