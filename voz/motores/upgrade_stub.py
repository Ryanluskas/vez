"""Adaptadores arquiteturais prontos para upgrade (Ryzen 7 5700X + GPU dedicada)."""

from __future__ import annotations

from typing import Any

from config import detectar_hardware
from motores.base import MotorVozBase, ResultadoSintese


class _MotorUpgradeBase(MotorVozBase):
    vram_minima_mb: int = 4000
    descricao_upgrade: str = ""

    def parametros_suportados(self) -> list[dict[str, Any]]:
        return [
            {"nome": "velocidade", "rotulo": "Velocidade", "min": 0.75, "max": 1.35, "passo": 0.05, "padrao": 1.0},
            {"nome": "expressividade", "rotulo": "Expressividade", "min": 0.2, "max": 1.0, "passo": 0.05, "padrao": 0.6},
            {"nome": "temperatura", "rotulo": "Temperatura", "min": 0.2, "max": 1.1, "passo": 0.05, "padrao": 0.7},
        ]

    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        return [
            {
                "id": f"{self.id_motor}_default",
                "nome": f"{self.nome} (pós-upgrade)",
                "genero": "masculino",
                "descricao": self.descricao_upgrade,
            }
        ]

    def disponivel(self) -> tuple[bool, str]:
        hw = detectar_hardware()
        if not hw["cuda_disponivel"]:
            return (
                False,
                f"Requer GPU dedicada (>= {self.vram_minima_mb // 1000} GB VRAM). "
                f"Hardware atual: CPU sem CUDA ({hw['perfil_hardware']}).",
            )
        if hw["vram_mb"] < self.vram_minima_mb:
            return (
                False,
                f"VRAM insuficiente ({hw['vram_mb']} MB < {self.vram_minima_mb} MB requeridos).",
            )
        return (False, "Hardware compatível detectado; instale os pesos do módulo de upgrade.")

    def carregar(self) -> None:
        ok, motivo = self.disponivel()
        if not ok:
            raise RuntimeError(motivo)

    def descarregar(self) -> None:
        self.carregado = False

    def sintetizar(
        self,
        texto: str,
        voz: str,
        velocidade: float = 1.0,
        expressividade: float | None = None,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        raise RuntimeError(self.disponivel()[1])


class ChatterboxPtBrMotor(_MotorUpgradeBase):
    id_motor = "chatterbox_pt_br"
    nome = "Chatterbox Multilingual pt-BR"
    licenca_codigo = "MIT"
    licenca_pesos = "MIT"
    uso_comercial = "permitido"
    requer_gpu = True
    precisa_referencia = True
    vram_minima_mb = 6000
    descricao_upgrade = "0.5B Llama com fine-tune pt-BR (ResembleAI). Ideal pós-upgrade com RTX 3060/4060+."


class Qwen3TTSMotor(_MotorUpgradeBase):
    id_motor = "qwen3_tts"
    nome = "Qwen3-TTS 0.6B (CustomVoice/VoiceDesign)"
    licenca_codigo = "Apache-2.0"
    licenca_pesos = "Apache-2.0"
    uso_comercial = "permitido"
    requer_gpu = True
    precisa_referencia = False
    vram_minima_mb = 4000
    descricao_upgrade = "Voz original por descrição textual (VoiceDesign) em pt-BR sem referência."


class CosyVoiceMotor(_MotorUpgradeBase):
    id_motor = "cosyvoice"
    nome = "CosyVoice (FunAudioLLM)"
    licenca_codigo = "Apache-2.0"
    licenca_pesos = "Apache-2.0"
    uso_comercial = "permitido"
    requer_gpu = True
    precisa_referencia = True
    vram_minima_mb = 6000
    descricao_upgrade = "Alta expressividade multilíngue Apache 2.0 para GPU dedicada."
