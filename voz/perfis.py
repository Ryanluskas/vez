"""5 perfis masculinos originais do Vez Voice Studio (sem clonar pessoas reais)."""

from __future__ import annotations

from typing import Any

# Cada perfil mapeia para os motores realmente compatíveis no hardware atual
# (Supertonic M1-M5, Kokoro-82M pm_alex/pm_santa/blends NumPy, Piper pt_BR cadu/faber/jeff)
# e também documenta o prompt ideal para pós-upgrade (Qwen3-TTS VoiceDesign / Chatterbox).
PERFIS_MASCULINOS: list[dict[str, Any]] = [
    {
        "id": "vez_goiano_oficial",
        "nome": "Vez Goiano Oficial (Aprovada)",
        "faixa_etaria": "21–24 anos",
        "timbre": "Médio-grave quente e espontâneo",
        "estilo": "Voz oficial aprovada pelo consultor (Opção 2 — Voice Design Goiano no Gemini 3.8 Flash TTS). Ritmo humano de áudio de WhatsApp.",
        "motor_preferencial": "gemini_tts",
        "mapeamentos": {
            "gemini_tts": {"voz": "voice_jfk4m819bdln", "velocidade": 1.0, "expressividade": 0.72},
            "supertonic": {"voz": "M1", "velocidade": 1.03, "expressividade": 0.70},
            "kokoro": {"voz": "pm_alex", "velocidade": 1.02},
            "piper_sherpa": {"voz": "pt_BR-cadu-medium", "velocidade": 1.02, "expressividade": 0.50},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira jovem adulta (22 anos) de Goiânia, leve sotaque goiano natural, "
            "ritmo espontâneo de áudio de WhatsApp, sem tom de locutor."
        ),
    },
    {
        "id": "jovem_descontraido",
        "nome": "Jovem e Descontraído",
        "faixa_etaria": "20–25 anos",
        "timbre": "Médio, leve e natural",
        "estilo": "Áudio espontâneo de WhatsApp, leve sorriso na fala, ritmo dinâmico.",
        "motor_preferencial": "supertonic",
        "mapeamentos": {
            "gemini_tts": {"voz": "Puck", "velocidade": 1.05, "expressividade": 0.80},
            "supertonic": {"voz": "M1", "velocidade": 1.04, "expressividade": 0.72},
            "kokoro": {"voz": "blend_jovem_descontraido", "velocidade": 1.05},
            "piper_sherpa": {"voz": "pt_BR-cadu-medium", "velocidade": 1.04, "expressividade": 0.72},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira jovem adulta (22 anos), timbre médio, simpático, "
            "ritmo natural de conversa de WhatsApp, sem tom de locutor."
        ),
    },
    {
        "id": "jovem_confiante",
        "nome": "Jovem e Confiante",
        "faixa_etaria": "22–26 anos",
        "timbre": "Médio-grave, firme sem ser rígido",
        "estilo": "Seguro e direto ao explicar simulações, mantendo proximidade.",
        "motor_preferencial": "kokoro",
        "mapeamentos": {
            "gemini_tts": {"voz": "Orus", "velocidade": 1.0, "expressividade": 0.65},
            "supertonic": {"voz": "M2", "velocidade": 1.0, "expressividade": 0.65},
            "kokoro": {"voz": "pm_alex", "velocidade": 1.02},
            "piper_sherpa": {"voz": "pt_BR-faber-medium", "velocidade": 1.02, "expressividade": 0.62},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira jovem adulta (24 anos), tom confiante e consultivo, "
            "dicção clara sem parecer comercial de TV."
        ),
    },
    {
        "id": "grave_tranquilo",
        "nome": "Grave e Tranquilo",
        "faixa_etaria": "24–30 anos",
        "timbre": "Grave suave, calmo e acolhedor",
        "estilo": "Ideal para responder dúvidas, objeções e clientes mais cautelosos.",
        "motor_preferencial": "kokoro",
        "mapeamentos": {
            "gemini_tts": {"voz": "Charon", "velocidade": 0.94, "expressividade": 0.45},
            "supertonic": {"voz": "M3", "velocidade": 0.96, "expressividade": 0.58},
            "kokoro": {"voz": "pm_santa", "velocidade": 0.98},
            "piper_sherpa": {"voz": "pt_BR-jeff-medium", "velocidade": 0.96, "expressividade": 0.55},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira levemente grave, tranquila e acolhedora, "
            "pausas naturais que passam segurança."
        ),
    },
    {
        "id": "simpatico_comunicativo",
        "nome": "Simpático e Comunicativo",
        "faixa_etaria": "20–25 anos",
        "timbre": "Médio, caloroso e expressivo",
        "estilo": "Próximo e prestativo para orientar documentação e pós-venda.",
        "motor_preferencial": "supertonic",
        "mapeamentos": {
            "gemini_tts": {"voz": "Fenrir", "velocidade": 1.02, "expressividade": 0.75},
            "supertonic": {"voz": "M4", "velocidade": 1.02, "expressividade": 0.78},
            "kokoro": {"voz": "blend_simpatico", "velocidade": 1.03},
            "piper_sherpa": {"voz": "pt_BR-cadu-medium", "velocidade": 1.0, "expressividade": 0.80},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira jovem, bem comunicativa e cordial, "
            "soando como um consultor atencioso mandando áudio rápido."
        ),
    },
    {
        "id": "casual_regional",
        "nome": "Casual com Leve Sotaque Regional",
        "faixa_etaria": "21–26 anos",
        "timbre": "Médio-grave, cadência relaxada",
        "estilo": (
            "Tentativa de aproximação prosódica casual (Centro-Oeste/goiano leve). "
            "Nota honesta: os motores locais em CPU atuais não oferecem controle explícito de sotaque goiano — "
            "o sotaque fino requer fine-tune ou referência licenciada no pós-upgrade (Chatterbox/Qwen3-TTS)."
        ),
        "motor_preferencial": "supertonic",
        "mapeamentos": {
            "gemini_tts": {"voz": "voice_jfk4m819bdln", "velocidade": 1.0, "expressividade": 0.78},
            "supertonic": {"voz": "M5", "velocidade": 0.98, "expressividade": 0.75},
            "kokoro": {"voz": "blend_casual_regional", "velocidade": 0.99},
            "piper_sherpa": {"voz": "pt_BR-jeff-medium", "velocidade": 0.98, "expressividade": 0.75},
        },
        "prompt_upgrade_qwen3": (
            "Voz masculina brasileira jovem de Goiânia, sotaque goiano muito sutil e natural, "
            "fala descontraída e educada."
        ),
        "nota_sotaque": (
            "Os modelos CPU open-source atuais geram pt-BR geral; leve sotaque goiano nativo "
            "não é garantido sem VoiceDesign/referência licenciada em GPU."
        ),
    },
]


def obter_perfil(perfil_id: str) -> dict[str, Any] | None:
    return next((p for p in PERFIS_MASCULINOS if p["id"] == perfil_id), None)
