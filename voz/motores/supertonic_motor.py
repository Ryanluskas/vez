"""Adaptador Supertonic-3 (ONNX CPU, pt-BR nativo, 5 vozes masculinas originais)."""

from __future__ import annotations

import gc
import time
from typing import Any

import numpy as np

from config import DIR_MODELOS, memoria_processo_mb
from motores.base import MotorVozBase, ResultadoSintese
from normalizador_ptbr import normalizar_texto_ptbr

_PASTA_SUPERTONIC = DIR_MODELOS / "supertonic"

_VOZES_SUPERTONIC = [
    {"id": "M1", "nome": "Supertonic M1 — Jovem e leve", "genero": "masculino", "descricao": "Timbre médio natural, ritmo ágil."},
    {"id": "M2", "nome": "Supertonic M2 — Confiante", "genero": "masculino", "descricao": "Dicção firme e clara para simulações."},
    {"id": "M3", "nome": "Supertonic M3 — Grave e calmo", "genero": "masculino", "descricao": "Timbre mais encorpado e tranquilo."},
    {"id": "M4", "nome": "Supertonic M4 — Comunicativo", "genero": "masculino", "descricao": "Expressivo e cordial para orientações."},
    {"id": "M5", "nome": "Supertonic M5 — Casual", "genero": "masculino", "descricao": "Cadência relaxada de conversa."},
]


class SupertonicMotor(MotorVozBase):
    id_motor = "supertonic"
    nome = "Supertonic-3 (ONNX CPU)"
    licenca_codigo = "MIT"
    licenca_pesos = "OpenRAIL-M"
    uso_comercial = "permitido_com_clausulas"
    requer_gpu = False
    precisa_referencia = False

    def __init__(self) -> None:
        super().__init__()
        self._tts = None
        self._estilos: dict[str, Any] = {}

    def parametros_suportados(self) -> list[dict[str, Any]]:
        return [
            {"nome": "velocidade", "rotulo": "Velocidade", "min": 0.80, "max": 1.30, "passo": 0.02, "padrao": 1.03},
            {"nome": "expressividade", "rotulo": "Expressividade (passos de difusão)", "min": 0.20, "max": 1.00, "passo": 0.05, "padrao": 0.65},
        ]

    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        return list(_VOZES_SUPERTONIC)

    def disponivel(self) -> tuple[bool, str]:
        try:
            import supertonic  # noqa: F401
        except Exception as exc:
            return False, f"Pacote supertonic ausente: {exc}"
        if not _PASTA_SUPERTONIC.exists() or not any(_PASTA_SUPERTONIC.rglob("*.onnx")):
            return False, "Pesos Supertonic-3 ainda não baixados em voz/modelos/supertonic."
        return True, "Pronto para inferência local em CPU (ONNX)."

    def carregar(self) -> None:
        if self.carregado and self._tts is not None:
            return
        from supertonic import TTS

        self._tts = TTS(
            model="supertonic-3",
            model_dir=str(_PASTA_SUPERTONIC),
            auto_download=False,
            intra_op_num_threads=2,
            inter_op_num_threads=1,
        )
        self._estilos = {}
        self.carregado = True

    def descarregar(self) -> None:
        self._estilos.clear()
        self._tts = None
        self.carregado = False
        gc.collect()

    def _obter_estilo(self, voz: str) -> Any:
        chave = voz if voz in {"M1", "M2", "M3", "M4", "M5"} else "M1"
        if chave not in self._estilos:
            self._estilos[chave] = self._tts.get_voice_style(chave)
        return self._estilos[chave]

    def sintetizar(
        self,
        texto: str,
        voz: str = "M1",
        velocidade: float = 1.03,
        expressividade: float | None = 0.65,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        ram_antes = memoria_processo_mb()
        if not self.carregado:
            self.carregar()

        texto_proc = normalizar_texto_ptbr(texto)
        exp = 0.65 if expressividade is None else max(0.2, min(1.0, float(expressividade)))
        # Mapeia expressividade (0.2..1.0) -> total_steps (4..12) no Supertonic-3
        total_steps = max(4, min(12, int(round(4 + exp * 8))))
        speed = max(0.8, min(1.3, float(velocidade)))
        estilo = self._obter_estilo(voz)

        t0 = time.perf_counter()
        wav, _dur = self._tts.synthesize(
            texto_proc,
            voice_style=estilo,
            total_steps=total_steps,
            speed=speed,
            silence_duration=0.22,
            lang="pt",
        )
        tempo_ms = round((time.perf_counter() - t0) * 1000, 1)
        ram_pico = max(ram_antes, memoria_processo_mb())

        audio = np.asarray(wav, dtype=np.float32).squeeze()
        if audio.ndim > 1:
            audio = audio[0]
        pico = float(np.max(np.abs(audio))) if audio.size else 0.0
        if pico > 0.99:
            audio = audio * (0.95 / pico)

        sr = int(getattr(self._tts, "sample_rate", 44100))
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
                "voz": voz if voz in {"M1", "M2", "M3", "M4", "M5"} else "M1",
                "velocidade": speed,
                "expressividade": exp,
                "total_steps": total_steps,
                "lang": "pt",
            },
        )
