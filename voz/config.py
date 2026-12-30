"""Configuração central e detecção real de hardware do Vez Voice Studio."""

from __future__ import annotations

import ctypes
import os
import platform
from pathlib import Path
from typing import Any

import psutil

RAIZ_VOZ = Path(__file__).resolve().parent
DIR_MODELOS = RAIZ_VOZ / "modelos"
DIR_CACHE = RAIZ_VOZ / "cache"
DIR_HF_CACHE = RAIZ_VOZ / "hf_cache"
DIR_BIBLIOTECA = RAIZ_VOZ / "biblioteca"
DIR_GERADOS = DIR_BIBLIOTECA / "gerados"
DIR_ORIGINAIS = DIR_BIBLIOTECA / "originais"
DIR_PREGERADOS = DIR_BIBLIOTECA / "pregerados"
ARQUIVO_BIBLIOTECA = DIR_BIBLIOTECA / "indice.json"
ARQUIVO_PREFERENCIAS = DIR_BIBLIOTECA / "preferencias.json"
ARQUIVO_BENCHMARK = RAIZ_VOZ / "resultados_benchmark.json"

for _d in (DIR_MODELOS, DIR_CACHE, DIR_HF_CACHE, DIR_BIBLIOTECA, DIR_GERADOS, DIR_ORIGINAIS, DIR_PREGERADOS):
    _d.mkdir(parents=True, exist_ok=True)

os.environ.setdefault("HF_HOME", str(DIR_HF_CACHE))

HOST_PADRAO = os.environ.get("VEZ_VOZ_HOST", "127.0.0.1")
PORTA_PADRAO = int(os.environ.get("VEZ_VOZ_PORT", "8090"))


def detectar_hardware() -> dict[str, Any]:
    """Detecta CPU, AVX/AVX2, RAM e CUDA realmente disponíveis nesta máquina."""
    vm = psutil.virtual_memory()
    avx = False
    avx2 = False
    if os.name == "nt":
        try:
            k32 = ctypes.windll.kernel32
            avx = bool(k32.IsProcessorFeaturePresent(39))
            avx2 = bool(k32.IsProcessorFeaturePresent(40))
        except Exception:
            pass

    cuda_disponivel = False
    gpu_nome = None
    vram_mb = 0
    try:
        import torch  # type: ignore

        cuda_disponivel = bool(torch.cuda.is_available())
        if cuda_disponivel:
            gpu_nome = torch.cuda.get_device_name(0)
            vram_mb = int(torch.cuda.get_device_properties(0).total_memory / (1024 * 1024))
    except Exception:
        pass

    ram_total_gb = round(vm.total / (1024**3), 2)
    ram_livre_gb = round(vm.available / (1024**3), 2)
    nucleos_fisicos = psutil.cpu_count(logical=False) or 1
    nucleos_logicos = psutil.cpu_count(logical=True) or 1

    if cuda_disponivel and vram_mb >= 6000:
        perfil_hw = "gpu_upgrade"
        recomendacao = "Hardware com GPU dedicada apto para Chatterbox-pt-br, Qwen3-TTS e CosyVoice."
    elif not avx2 or ram_total_gb <= 9.0:
        perfil_hw = "cpu_legado"
        recomendacao = (
            "CPU sem AVX2 ou RAM <= 8 GB: modo econômico sequencial (1 modelo leve por vez, "
            "cache SHA-256 e pré-geração de mensagens frequentes)."
        )
    else:
        perfil_hw = "cpu_moderno"
        recomendacao = "CPU com AVX2: apto para Supertonic, Kokoro-82M e Piper/Sherpa-ONNX em CPU."

    disco_d = psutil.disk_usage(str(RAIZ_VOZ))
    return {
        "os": platform.platform(),
        "python": platform.python_version(),
        "arquitetura": platform.machine(),
        "cpu_fisicos": nucleos_fisicos,
        "cpu_logicos": nucleos_logicos,
        "avx": avx,
        "avx2": avx2,
        "ram_total_gb": ram_total_gb,
        "ram_livre_gb": ram_livre_gb,
        "ram_uso_pct": vm.percent,
        "disco_livre_gb": round(disco_d.free / (1024**3), 2),
        "cuda_disponivel": cuda_disponivel,
        "gpu_nome": gpu_nome,
        "vram_mb": vram_mb,
        "perfil_hardware": perfil_hw,
        "recomendacao": recomendacao,
    }


def memoria_processo_mb() -> float:
    """Retorna RSS atual deste processo Python em MB."""
    try:
        return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 1)
    except Exception:
        return 0.0


def memoria_sistema_livre_mb() -> float:
    try:
        return round(psutil.virtual_memory().available / (1024 * 1024), 1)
    except Exception:
        return 0.0


# Catálogo transparente de licenças e viabilidade comercial
CATALOGO_MODELOS: list[dict[str, Any]] = [
    {
        "id": "gemini_tts",
        "nome": "Gemini 3.8 Flash TTS (Voice Design Goiano)",
        "repositorio": "Google Gemini API (v1beta/interactions)",
        "suporta_ptbr": True,
        "licenca_codigo": "API Google Gemini",
        "licenca_pesos": "Termos Gemini API (Paid Tier p/ produção)",
        "uso_comercial": "permitido_paid_tier",
        "tipo": "nuvem_gemini_tts",
        "precisa_referencia": False,
        "parametros_suportados": ["velocidade", "expressividade"],
        "classificacao_padrao": "voz_oficial_aprovada",
        "nota_licenca": "Voz oficial aprovada (voice_jfk4m819bdln). Free Tier só para testes com dados fictícios; usar Paid Tier em produção comercial.",
    },
    {
        "id": "supertonic",
        "nome": "Supertonic (ONNX Multilingual)",
        "repositorio": "Supertone/supertonic-3 (ou supertonic-2)",
        "suporta_ptbr": True,
        "licenca_codigo": "MIT",
        "licenca_pesos": "OpenRAIL-M",
        "uso_comercial": "permitido_com_clausulas",
        "tipo": "local_cpu_onnx",
        "precisa_referencia": False,
        "parametros_suportados": ["velocidade", "expressividade"],
        "classificacao_padrao": "cpu_candidato",
        "nota_licenca": "SDK MIT e pesos OpenRAIL-M (uso comercial permitido seguindo cláusulas de uso responsável e transparência).",
    },
    {
        "id": "kokoro",
        "nome": "Kokoro-82M (pt-BR + Blend Vetorial)",
        "repositorio": "hexgrad/Kokoro-82M / kokoro-onnx",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "Apache-2.0",
        "uso_comercial": "permitido",
        "tipo": "local_cpu_onnx_ou_torch",
        "precisa_referencia": False,
        "parametros_suportados": ["velocidade"],
        "classificacao_padrao": "cpu_candidato",
        "nota_licenca": "100% Apache 2.0 (código e pesos). Permite blend vetorial NumPy/SLERP de vozes originais.",
    },
    {
        "id": "piper_sherpa",
        "nome": "Piper pt-BR via Sherpa-ONNX",
        "repositorio": "k2-fsa/sherpa-onnx + vozes rhasspy/piper-voices",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "CC0 (cadu/faber/jeff)",
        "uso_comercial": "permitido",
        "tipo": "local_cpu_onnx",
        "precisa_referencia": False,
        "parametros_suportados": ["velocidade", "expressividade"],
        "classificacao_padrao": "cpu_candidato",
        "nota_licenca": "Runtime sherpa-onnx é Apache-2.0; MODEL_CARDs oficiais de cadu, faber e jeff confirmam dataset CC0 (uso comercial livre).",
    },
    {
        "id": "chatterbox_pt_br",
        "nome": "Chatterbox Multilingual pt-BR",
        "repositorio": "ResembleAI/Chatterbox-Multilingual-pt-br",
        "suporta_ptbr": True,
        "licenca_codigo": "MIT",
        "licenca_pesos": "MIT",
        "uso_comercial": "permitido",
        "tipo": "upgrade_gpu",
        "precisa_referencia": True,
        "parametros_suportados": ["velocidade", "expressividade", "temperatura"],
        "classificacao_padrao": "requer_gpu_dedicada",
        "nota_licenca": "MIT integral. Requer 6–12 GB VRAM (ideal após upgrade Ryzen 7 5700X + GPU).",
    },
    {
        "id": "qwen3_tts",
        "nome": "Qwen3-TTS 0.6B (CustomVoice / VoiceDesign)",
        "repositorio": "QwenLM/Qwen3-TTS",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "Apache-2.0",
        "uso_comercial": "permitido",
        "tipo": "upgrade_gpu",
        "precisa_referencia": False,
        "parametros_suportados": ["expressividade", "temperatura"],
        "classificacao_padrao": "requer_gpu_dedicada",
        "nota_licenca": "Apache 2.0 integral. Excelente candidato pós-upgrade com 4–6 GB VRAM ou ONNX Q8.",
    },
    {
        "id": "cosyvoice",
        "nome": "CosyVoice (FunAudioLLM)",
        "repositorio": "FunAudioLLM/CosyVoice",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "Apache-2.0",
        "uso_comercial": "permitido",
        "tipo": "upgrade_gpu",
        "precisa_referencia": True,
        "parametros_suportados": ["velocidade", "expressividade"],
        "classificacao_padrao": "requer_gpu_dedicada",
        "nota_licenca": "Apache 2.0. Recomendado para GPU dedicada após upgrade.",
    },
    # Bloqueados para uso comercial (apenas referência de auditoria)
    {
        "id": "f5_tts_bloqueado",
        "nome": "F5-TTS (pesos oficiais Emilia)",
        "repositorio": "SWivid/F5-TTS",
        "suporta_ptbr": True,
        "licenca_codigo": "MIT",
        "licenca_pesos": "CC-BY-NC-4.0",
        "uso_comercial": "bloqueado_nc",
        "tipo": "bloqueado",
        "precisa_referencia": True,
        "parametros_suportados": [],
        "classificacao_padrao": "licenca_incompativel",
        "nota_licenca": "BLOQUEADO: código MIT, mas pesos oficiais são CC-BY-NC-4.0 (não comercial).",
    },
    {
        "id": "fish_speech_bloqueado",
        "nome": "Fish-Speech",
        "repositorio": "fishaudio/fish-speech",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "Restritiva / NC",
        "uso_comercial": "bloqueado_nc",
        "tipo": "bloqueado",
        "precisa_referencia": True,
        "parametros_suportados": [],
        "classificacao_padrao": "licenca_incompativel",
        "nota_licenca": "BLOQUEADO: pesos oficiais possuem restrições não comerciais.",
    },
    {
        "id": "voicestudio_bloqueado",
        "nome": "VoiceStudio (debpalash)",
        "repositorio": "debpalash/VoiceStudio",
        "suporta_ptbr": True,
        "licenca_codigo": "AGPL-3.0",
        "licenca_pesos": "Depende do modelo (inclui NC)",
        "uso_comercial": "bloqueado_agpl_nc",
        "tipo": "bloqueado",
        "precisa_referencia": True,
        "parametros_suportados": [],
        "classificacao_padrao": "licenca_incompativel",
        "nota_licenca": "NÃO integrado: AGPL-3.0 e backend padrão (OmniVoice) com restrições não comerciais.",
    },
    {
        "id": "kittentts_bloqueado",
        "nome": "KittenTTS",
        "repositorio": "KittenML/KittenTTS",
        "suporta_ptbr": True,
        "licenca_codigo": "Apache-2.0",
        "licenca_pesos": "Stellon Labs Community (teto receita)",
        "uso_comercial": "restrito_comunidade",
        "tipo": "bloqueado",
        "precisa_referencia": False,
        "parametros_suportados": [],
        "classificacao_padrao": "licenca_incompativel",
        "nota_licenca": "NÃO selecionado: pesos sob licença comunitária com restrições e registro comercial.",
    },
]

# Os 7 textos oficiais de teste do Vez Voice Studio
TEXTOS_TESTE_OFICIAIS: list[dict[str, str]] = [
    {
        "id": "teste_01",
        "titulo": "Teste 01 — Apresentação",
        "texto": (
            "Oi, boa tarde! Tudo bem com você? Aqui é o Vez, assistente virtual da Capital Cred. "
            "Eu queria te explicar rapidinho como funciona a nossa consultoria."
        ),
    },
    {
        "id": "teste_02",
        "titulo": "Teste 02 — Conversa espontânea",
        "texto": (
            "Ah, sim! Agora eu entendi o que você quis dizer. "
            "Pera aí que eu vou dar uma olhadinha nisso aqui pra você."
        ),
    },
    {
        "id": "teste_03",
        "titulo": "Teste 03 — Simulação",
        "texto": (
            "Opa, sua simulação ficou pronta! A gente encontrou duas possibilidades bem interessantes pra você. "
            "Vou te explicar direitinho como funciona cada uma delas."
        ),
    },
    {
        "id": "teste_04",
        "titulo": "Teste 04 — Objeção",
        "texto": (
            "Entendi sua dúvida. Você tá querendo saber se vai aumentar o desconto no seu contracheque, né? "
            "Deixa eu conferir as condições da sua simulação."
        ),
    },
    {
        "id": "teste_05",
        "titulo": "Teste 05 — Documentação",
        "texto": (
            "Perfeito então! Vou te mandar a listinha dos documentos que a gente precisa. "
            "Se você tiver alguma dificuldade, pode me chamar aqui, tá bom?"
        ),
    },
    {
        "id": "teste_06",
        "titulo": "Teste 06 — Valores financeiros fictícios",
        "texto": (
            "Na primeira possibilidade, o valor líquido estimado seria de seis mil novecentos e "
            "cinquenta e cinco reais e cinquenta e três centavos."
        ),
    },
    {
        "id": "teste_07",
        "titulo": "Teste 07 — Conversa informal",
        "texto": (
            "Ah, tranquilo! Sem problema nenhum. Pode olhar com calma e depois você me dá um retorno, beleza?"
        ),
    },
]
