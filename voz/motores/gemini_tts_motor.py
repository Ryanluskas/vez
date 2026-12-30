"""Adaptador Gemini 3.8 Flash TTS (Voice Design Goiano — voz oficial do Vez)."""

from __future__ import annotations

import base64
import io
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path
import re
from typing import Any

import numpy as np
import soundfile as sf

from config import RAIZ_VOZ, memoria_processo_mb
from motores.base import MotorVozBase, ResultadoSintese

_ENV_MOTOR = RAIZ_VOZ.parent / "motor" / ".env"
_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
_API_REVISION = "2026-05-20"
_MODELOS_TENTATIVA = ("gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts")

_ESTILO_PREBUILT_CURTO = "casual, friendly Brazilian Portuguese"


def _limpar_texto_gemini_tts(texto: str) -> str:
    """Preserva PT-BR natural (não soletra siglas nem troca WhatsApp por 'Uátis Ápi')."""
    t = str(texto or "").strip()
    t = re.sub(r"\bRyan\b", "Rían", t, flags=re.IGNORECASE)
    t = re.sub(r"\bCapitalCred\b", "Capital Cred", t, flags=re.IGNORECASE)
    t = re.sub(r":\)+", "", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return t


def _carregar_env_motor() -> None:
    try:
        from dotenv import load_dotenv

        if _ENV_MOTOR.exists():
            load_dotenv(_ENV_MOTOR, override=False)
    except Exception:
        pass


def _obter_chave_gemini() -> str:
    _carregar_env_motor()
    return (os.environ.get("GEMINI_API_KEY") or "").strip()


def _obter_voz_oficial() -> str:
    _carregar_env_motor()
    return (os.environ.get("GEMINI_TTS_VOICE_ID") or "voice_5e26whak38o9").strip()


def _montar_estilo(velocidade: float, expressividade: float, voz_id: str) -> str | None:
    """Segue a doc oficial do Gemini 3.8 TTS:
    - Vozes desenhadas/replicadas (voice_...) em ritmo normal: OMITIR style (evita drift e voz robótica).
    - Prebuilt/Extended Library: style curtíssimo em inglês (ou None quando expressividade baixa).
    """
    eh_custom = str(voz_id or "").startswith("voice_")
    if velocidade <= 0.92:
        return "speaking slightly slower" if eh_custom else f"{_ESTILO_PREBUILT_CURTO}, speaking slightly slower"
    if velocidade >= 1.08:
        return "speaking slightly faster" if eh_custom else f"{_ESTILO_PREBUILT_CURTO}, speaking slightly faster"
    if eh_custom:
        return None
    return _ESTILO_PREBUILT_CURTO


def _sanitizar_erro(msg: str) -> str:
    import re

    return re.sub(r"AIzaSy[A-Za-z0-9_-]+", "[REDACT]", str(msg or ""))[:260]


class GeminiTTSMotor(MotorVozBase):
    id_motor = "gemini_tts"
    nome = "Gemini 3.8 Flash TTS (Voice Design Goiano)"
    licenca_codigo = "API Google Gemini"
    licenca_pesos = "Termos Gemini API (Paid Tier p/ produção)"
    uso_comercial = "permitido_paid_tier"
    requer_gpu = False
    precisa_referencia = False

    def __init__(self) -> None:
        super().__init__()
        self.carregado = True

    def parametros_suportados(self) -> list[dict[str, Any]]:
        return [
            {"nome": "velocidade", "rotulo": "Velocidade (direção de ritmo)", "min": 0.80, "max": 1.25, "passo": 0.05, "padrao": 1.0},
            {"nome": "expressividade", "rotulo": "Expressividade (direção de tom)", "min": 0.20, "max": 1.00, "passo": 0.05, "padrao": 0.72},
        ]

    def vozes_disponiveis(self) -> list[dict[str, Any]]:
        voz_oficial = _obter_voz_oficial()
        lista = [
            {
                "id": voz_oficial,
                "nome": "Voz Principal Configurada (GEMINI_TTS_VOICE_ID)",
                "genero": "masculino",
                "descricao": "Voz ativa configurada em motor/.env.",
            },
            {
                "id": "voice_5e26whak38o9",
                "nome": "Ryan CapitalCred Natural PT-BR (Voice Design v2)",
                "genero": "masculino",
                "descricao": "Persona jovem brasileira criada sem instruções de estilo conflitantes.",
            },
            {
                "id": "pt-br-podcaster-5",
                "nome": "PT-BR Podcaster 5 (Extended Voice Library)",
                "genero": "masculino",
                "descricao": "Voz masculina nativa pt-BR de conversa espontânea.",
            },
            {
                "id": "pt-br-podcaster-1",
                "nome": "PT-BR Podcaster 1 (Extended Voice Library)",
                "genero": "masculino",
                "descricao": "Voz masculina nativa pt-BR de conversa natural.",
            },
            {
                "id": "pt-br-podcaster-10",
                "nome": "PT-BR Podcaster 10 (Extended Voice Library)",
                "genero": "masculino",
                "descricao": "Voz masculina nativa pt-BR casual.",
            },
            {
                "id": "voice_jfk4m819bdln",
                "nome": "Vez Goiano Jovem (Voice Design v1)",
                "genero": "masculino",
                "descricao": "Persona Voice Design inicial.",
            },
            {"id": "Fenrir", "nome": "Gemini Fenrir — Jovem/médio-grave", "genero": "masculino", "descricao": "Voz nativa masculina firme e simpática."},
            {"id": "Puck", "nome": "Gemini Puck — Leve e comunicativo", "genero": "masculino", "descricao": "Voz nativa masculina descontraída."},
            {"id": "Orus", "nome": "Gemini Orus — Firme e direto", "genero": "masculino", "descricao": "Voz nativa masculina segura."},
            {"id": "Charon", "nome": "Gemini Charon — Grave e calmo", "genero": "masculino", "descricao": "Voz nativa masculina mais grave e serena."},
        ]
        vistos = set()
        return [v for v in lista if not (v["id"] in vistos or vistos.add(v["id"]))]

    def disponivel(self) -> tuple[bool, str]:
        if not _obter_chave_gemini():
            return False, "GEMINI_API_KEY não configurada em motor/.env."
        return True, "Pronto via Gemini 3.8 Flash TTS (Voice Design Goiano oficial). Use Paid Tier em produção."

    def carregar(self) -> None:
        self.carregado = True

    def descarregar(self) -> None:
        # Motor em nuvem não ocupa RAM de modelo local.
        self.carregado = True

    def sintetizar(
        self,
        texto: str,
        voz: str | None = None,
        velocidade: float = 1.0,
        expressividade: float | None = 0.72,
        temperatura: float | None = None,
        seed: int | None = None,
    ) -> ResultadoSintese:
        chave = _obter_chave_gemini()
        if not chave:
            raise RuntimeError("GEMINI_API_KEY não configurada em motor/.env.")

        voz_final = (voz or _obter_voz_oficial()).strip()
        exp = 0.72 if expressividade is None else max(0.20, min(1.00, float(expressividade)))
        vel = max(0.80, min(1.25, float(velocidade)))
        style = _montar_estilo(vel, exp, voz_final)
        texto_proc = _limpar_texto_gemini_tts(texto)

        ram_antes = memoria_processo_mb()
        t0 = time.perf_counter()
        ultimo_erro = "falha_desconhecida"
        modelo_usado = _MODELOS_TENTATIVA[0]

        for modelo in _MODELOS_TENTATIVA:
            bloco_texto: dict[str, Any] = {
                "type": "text",
                "text": texto_proc,
            }
            if style:
                bloco_texto["annotations"] = [
                    {
                        "type": "speech_metadata",
                        "style": style,
                    }
                ]
            payload = {
                "model": modelo,
                "input": [
                    {
                        "type": "user_input",
                        "content": [bloco_texto],
                    }
                ],
                "response_format": {"type": "audio"},
                "generation_config": {
                    "speech_config": [{"voice": voz_final}],
                },
            }
            req = urllib.request.Request(
                _ENDPOINT,
                data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": chave,
                    "Api-Revision": _API_REVISION,
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    dados = json.loads(resp.read().decode("utf-8"))
                audios = [
                    c
                    for s in (dados.get("steps") or [])
                    if s.get("type") == "model_output"
                    for c in (s.get("content") or [])
                    if c.get("type") == "audio" and c.get("data")
                ]
                if not audios:
                    ultimo_erro = f"{modelo}: resposta sem áudio"
                    continue

                ultimo = audios[-1]
                bruto = base64.b64decode(ultimo["data"])
                mime = str(ultimo.get("mime_type") or "audio/wav").lower()
                if "l16" in mime:
                    sr = 24000
                    audio = np.frombuffer(bruto, dtype=np.int16).astype(np.float32) / 32768.0
                else:
                    audio, sr = sf.read(io.BytesIO(bruto), dtype="float32")
                    audio = np.asarray(audio, dtype=np.float32)
                    if audio.ndim > 1:
                        audio = np.mean(audio, axis=1)

                modelo_usado = modelo
                tempo_ms = round((time.perf_counter() - t0) * 1000, 1)
                duracao = round(float(audio.size) / float(sr), 2) if sr > 0 else 0.0
                pico = float(np.max(np.abs(audio))) if audio.size else 0.0
                if pico > 0.99:
                    audio = audio * (0.95 / pico)

                return ResultadoSintese(
                    audio=audio,
                    sample_rate=int(sr),
                    tempo_geracao_ms=tempo_ms,
                    duracao_seg=duracao,
                    ram_antes_mb=ram_antes,
                    ram_pico_mb=max(ram_antes, memoria_processo_mb()),
                    ram_depois_mb=memoria_processo_mb(),
                    parametros_usados={
                        "modelo": modelo_usado,
                        "voz": voz_final,
                        "velocidade": vel,
                        "expressividade": exp,
                        "style": style,
                    },
                )
            except urllib.error.HTTPError as exc:
                corpo_err = exc.read().decode("utf-8", errors="replace")
                ultimo_erro = f"{modelo} HTTP {exc.code}: {_sanitizar_erro(corpo_err)}"
                if exc.code in (404, 429, 503):
                    continue
                raise RuntimeError(ultimo_erro) from exc
            except Exception as exc:
                ultimo_erro = f"{modelo}: {_sanitizar_erro(str(exc))}"
                continue

        raise RuntimeError(f"Gemini TTS indisponível: {ultimo_erro}")
