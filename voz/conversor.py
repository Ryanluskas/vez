"""Conversão de áudio WAV para OGG Opus compatível com WhatsApp PTT."""

from __future__ import annotations

import subprocess
from pathlib import Path


def obter_ffmpeg() -> str | None:
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def converter_para_ogg_opus(caminho_wav: Path, caminho_ogg: Path | None = None, bitrate: str = "64k") -> Path:
    ffmpeg = obter_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("ffmpeg (imageio-ffmpeg) não encontrado no ambiente Python de voz.")

    destino = caminho_ogg or caminho_wav.with_suffix(".ogg")
    destino.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(caminho_wav),
        "-c:a",
        "libopus",
        "-b:a",
        bitrate,
        "-ar",
        "48000",
        "-ac",
        "1",
        "-application",
        "audio",
        "-vbr",
        "on",
        str(destino),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if res.returncode != 0 or not destino.exists():
        raise RuntimeError(f"Falha ao converter para OGG Opus: {(res.stderr or res.stdout)[-400:]}")
    return destino
