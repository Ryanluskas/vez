"""Avaliação técnica objetiva de amostras de áudio (DSP + STT independente).

IMPORTANTE: nunca inventa notas subjetivas de naturalidade.
Separa claramente métricas técnicas mensuráveis da avaliação humana manual.
"""

from __future__ import annotations

import re
from typing import Any

import numpy as np

from normalizador_ptbr import normalizar_para_comparacao


def calcular_waveform(audio: np.ndarray, pontos: int = 96) -> list[float]:
    """Reduz o sinal para um vetor compacto de amplitudes (0..1) para exibição visual."""
    if audio.size == 0:
        return [0.0] * pontos
    y = np.abs(audio.astype(np.float32))
    blocos = np.array_split(y, pontos)
    picos = [float(np.max(b)) if b.size else 0.0 for b in blocos]
    maximo = max(picos) if picos else 1.0
    if maximo < 1e-6:
        return [0.0] * pontos
    return [round(p / maximo, 3) for p in picos]


def _levenshtein(a: list[str], b: list[str]) -> int:
    if not a:
        return len(b)
    if not b:
        return len(a)
    dp = list(range(len(b) + 1))
    for i, wa in enumerate(a, 1):
        prev = dp[0]
        dp[0] = i
        for j, wb in enumerate(b, 1):
            cur = dp[j]
            cost = 0 if wa == wb else 1
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
            prev = cur
    return dp[-1]


def comparar_texto_stt(esperado: str, transcrito: str) -> dict[str, Any]:
    """Calcula WER, palavras omitidas/inventadas e conferência de termos numéricos."""
    e_norm = normalizar_para_comparacao(esperado)
    t_norm = normalizar_para_comparacao(transcrito)
    palavras_e = e_norm.split()
    palavras_t = t_norm.split()
    if not palavras_e:
        return {"wer": 0.0, "correspondencia_pct": 100.0, "omitidas": [], "inventadas": [], "numeros_ok": True}

    dist = _levenshtein(palavras_e, palavras_t)
    wer = round(min(2.0, dist / len(palavras_e)), 3)
    correspondencia = round(max(0.0, (1.0 - min(1.0, wer)) * 100.0), 1)

    set_e = set(palavras_e)
    set_t = set(palavras_t)
    omitidas = [w for w in palavras_e if w not in set_t and len(w) > 2][:12]
    inventadas = [w for w in palavras_t if w not in set_e and len(w) > 2][:12]

    # Verifica dígitos e palavras-chave monetárias
    chaves_valor = {
        "reais", "real", "centavos", "centavo", "mil", "cem", "duzentos", "trezentos",
        "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos",
        "um", "dois", "tres", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
    }
    numeros_e = [w for w in palavras_e if w.isdigit() or w in chaves_valor]
    numeros_t = set(re.findall(r"\b\w+\b", t_norm))
    faltando_num = [w for w in numeros_e if w not in numeros_t]
    numeros_ok = len(faltando_num) == 0 if numeros_e else True

    return {
        "wer": wer,
        "correspondencia_pct": correspondencia,
        "omitidas": list(dict.fromkeys(omitidas)),
        "inventadas": list(dict.fromkeys(inventadas)),
        "numeros_ok": numeros_ok,
        "numeros_faltantes": list(dict.fromkeys(faltando_num)),
    }


def analisar_dsp(audio: np.ndarray, sr: int) -> dict[str, Any]:
    """Mede métricas objetivas de sinal sem inventar nota subjetiva de naturalidade."""
    if audio.size == 0 or sr <= 0:
        return {
            "duracao_seg": 0.0,
            "pico_dbfs": -120.0,
            "rms_dbfs": -120.0,
            "taxa_clipping_pct": 0.0,
            "silencio_pct": 100.0,
            "snr_estimado_db": 0.0,
            "corte_inicio": True,
            "corte_fim": True,
            "variacao_timbre_cv": 0.0,
            "waveform": [0.0] * 96,
            "defeitos": ["audio_vazio"],
        }

    x = audio.astype(np.float32)
    if x.ndim > 1:
        x = np.mean(x, axis=1)

    duracao = float(x.size) / float(sr)
    pico = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x**2) + 1e-12))
    pico_dbfs = round(20.0 * np.log10(max(pico, 1e-6)), 2)
    rms_dbfs = round(20.0 * np.log10(max(rms, 1e-6)), 2)

    taxa_clipping = float(np.mean(np.abs(x) >= 0.99)) * 100.0

    # Janelas de 20 ms
    jan = max(1, int(sr * 0.02))
    n_jan = max(1, x.size // jan)
    frames = x[: n_jan * jan].reshape(n_jan, jan)
    frame_rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)

    limiar_silencio = max(0.005, rms * 0.12)
    silencio_pct = float(np.mean(frame_rms < limiar_silencio)) * 100.0

    p10 = float(np.percentile(frame_rms, 10))
    p90 = float(np.percentile(frame_rms, 90))
    snr_db = float(20.0 * np.log10(max(p90, 1e-6) / max(p10, 1e-6)))

    # Detecção de corte abrupto nos primeiros/últimos 15 ms
    amostras_borda = max(1, int(sr * 0.015))
    rms_ini = float(np.sqrt(np.mean(x[:amostras_borda] ** 2) + 1e-12))
    rms_fim = float(np.sqrt(np.mean(x[-amostras_borda:] ** 2) + 1e-12))
    corte_inicio = rms_ini > max(0.08, rms * 1.15)
    corte_fim = rms_fim > max(0.08, rms * 1.15)

    # Estabilidade de timbre (coeficiente de variação do centroide espectral em janelas ativas)
    ativas = frames[frame_rms >= limiar_silencio]
    variacao_timbre_cv = 0.0
    if ativas.shape[0] >= 4:
        freqs = np.fft.rfftfreq(jan, d=1.0 / sr)
        specs = np.abs(np.fft.rfft(ativas * np.hanning(jan), axis=1)) + 1e-9
        centroides = np.sum(specs * freqs, axis=1) / np.sum(specs, axis=1)
        variacao_timbre_cv = float(np.std(centroides) / (np.mean(centroides) + 1e-6))

    defeitos: list[str] = []
    if taxa_clipping > 0.25:
        defeitos.append("saturacao_clipping")
    if pico_dbfs < -18.0:
        defeitos.append("volume_muito_baixo")
    if silencio_pct > 55.0:
        defeitos.append("silencio_excessivo")
    if corte_inicio:
        defeitos.append("corte_inicio")
    if corte_fim:
        defeitos.append("corte_fim")
    if snr_db < 12.0 and duracao > 1.0:
        defeitos.append("ruido_ou_dinamica_baixa")
    if variacao_timbre_cv > 0.95:
        defeitos.append("instabilidade_timbre")

    return {
        "duracao_seg": round(duracao, 2),
        "pico_dbfs": pico_dbfs,
        "rms_dbfs": rms_dbfs,
        "taxa_clipping_pct": round(taxa_clipping, 3),
        "silencio_pct": round(silencio_pct, 1),
        "snr_estimado_db": round(snr_db, 1),
        "corte_inicio": corte_inicio,
        "corte_fim": corte_fim,
        "variacao_timbre_cv": round(variacao_timbre_cv, 3),
        "waveform": calcular_waveform(x, 96),
        "defeitos": defeitos,
    }


def pontuar_tecnico_objetivo(dsp: dict[str, Any], stt: dict[str, Any] | None = None) -> float:
    """Pontuação estritamente TÉCNICA (0–10): sinal + fidelidade ao texto. NÃO mede naturalidade."""
    nota = 10.0
    penalidades = {
        "audio_vazio": 10.0,
        "saturacao_clipping": 2.0,
        "volume_muito_baixo": 1.0,
        "silencio_excessivo": 1.5,
        "corte_inicio": 1.0,
        "corte_fim": 1.0,
        "ruido_ou_dinamica_baixa": 1.5,
        "instabilidade_timbre": 1.0,
    }
    for d in dsp.get("defeitos", []):
        nota -= penalidades.get(d, 0.5)

    if stt and stt.get("disponivel"):
        wer = float(stt.get("wer", 0.0))
        nota -= min(4.0, wer * 5.0)
        if stt.get("idioma") and not str(stt.get("idioma")).startswith("pt"):
            nota -= 2.5
        if not stt.get("numeros_ok", True):
            nota -= 1.5

    return round(max(0.0, min(10.0, nota)), 2)


def sugerir_ajuste_parametros(
    defeitos: list[str],
    stt: dict[str, Any] | None,
    velocidade: float,
    expressividade: float | None,
    tentativa: int,
) -> tuple[float, float | None, str]:
    """Ajusta parâmetros suportados entre tentativas (máximo 3)."""
    nova_vel = velocidade
    nova_exp = expressividade
    motivos = []

    if "corte_inicio" in defeitos or "corte_fim" in defeitos or (stt and stt.get("wer", 0) > 0.25):
        nova_vel = max(0.85, round(velocidade - 0.06, 2))
        motivos.append("reduzindo velocidade para melhorar dicção/evitar cortes")
    if "instabilidade_timbre" in defeitos or "saturacao_clipping" in defeitos:
        if nova_exp is not None:
            nova_exp = max(0.35, round(expressividade - 0.12, 2))
            motivos.append("reduzindo expressividade para estabilizar timbre/sinal")
    if "silencio_excessivo" in defeitos:
        nova_vel = min(1.18, round(velocidade + 0.06, 2))
        motivos.append("aumentando velocidade para reduzir pausas excessivas")

    if not motivos:
        if tentativa == 1 and nova_exp is not None:
            nova_exp = min(0.9, round(expressividade + 0.05, 2))
            motivos.append("ajuste fino de expressividade")
        else:
            nova_vel = max(0.9, min(1.15, round(velocidade - 0.03, 2)))
            motivos.append("ajuste fino de velocidade")

    return nova_vel, nova_exp, "; ".join(motivos)
