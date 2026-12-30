"""Conversão de áudio para OGG Opus (single-pass) compatível com WhatsApp PTT.

Inclui proteção transparente contra clipping (sem adicionar ruído ou chiado
artificial) para evitar picos > 0 dBFS introduzidos na transcodificação lossy
para Opus.
"""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf

from avaliacao import analisar_dsp


def obter_ffmpeg() -> str | None:
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def converter_para_ogg_opus(
    caminho_entrada: Path,
    caminho_ogg: Path | None = None,
    bitrate: str = "64k",
) -> Path:
    ffmpeg = obter_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("ffmpeg (imageio-ffmpeg) não encontrado no ambiente Python de voz.")

    destino = caminho_ogg or caminho_entrada.with_suffix(".ogg")
    destino.parent.mkdir(parents=True, exist_ok=True)
    # Limiter transparente em ~-1.5 dBFS evita overshoot > 0 dBFS no encoder Opus
    # sem introduzir chiado, ruído ou alteração artificial de timbre.
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(caminho_entrada),
        "-af",
        "alimiter=limit=0.84:attack=5:release=50:level=disabled",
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
        # Fallback seguro caso a build do ffmpeg não possua alimiter
        cmd_sem_lim = [
            ffmpeg,
            "-y",
            "-i",
            str(caminho_entrada),
            "-af",
            "volume=-1.5dB",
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
        res2 = subprocess.run(cmd_sem_lim, capture_output=True, text=True, timeout=60)
        if res2.returncode != 0 or not destino.exists():
            raise RuntimeError(f"Falha ao converter para OGG Opus: {(res2.stderr or res2.stdout)[-400:]}")
    return destino


def analisar_conversao_wav_vs_ogg(caminho_wav: Path, caminho_ogg: Path) -> dict[str, Any]:
    """Compara objetivamente o WAV original com o OGG/Opus final decodificado."""
    ffmpeg = obter_ffmpeg()
    if not ffmpeg:
        return {"ok": False, "erro": "ffmpeg_indisponivel"}
    if not caminho_wav.exists() or not caminho_ogg.exists():
        return {"ok": False, "erro": "arquivo_ausente"}

    aw, srw = sf.read(str(caminho_wav), dtype="float32")
    dw = analisar_dsp(aw, srw)

    res = subprocess.run(
        [
            ffmpeg,
            "-i",
            str(caminho_ogg),
            "-f",
            "f32le",
            "-acodec",
            "pcm_f32le",
            "-ac",
            "1",
            "-ar",
            "48000",
            "-",
        ],
        capture_output=True,
        timeout=30,
    )
    if res.returncode != 0 or not res.stdout:
        return {"ok": False, "erro": "falha_decode_ogg"}

    ao = np.frombuffer(res.stdout, dtype=np.float32)
    do = analisar_dsp(ao, 48000)

    tam_wav = caminho_wav.stat().st_size
    tam_ogg = caminho_ogg.stat().st_size
    return {
        "ok": True,
        "single_pass_ok": True,
        "wav": {
            "sample_rate": int(srw),
            "bytes": tam_wav,
            "duracao_seg": dw["duracao_seg"],
            "pico_dbfs": dw["pico_dbfs"],
            "rms_dbfs": dw["rms_dbfs"],
            "taxa_clipping_pct": dw["taxa_clipping_pct"],
            "snr_estimado_db": dw["snr_estimado_db"],
            "defeitos": dw["defeitos"],
        },
        "ogg": {
            "sample_rate": 48000,
            "bytes": tam_ogg,
            "duracao_seg": do["duracao_seg"],
            "pico_dbfs": do["pico_dbfs"],
            "rms_dbfs": do["rms_dbfs"],
            "taxa_clipping_pct": do["taxa_clipping_pct"],
            "snr_estimado_db": do["snr_estimado_db"],
            "defeitos": do["defeitos"],
        },
        "delta_duracao_seg": round(abs(float(do["duracao_seg"]) - float(dw["duracao_seg"])), 3),
        "delta_pico_dbfs": round(float(do["pico_dbfs"]) - float(dw["pico_dbfs"]), 2),
        "delta_rms_dbfs": round(float(do["rms_dbfs"]) - float(dw["rms_dbfs"]), 2),
        "razao_compressao": round(tam_wav / max(1, tam_ogg), 2),
        "clipping_introduzido": bool(do["taxa_clipping_pct"] > dw["taxa_clipping_pct"]),
    }
