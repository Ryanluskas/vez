"""Normalização leve de texto em português brasileiro para fala natural."""

from __future__ import annotations

import re

_SUBSTITUICOES = [
    (re.compile(r"\bRyan\b", re.IGNORECASE), "Rían"),
    (re.compile(r"\bCapitalCred\b", re.IGNORECASE), "Capital Cred"),
    (re.compile(r"\bINSS\b"), "I N S S"),
    (re.compile(r"\bCNPJ\b"), "C N P J"),
    (re.compile(r"\bCPF\b"), "C P F"),
    (re.compile(r"\bRG\b"), "R G"),
    (re.compile(r"\bCNH\b"), "C N H"),
    (re.compile(r"\bIOF\b"), "I O F"),
    (re.compile(r"\bCET\b"), "C E T"),
    (re.compile(r"\bPDF\b"), "P D F"),
    (re.compile(r"\bWhatsApp\b", re.IGNORECASE), "Uátis Ápi"),
    (re.compile(r"\bPS\b"), "P S"),
    (re.compile(r":\)+"), ""),
    (re.compile(r"\s{2,}"), " "),
]

_UNIDADES = [
    "", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
    "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete",
    "dezoito", "dezenove",
]
_DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
_CENTENAS = [
    "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
    "seiscentos", "setecentos", "oitocentos", "novecentos",
]


def _centena_extenso(n: int) -> str:
    if n == 0:
        return ""
    if n == 100:
        return "cem"
    c, resto = divmod(n, 100)
    d, u = divmod(resto, 10)
    partes = []
    if c:
        partes.append(_CENTENAS[c])
    if resto < 20 and resto > 0:
        partes.append(_UNIDADES[resto])
    else:
        if d:
            partes.append(_DEZENAS[d])
        if u:
            partes.append(_UNIDADES[u])
    return " e ".join(partes)


def inteiro_por_extenso(n: int) -> str:
    if n == 0:
        return "zero"
    if n < 0:
        return f"menos {inteiro_por_extenso(-n)}"
    partes = []
    milhoes, resto = divmod(n, 1_000_000)
    milhares, unidades = divmod(resto, 1_000)
    if milhoes:
        partes.append("um milhão" if milhoes == 1 else f"{_centena_extenso(milhoes)} milhões")
    if milhares:
        partes.append("mil" if milhares == 1 else f"{_centena_extenso(milhares)} mil")
    if unidades:
        partes.append(_centena_extenso(unidades))
    if len(partes) == 1:
        return partes[0]
    if len(partes) == 2 and unidades and (unidades < 100 or unidades % 100 == 0):
        return f"{partes[0]} e {partes[1]}"
    return " ".join(partes[:-1]) + (" e " + partes[-1] if unidades and (unidades < 100 or unidades % 100 == 0) else " " + partes[-1])


def _moeda_para_extenso(match: re.Match[str]) -> str:
    bruto = match.group(1).replace(".", "").replace(",", ".")
    try:
        valor = float(bruto)
    except ValueError:
        return match.group(0)
    reais = int(valor)
    centavos = int(round((valor - reais) * 100))
    if centavos == 100:
        reais += 1
        centavos = 0
    txt_reais = f"{inteiro_por_extenso(reais)} {'real' if reais == 1 else 'reais'}"
    if centavos > 0:
        txt_cent = f"{inteiro_por_extenso(centavos)} {'centavo' if centavos == 1 else 'centavos'}"
        return f"{txt_reais} e {txt_cent}"
    return txt_reais


def _porcentagem_para_extenso(match: re.Match[str]) -> str:
    inteiro_s, dec_s = match.group(1), match.group(2)
    inteiro = int(inteiro_s)
    if not dec_s:
        return f"{inteiro_por_extenso(inteiro)} por cento"
    dec_txt = " ".join(inteiro_por_extenso(int(ch)) if ch == "0" else "" for ch in [])
    dec_val = int(dec_s)
    if dec_s.startswith("0"):
        dec_txt = "zero " + inteiro_por_extenso(dec_val)
    else:
        dec_txt = inteiro_por_extenso(dec_val)
    return f"{inteiro_por_extenso(inteiro)} vírgula {dec_txt} por cento"


def normalizar_texto_ptbr(texto: str, expandir_siglas: bool = True) -> str:
    """Normaliza texto para síntese em pt-BR mantendo naturalidade de fala."""
    s = (texto or "").strip()
    if not s:
        return ""
    s = s.replace("\r\n", " ").replace("\n", " ")
    # Moeda R$ 6.955,53 -> seis mil novecentos e cinquenta e cinco reais e cinquenta e três centavos
    s = re.sub(r"R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)", _moeda_para_extenso, s)
    # Percentuais 1,68% -> um vírgula sessenta e oito por cento
    s = re.sub(r"(\d+)(?:,(\d{1,2}))?\s*%", _porcentagem_para_extenso, s)
    # Abreviações comuns de WhatsApp
    s = re.sub(r"\ba\.m\.", "ao mês", s, flags=re.IGNORECASE)
    s = re.sub(r"\ba\.a\.", "ao ano", s, flags=re.IGNORECASE)
    s = re.sub(r"\bvc\b", "você", s, flags=re.IGNORECASE)
    s = re.sub(r"\btb\b|\btbm\b", "também", s, flags=re.IGNORECASE)
    s = re.sub(r"\bpq\b", "porque", s, flags=re.IGNORECASE)
    s = re.sub(r"\bqdo\b", "quando", s, flags=re.IGNORECASE)
    s = re.sub(r"\bobs\.", "observação", s, flags=re.IGNORECASE)
    if expandir_siglas:
        for padrao, troca in _SUBSTITUICOES:
            s = padrao.sub(troca, s)
    s = re.sub(r"\s+([,.!?;:])", r"\1", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def normalizar_para_comparacao(texto: str) -> str:
    """Normaliza texto para comparação objetiva entre esperado e transcrito (WER/CER)."""
    s = normalizar_texto_ptbr(texto, expandir_siglas=False).lower()
    s = re.sub(r"[^a-zà-öø-ÿ0-9\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s
