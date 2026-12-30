"""Adaptador Kokoro-82M (Apache 2.0, ONNX CPU, vozes pt-BR + blends vetoriais originais)."""

from __future__ import annotations

import gc
import time
from typing import Any

import numpy as np

from config import DIR_MODELOS, memoria_processo_mb
from motores.base import MotorVozBase, ResultadoSintese
from normalizador_ptbr import normalizar_texto_ptbr

_PASTA_KOKORO = DIR_MODELOS / "kokoro"
_ARQ_MODELO = _PASTA_KOKORO / "kokoro-v1.0.onnx"
_ARQ_VOZES = _PASTA_KOKORO / "voices-v1.0.bin"

_VOZES_KOKORO = [
    {"id": "pm_alex", "nome": "Kokoro pm_alex — Masculina pt-BR", "genero": "masculino", "descricao": "Voz nativa pt-BR masculina, firme e equilibrada."},
    {"id": "pm_santa", "nome": "Kokoro pm_santa — Grave pt-BR", "genero": "masculino", "descricao": "Voz nativa pt-BR mais grave e pausada."},
    {"id": "blend_jovem_descontraido", "nome": "Blend Original — Jovem Descontraído", "genero": "masculino", "descricao": "Mistura SLERP 78% pm_alex + 22% pm_santa (sintética original)."},
    {"id": "blend_simpatico", "nome": "Blend Original — Simpático", "genero": "masculino", "descricao": "Mistura SLERP 60% pm_alex + 40% pm_santa (sintética original)."},
    {"id": "blend_casual_regional", "nome": "Blend Original — Médio-Grave Casual", "genero": "masculino", "descricao": "Mistura SLERP 42% pm_alex + 58% pm_santa (sintética original)."},
]

_PESOS_BLEND = {
    "blend_jovem_descontraido": ("pm_alex", "pm_santa", 0.78),
    "blend_simpatico": ("pm_alex", "pm_santa", 0.60),
    "blend_casual_regional": ("pm_alex", "pm_santa", 0.42),
}


def _slerp(v1: np.ndarray, v2: np.ndarray, alpha: float) -> np.ndarray:
    """Interpolação esférica mantendo norma média dos vetores de estilo."""
    a = v1.astype(np.float32)
    b = v2.astype(np.float32)
    mistura = alpha * a + (1.0 - alpha) * b
    norma_alvo = alpha * float(np.linalg.norm(a)) + (1.0 - alpha) * float(np.linalg.norm(b))
    norma_atual = float(np.linalg.norm(mistura))
    if norma_atual > 1e-6 and norma_alvo > 1e-6:
        mistura = mistura * (norma_alvo / norma_atual)
    return mistura.astype(np.float32)


class KokoroMotor(MotorVozBase):
    id_motor = "kokoro"
    nome = "Kokoro-82M (ONNX CPU · Apache 2.0)"
    licenca_codigo = "Apache-2.0"
    licenca_pesos = "Apache-2.0"
    uso_comercial = "permitido"
    requer_gpu = False
    precisa_referencia = False

    def __init__(self) -> None:
        super().__init__()
        self._kokoro = None
        self._blends: dict[str, np.ndarray] = {}

    def parametros_suportados(self) -> list[dict[str, Any]]:
        return [
            {"nome": "velocidade", "rotulo": "Velocidade", "min": 0.75, "max": 1.30, "passo": 0.02, "padrao": 1.02},
        ]

    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        return list(_VOZES_KOKORO)

    def disponivel(self) -> tuple[bool, str]:
        try:
            import kokoro_onnx  # noqa: F401
        except Exception as exc:
            return False, f"Pacote kokoro-onnx ausente: {exc}"
        if not _ARQ_MODELO.exists() or not _ARQ_VOZES.exists():
            return False, "Arquivos kokoro-v1.0.onnx ou voices-v1.0.bin ausentes em voz/modelos/kokoro."
        return True, "Pronto para inferência local em CPU (Apache 2.0)."

    def carregar(self) -> None:
        if self.carregado and self._kokoro is not None:
            return
        from kokoro_onnx import Kokoro

        self._kokoro = Kokoro(str(_ARQ_MODELO), str(_ARQ_VOZES))
        self._blends = {}
        try:
            with np.load(str(_ARQ_VOZES)) as vozes:
                if "pm_alex" in vozes and "pm_santa" in vozes:
                    v_alex = vozes["pm_alex"]
                    v_santa = vozes["pm_santa"]
                    for nome_b, (_a, _b, alpha) in _PESOS_BLEND.items():
                        self._blends[nome_b] = _slerp(v_alex, v_santa, alpha)
        except Exception:
            self._blends = {}
        self.carregado = True

    def descarregar(self) -> None:
        self._blends.clear()
        self._kokoro = None
        self.carregado = False
        gc.collect()

    def sintetizar(
        self,
        texto: str,
        voz: str = "pm_alex",
        velocidade: float = 1.02,
        expressividade: float | None = None,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        ram_antes = memoria_processo_mb()
        if not self.carregado:
            self.carregar()

        texto_proc = normalizar_texto_ptbr(texto)
        speed = max(0.75, min(1.30, float(velocidade)))
        if voz in self._blends:
            voz_param: Any = self._blends[voz]
            voz_nome = voz
        elif voz in {"pm_alex", "pm_santa"}:
            voz_param = voz
            voz_nome = voz
        else:
            voz_param = "pm_alex"
            voz_nome = "pm_alex"

        t0 = time.perf_counter()
        samples, sr = self._kokoro.create(
            texto_proc,
            voice=voz_param,
            speed=speed,
            lang="pt-br",
            sentence_pause=0.22,
            clause_pause=0.10,
        )
        tempo_ms = round((time.perf_counter() - t0) * 1000, 1)
        ram_pico = max(ram_antes, memoria_processo_mb())

        audio = np.asarray(samples, dtype=np.float32).squeeze()
        pico = float(np.max(np.abs(audio))) if audio.size else 0.0
        if pico > 0.99:
            audio = audio * (0.95 / pico)
        sr_int = int(sr)
        duracao = round(float(audio.size) / float(sr_int), 2) if sr_int > 0 else 0.0

        return ResultadoSintese(
            audio=audio,
            sample_rate=sr_int,
            tempo_geracao_ms=tempo_ms,
            duracao_seg=duracao,
            ram_antes_mb=ram_antes,
            ram_pico_mb=ram_pico,
            ram_depois_mb=memoria_processo_mb(),
            parametros_usados={
                "voz": voz_nome,
                "velocidade": speed,
                "lang": "pt-br",
                "blend": voz_nome in _PESOS_BLEND,
            },
        )
