"""Adaptador Piper pt-BR via Sherpa-ONNX (runtime Apache 2.0, CPU leve ~60 MB)."""

from __future__ import annotations

import gc
import time
from pathlib import Path
from typing import Any

import numpy as np

from config import DIR_MODELOS, memoria_processo_mb
from motores.base import MotorVozBase, ResultadoSintese
from normalizador_ptbr import normalizar_texto_ptbr

_PASTA_PIPER = DIR_MODELOS / "piper"

_VOZES_PIPER = [
    {"id": "pt_BR-cadu-medium", "nome": "Piper Cadu (pt-BR Medium)", "genero": "masculino", "descricao": "Masculina jovem-adulta, clara e direta (22.05 kHz)."},
    {"id": "pt_BR-faber-medium", "nome": "Piper Faber (pt-BR Medium)", "genero": "masculino", "descricao": "Masculina firme e articulada (22.05 kHz)."},
    {"id": "pt_BR-jeff-medium", "nome": "Piper Jeff (pt-BR Medium)", "genero": "masculino", "descricao": "Masculina mais grave e calma (22.05 kHz)."},
]


def _arquivos_voz(voz_id: str) -> tuple[Path | None, Path | None, Path | None]:
    pasta = _PASTA_PIPER / f"vits-piper-{voz_id}"
    if not pasta.exists():
        return None, None, None
    onnx_files = list(pasta.glob("*.onnx"))
    tokens = pasta / "tokens.txt"
    data_dir = pasta / "espeak-ng-data"
    if not data_dir.exists():
        try:
            import espeakng_loader

            data_dir = Path(espeakng_loader.get_data_path())
        except Exception:
            data_dir = None
    return (onnx_files[0] if onnx_files else None), (tokens if tokens.exists() else None), data_dir


class PiperSherpaMotor(MotorVozBase):
    id_motor = "piper_sherpa"
    nome = "Piper pt-BR via Sherpa-ONNX"
    licenca_codigo = "Apache-2.0"
    licenca_pesos = "CC0 (MODEL_CARD verificado)"
    uso_comercial = "permitido"
    requer_gpu = False
    precisa_referencia = False

    def __init__(self) -> None:
        super().__init__()
        self._tts = None
        self._voz_carregada: str | None = None
        self._phonemizer = None

    def _obter_phonemizer(self):
        if self._phonemizer is not None:
            return self._phonemizer
        import espeakng_loader
        from phonemizer.backend import EspeakBackend
        from phonemizer.backend.espeak.wrapper import EspeakWrapper

        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        self._phonemizer = EspeakBackend("pt-br", preserve_punctuation=True, with_stress=True)
        return self._phonemizer

    def parametros_suportados(self) -> list[dict[str, Any]]:
        return [
            {"nome": "velocidade", "rotulo": "Velocidade", "min": 0.75, "max": 1.35, "passo": 0.02, "padrao": 1.02},
            {"nome": "expressividade", "rotulo": "Expressividade (noise_scale)", "min": 0.30, "max": 0.90, "passo": 0.05, "padrao": 0.50},
        ]

    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        return list(_VOZES_PIPER)

    def disponivel(self) -> tuple[bool, str]:
        try:
            import sherpa_onnx  # noqa: F401
        except Exception as exc:
            return False, f"Pacote sherpa-onnx ausente: {exc}"
        for v in _VOZES_PIPER:
            onnx_p, tok_p, data_p = _arquivos_voz(v["id"])
            if onnx_p and tok_p and data_p:
                return True, "Pronto para inferência ultra-leve em CPU (Sherpa-ONNX)."
        return False, "Nenhuma voz Piper pt-BR encontrada em voz/modelos/piper."

    def carregar(self, voz: str = "pt_BR-cadu-medium", noise_scale: float = 0.667) -> None:
        import sherpa_onnx

        voz_id = voz if any(v["id"] == voz for v in _VOZES_PIPER) else "pt_BR-cadu-medium"
        if self.carregado and self._tts is not None and self._voz_carregada == f"{voz_id}:{noise_scale:.2f}":
            return

        onnx_p, tok_p, data_p = _arquivos_voz(voz_id)
        if not onnx_p or not tok_p or not data_p:
            raise RuntimeError(f"Arquivos da voz Piper '{voz_id}' não encontrados.")

        self.descarregar()
        cfg = sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                    model=str(onnx_p),
                    tokens=str(tok_p),
                    data_dir=str(data_p),
                    noise_scale=float(noise_scale),
                    noise_scale_w=0.333,
                ),
                provider="cpu",
                num_threads=2,
            )
        )
        self._tts = sherpa_onnx.OfflineTts(cfg)
        self._voz_carregada = f"{voz_id}:{noise_scale:.2f}"
        self.carregado = True

    def descarregar(self) -> None:
        self._tts = None
        self._voz_carregada = None
        self.carregado = False
        gc.collect()

    def sintetizar(
        self,
        texto: str,
        voz: str = "pt_BR-cadu-medium",
        velocidade: float = 1.02,
        expressividade: float | None = 0.67,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        ram_antes = memoria_processo_mb()
        exp = 0.50 if expressividade is None else max(0.30, min(0.90, float(expressividade)))
        speed = max(0.75, min(1.35, float(velocidade)))
        self.carregar(voz=voz, noise_scale=exp)

        texto_proc = normalizar_texto_ptbr(texto)
        import sherpa_onnx

        backend = self._obter_phonemizer()
        fonemas = backend.phonemize([texto_proc])[0].strip()
        if not fonemas:
            raise RuntimeError("Falha ao converter texto em fonemas pt-BR.")

        gen = sherpa_onnx.GenerationConfig()
        gen.sid = 0
        gen.speed = speed
        gen.phoneme_codepoints = [[ord(c) for c in fonemas]]

        t0 = time.perf_counter()
        audio_obj = self._tts.generate("", gen)
        tempo_ms = round((time.perf_counter() - t0) * 1000, 1)
        ram_pico = max(ram_antes, memoria_processo_mb())

        audio = np.asarray(audio_obj.samples, dtype=np.float32).squeeze()
        pico = float(np.max(np.abs(audio))) if audio.size else 0.0
        if pico > 0.99:
            audio = audio * (0.95 / pico)
        sr = int(audio_obj.sample_rate)
        duracao = round(float(audio.size) / float(sr), 2) if sr > 0 else 0.0

        return ResultadoSintese(
            audio=audio,
            sample_rate=sr,
            tempo_geracao_ms=tempo_ms,
            duracao_seg=duracao,
            ram_antes_mb=ram_antes,
            ram_pico_mb=ram_pico,
            ram_depois_mb=memoria_processo_mb(),
            parametros_usados={
                "voz": self._voz_carregada.split(":")[0] if self._voz_carregada else voz,
                "velocidade": speed,
                "expressividade": round(exp, 2),
                "noise_scale": round(exp, 2),
            },
        )
