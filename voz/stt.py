"""Verificador STT independente (Faster-Whisper tiny int8 em CPU, sob demanda)."""

from __future__ import annotations

import gc
import threading
import time
from pathlib import Path
from typing import Any

from config import DIR_MODELOS
from avaliacao import comparar_texto_stt

_PASTA_WHISPER = DIR_MODELOS / "whisper"
_LOCK = threading.Lock()
_MODELO = None


def carregar_whisper(tamanho: str = "tiny") -> Any:
    global _MODELO
    if _MODELO is not None:
        return _MODELO
    from faster_whisper import WhisperModel

    _PASTA_WHISPER.mkdir(parents=True, exist_ok=True)
    _MODELO = WhisperModel(
        tamanho,
        device="cpu",
        compute_type="int8",
        cpu_threads=2,
        download_root=str(_PASTA_WHISPER),
    )
    return _MODELO


def descarregar_whisper() -> None:
    global _MODELO
    _MODELO = None
    gc.collect()


def transcrever_arquivo(caminho_audio: Path, idioma: str | None = "pt", tamanho: str = "tiny") -> dict[str, Any]:
    with _LOCK:
        t0 = time.perf_counter()
        try:
            modelo = carregar_whisper(tamanho)
            segmentos, info = modelo.transcribe(
                str(caminho_audio),
                language=idioma,
                beam_size=1,
                vad_filter=False,
            )
            texto = " ".join(seg.text.strip() for seg in segmentos).strip()
            return {
                "disponivel": True,
                "modelo": f"faster-whisper-{tamanho}-int8",
                "texto": texto,
                "idioma": getattr(info, "language", idioma or "pt"),
                "prob_idioma": round(float(getattr(info, "language_probability", 0.0)), 3),
                "tempo_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as exc:
            return {
                "disponivel": False,
                "erro": str(exc)[:300],
                "texto": "",
                "idioma": None,
                "tempo_ms": round((time.perf_counter() - t0) * 1000, 1),
            }


def avaliar_com_stt(caminho_audio: Path, texto_esperado: str, tamanho: str = "tiny") -> dict[str, Any]:
    res = transcrever_arquivo(caminho_audio, idioma="pt", tamanho=tamanho)
    if not res.get("disponivel"):
        return res
    comp = comparar_texto_stt(texto_esperado, res.get("texto", ""))
    return {**res, **comp}
