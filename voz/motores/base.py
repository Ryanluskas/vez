"""Interface abstrata dos motores de síntese de voz do Vez Voice Studio."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

import numpy as np


@dataclass
class ResultadoSintese:
    audio: np.ndarray
    sample_rate: int
    tempo_geracao_ms: float
    duracao_seg: float
    ram_antes_mb: float
    ram_pico_mb: float
    ram_depois_mb: float
    parametros_usados: dict[str, Any] = field(default_factory=dict)
    aviso: str | None = None


class MotorVozBase(ABC):
    id_motor: str = ""
    nome: str = ""
    licenca_codigo: str = ""
    licenca_pesos: str = ""
    uso_comercial: str = "permitido"
    requer_gpu: bool = False
    precisa_referencia: bool = False

    def __init__(self) -> None:
        self.carregado: bool = False

    @abstractmethod
    def parametros_suportados(self) -> list[dict[str, Any]]:
        """Retorna apenas os parâmetros realmente suportados pelo motor."""

    @abstractmethod
    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        """Retorna as vozes/perfis masculinos pt-BR suportados."""

    @abstractmethod
    def disponivel(self) -> tuple[bool, str]:
        """Informa se dependências e pesos estão presentes e compatíveis."""

    @abstractmethod
    def carregar(self) -> None:
        """Carrega os pesos sob demanda."""

    @abstractmethod
    def descarregar(self) -> None:
        """Libera memória RAM/VRAM imediatamente."""

    @abstractmethod
    def sintetizar(
        self,
        texto: str,
        voz: str,
        velocidade: float = 1.0,
        expressividade: float | None = None,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        """Gera áudio mono float32 (-1..1) e métricas reais."""
