"""Serviço HTTP local do Vez Voice Studio (FastAPI · 127.0.0.1:8090).

Gerencia carregamento sob demanda (1 modelo leve por vez), fila sequencial,
cancelamento, cache SHA-256, conversão OGG Opus para WhatsApp, transcrição
independente (Faster-Whisper tiny) e biblioteca de vozes/amostras.
"""

from __future__ import annotations

import asyncio
import gc
import json
import re
import time
import uuid
from pathlib import Path
from typing import Any

import soundfile as sf
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from avaliacao import analisar_dsp, pontuar_tecnico_objetivo, sugerir_ajuste_parametros
from biblioteca import (
    FINALIDADES_COMERCIAIS,
    FINALIDADES_VALIDAS,
    MENSAGENS_FREQUENTES_PADRAO,
    ROTEIROS_GRAVACOES_NECESSARIAS,
    adicionar_item,
    atualizar_avaliacao,
    buscar_cache_aprovado,
    definir_original_oficial,
    esta_rejeitado_no_cache,
    hash_audio_cache,
    item_explicitamente_aprovado,
    listar_itens,
    obter_preferencias,
    pasta_por_categoria,
    remover_item,
    salvar_preferencias,
)
from config import (
    ARQUIVO_BENCHMARK,
    CATALOGO_MODELOS,
    DIR_GERADOS,
    DIR_ORIGINAIS,
    DIR_PREGERADOS,
    HOST_PADRAO,
    PORTA_PADRAO,
    TEXTOS_TESTE_OFICIAIS,
    detectar_hardware,
    memoria_processo_mb,
    memoria_sistema_livre_mb,
)
from conversor import analisar_conversao_wav_vs_ogg, converter_para_ogg_opus
from motores.base import MotorVozBase
from motores.gemini_tts_motor import GeminiTTSMotor
from motores.kokoro_motor import KokoroMotor
from motores.piper_motor import PiperSherpaMotor
from motores.supertonic_motor import SupertonicMotor
from motores.upgrade_stub import ChatterboxPtBrMotor, CosyVoiceMotor, Qwen3TTSMotor
from normalizador_ptbr import normalizar_texto_ptbr
from perfis import PERFIS_MASCULINOS, obter_perfil
from stt import avaliar_com_stt, descarregar_whisper, transcrever_arquivo

app = FastAPI(title="Vez Voice Studio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3001", "http://127.0.0.1:3001"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

MOTORES: dict[str, MotorVozBase] = {
    "gemini_tts": GeminiTTSMotor(),
    "supertonic": SupertonicMotor(),
    "kokoro": KokoroMotor(),
    "piper_sherpa": PiperSherpaMotor(),
    "chatterbox_pt_br": ChatterboxPtBrMotor(),
    "qwen3_tts": Qwen3TTSMotor(),
    "cosyvoice": CosyVoiceMotor(),
}

_LOCK_INFERENCIA = asyncio.Lock()
_MOTOR_ATIVO_ID: str | None = None
_FILA_JOBS: dict[str, dict[str, Any]] = {}
_CANCELADOS: set[str] = set()
_REGEX_ARQUIVO_SEGURO = re.compile(r"^[a-zA-Z0-9._-]+\.(?:wav|ogg|mp3|m4a|webm)$")


def _garantir_modelo_unico(motor_id: str) -> MotorVozBase:
    """Descarrega qualquer outro modelo antes de carregar o solicitado (segurança 8 GB RAM)."""
    global _MOTOR_ATIVO_ID
    if motor_id not in MOTORES:
        raise HTTPException(status_code=404, detail=f"Motor desconhecido: {motor_id}")
    motor = MOTORES[motor_id]
    ok, motivo = motor.disponivel()
    if not ok:
        raise HTTPException(status_code=400, detail=f"Motor '{motor_id}' indisponível: {motivo}")

    if _MOTOR_ATIVO_ID and _MOTOR_ATIVO_ID != motor_id:
        anterior = MOTORES.get(_MOTOR_ATIVO_ID)
        if anterior and anterior.carregado:
            anterior.descarregar()
        descarregar_whisper()
        gc.collect()
    _MOTOR_ATIVO_ID = motor_id
    return motor


def _escolher_motor_padrao(motor_id: str | None) -> str:
    if motor_id:
        return motor_id
    prefs = obter_preferencias()
    if prefs.get("motor_oficial_id") in MOTORES:
        ok, _ = MOTORES[prefs["motor_oficial_id"]].disponivel()
        if ok:
            return prefs["motor_oficial_id"]
    for candidato in ("gemini_tts", "supertonic", "kokoro", "piper_sherpa"):
        ok, _ = MOTORES[candidato].disponivel()
        if ok:
            return candidato
    raise HTTPException(status_code=503, detail="Nenhum motor TTS local disponível nesta máquina.")


def _executar_sintese_completa(
    *,
    job_id: str,
    texto: str,
    motor_id: str,
    voz: str | None,
    perfil_id: str | None,
    velocidade: float,
    expressividade: float | None,
    temperatura: float | None,
    categoria: str,
    chave_frequente: str | None,
    usar_cache: bool,
    auto_otimizar: bool,
    executar_stt: bool,
    converter_whatsapp: bool,
    rotulo: str | None = None,
    finalidade_comercial: str | None = None,
) -> dict[str, Any]:
    motor = _garantir_modelo_unico(motor_id)
    perfil = obter_perfil(perfil_id) if perfil_id else None
    voz_final = voz
    vel_final = velocidade
    exp_final = expressividade

    if perfil:
        mapa = perfil["mapeamentos"].get(motor_id, {})
        if not voz_final:
            voz_final = mapa.get("voz")
        if vel_final == 1.0 and mapa.get("velocidade"):
            vel_final = float(mapa["velocidade"])
        if exp_final is None and mapa.get("expressividade") is not None:
            exp_final = float(mapa["expressividade"])

    if not voz_final:
        vozes = motor.vozes_disponiveis()
        voz_final = vozes[0]["id"] if vozes else "default"

    params_suportados = {p["nome"] for p in motor.parametros_suportados()}
    params_efetivos: dict[str, Any] = {"velocidade": vel_final}
    if "expressividade" in params_suportados:
        params_efetivos["expressividade"] = exp_final if exp_final is not None else 0.65
    if "temperatura" in params_suportados and temperatura is not None:
        params_efetivos["temperatura"] = temperatura

    cache_hash = hash_audio_cache(texto, motor_id, voz_final, params_efetivos)
    if usar_cache:
        if esta_rejeitado_no_cache(cache_hash):
            raise RuntimeError("Esta síntese exata foi reprovada pelo consultor; use texto ou gere com outra voz/parâmetro.")
        existente = buscar_cache_aprovado(cache_hash)
        if existente:
            return {"cache_hit": True, "item": existente}

    pasta = pasta_por_categoria(categoria)
    item_id = str(uuid.uuid4())[:12]
    max_tentativas = 3 if auto_otimizar else 1
    melhor: dict[str, Any] | None = None
    historico_tentativas: list[dict[str, Any]] = []

    vel_t = vel_final
    exp_t = params_efetivos.get("expressividade")

    for tentativa in range(1, max_tentativas + 1):
        if job_id in _CANCELADOS:
            raise RuntimeError("Geração cancelada pelo usuário.")

        res = motor.sintetizar(
            texto=texto,
            voz=voz_final,
            velocidade=vel_t,
            expressividade=exp_t,
            temperatura=params_efetivos.get("temperatura"),
        )
        arq_wav_tmp = pasta / f"{item_id}_t{tentativa}.wav"
        sf.write(str(arq_wav_tmp), res.audio, res.sample_rate)

        dsp = analisar_dsp(res.audio, res.sample_rate)
        stt_res = None
        if executar_stt:
            stt_res = avaliar_com_stt(arq_wav_tmp, texto, tamanho="tiny")
        nota_tecnica = pontuar_tecnico_objetivo(dsp, stt_res)

        reg_t = {
            "tentativa": tentativa,
            "velocidade": vel_t,
            "expressividade": exp_t,
            "tempo_geracao_ms": res.tempo_geracao_ms,
            "duracao_seg": res.duracao_seg,
            "ram_pico_mb": res.ram_pico_mb,
            "nota_tecnica": nota_tecnica,
            "defeitos": dsp["defeitos"],
            "wer": stt_res.get("wer") if stt_res else None,
        }
        historico_tentativas.append(reg_t)

        if melhor is None or nota_tecnica > melhor["nota_tecnica"]:
            if melhor and Path(melhor["arq_wav"]).exists():
                Path(melhor["arq_wav"]).unlink(missing_ok=True)
            melhor = {
                "nota_tecnica": nota_tecnica,
                "res": res,
                "dsp": dsp,
                "stt": stt_res,
                "arq_wav": str(arq_wav_tmp),
                "parametros": {
                    "velocidade": vel_t,
                    **({"expressividade": exp_t} if "expressividade" in params_suportados else {}),
                    **({"temperatura": params_efetivos["temperatura"]} if "temperatura" in params_efetivos else {}),
                },
            }
        else:
            arq_wav_tmp.unlink(missing_ok=True)

        # Sem defeitos relevantes e boa fidelidade -> encerra loop de melhoria
        wer_ok = (not stt_res) or (not stt_res.get("disponivel")) or stt_res.get("wer", 0) <= 0.18
        if not dsp["defeitos"] and wer_ok:
            break

        if tentativa < max_tentativas:
            vel_t, exp_nova, motivo_ajuste = sugerir_ajuste_parametros(
                dsp["defeitos"], stt_res, vel_t, exp_t, tentativa
            )
            if "expressividade" in params_suportados:
                exp_t = exp_nova
            historico_tentativas[-1]["ajuste_seguinte"] = motivo_ajuste

    assert melhor is not None
    nome_final_wav = f"{item_id}.wav"
    caminho_final_wav = pasta / nome_final_wav
    Path(melhor["arq_wav"]).replace(caminho_final_wav)

    nome_final_ogg = None
    caminho_final_ogg = None
    comparacao_conversao = None
    if converter_whatsapp:
        try:
            ogg_path = converter_para_ogg_opus(caminho_final_wav, pasta / f"{item_id}.ogg")
            nome_final_ogg = ogg_path.name
            caminho_final_ogg = str(ogg_path)
            comparacao_conversao = analisar_conversao_wav_vs_ogg(caminho_final_wav, ogg_path)
        except Exception as exc:
            melhor["dsp"]["aviso_conversao"] = str(exc)[:200]

    cat_pasta = "originais" if categoria == "original" else ("pregerados" if categoria == "frequente" else "gerados")
    registro = adicionar_item(
        {
            "id": item_id,
            "categoria": categoria,
            "chave_frequente": chave_frequente,
            "finalidade_comercial": finalidade_comercial if finalidade_comercial in FINALIDADES_VALIDAS else None,
            "rotulo": rotulo,
            "texto": texto,
            "texto_normalizado": normalizar_texto_ptbr(texto),
            "motor": motor_id,
            "motor_nome": motor.nome,
            "licenca_codigo": motor.licenca_codigo,
            "licenca_pesos": motor.licenca_pesos,
            "uso_comercial": motor.uso_comercial,
            "voz": voz_final,
            "perfil_id": perfil_id,
            "perfil_nome": perfil["nome"] if perfil else voz_final,
            "parametros": melhor["parametros"],
            "sample_rate": melhor["res"].sample_rate,
            "duracao_seg": melhor["res"].duracao_seg,
            "tempo_geracao_ms": melhor["res"].tempo_geracao_ms,
            "rtf": round((melhor["res"].tempo_geracao_ms / 1000.0) / max(0.05, melhor["res"].duracao_seg), 2),
            "ram_antes_mb": melhor["res"].ram_antes_mb,
            "ram_pico_mb": melhor["res"].ram_pico_mb,
            "ram_depois_mb": melhor["res"].ram_depois_mb,
            "cache_hash": cache_hash,
            "caminho_wav": str(caminho_final_wav),
            "url_wav": f"/audio/{cat_pasta}/{nome_final_wav}",
            "caminho_ogg": caminho_final_ogg,
            "url_ogg": f"/audio/{cat_pasta}/{nome_final_ogg}" if nome_final_ogg else None,
            "avaliacao_tecnica": {
                "nota_tecnica": melhor["nota_tecnica"],
                "nota_sobre": "Qualidade técnica objetiva (sinal DSP + transcrição STT). Não substitui avaliação humana de naturalidade.",
                "dsp": melhor["dsp"],
                "stt": melhor["stt"],
                "conversao_whatsapp": comparacao_conversao,
                "tentativas": historico_tentativas,
            },
            "identificacao_sintetica": True,
        }
    )
    return {"cache_hit": False, "item": registro}


class GerarPayload(BaseModel):
    texto: str = Field(min_length=1, max_length=2000)
    motor: str | None = None
    voz: str | None = None
    perfil_id: str | None = None
    velocidade: float = 1.0
    expressividade: float | None = None
    temperatura: float | None = None
    categoria: str = "gerado"
    chave_frequente: str | None = None
    usar_cache: bool = True
    auto_otimizar: bool = True
    executar_stt: bool = True
    converter_whatsapp: bool = True
    rotulo: str | None = None
    finalidade_comercial: str | None = None


class CompararPayload(BaseModel):
    texto: str = Field(min_length=1, max_length=1500)
    opcoes: list[dict[str, Any]] = Field(min_length=1, max_length=6)
    executar_stt: bool = True


class AvaliarPayload(BaseModel):
    id: str
    avaliacao: str
    nota: str | None = None


class OficialPayload(BaseModel):
    motor_id: str | None = None


class ConverterPayload(BaseModel):
    item_id: str


@app.get("/saude")
def saude() -> dict[str, Any]:
    hw = detectar_hardware()
    motores_prontos = [m_id for m_id, m in MOTORES.items() if m.disponivel()[0]]
    return {
        "ok": True,
        "servico": "vez-voice-studio",
        "porta": PORTA_PADRAO,
        "motor_ativo": _MOTOR_ATIVO_ID,
        "motores_prontos": motores_prontos,
        "ram_processo_mb": memoria_processo_mb(),
        "ram_sistema_livre_mb": memoria_sistema_livre_mb(),
        "hardware": hw,
        "fila_pendentes": sum(1 for j in _FILA_JOBS.values() if j["status"] in {"pendente", "executando"}),
        "benchmark_disponivel": ARQUIVO_BENCHMARK.exists(),
    }


@app.get("/modelos")
def listar_modelos() -> dict[str, Any]:
    saida = []
    for meta in CATALOGO_MODELOS:
        motor = MOTORES.get(meta["id"])
        if motor:
            disp, detalhe = motor.disponivel()
            saida.append(
                {
                    **meta,
                    "disponivel": disp,
                    "detalhe_status": detalhe,
                    "carregado": motor.carregado,
                    "parametros": motor.parametros_suportados(),
                    "vozes": motor.vozes_disponiveis(),
                }
            )
        else:
            saida.append({**meta, "disponivel": False, "detalhe_status": meta["nota_licenca"], "carregado": False, "parametros": [], "vozes": []})
    return {
        "modelos": saida,
        "motor_ativo": _MOTOR_ATIVO_ID,
        "textos_teste": TEXTOS_TESTE_OFICIAIS,
    }


@app.get("/vozes")
def listar_vozes() -> dict[str, Any]:
    prefs = obter_preferencias()
    disponiveis = {m_id: m.disponivel()[0] for m_id, m in MOTORES.items()}
    perfis_out = []
    for p in PERFIS_MASCULINOS:
        motor_pref = p["motor_preferencial"]
        if not disponiveis.get(motor_pref):
            motor_pref = next((k for k, v in disponiveis.items() if v and k in p["mapeamentos"]), motor_pref)
        perfis_out.append(
            {
                **p,
                "motor_efetivo": motor_pref,
                "favorita": p["id"] in prefs.get("favoritas", []),
                "oficial": prefs.get("voz_oficial_id") == p["id"],
            }
        )
    return {
        "perfis": perfis_out,
        "preferencias": prefs,
        "mensagens_frequentes": MENSAGENS_FREQUENTES_PADRAO,
    }


@app.post("/vozes/{voz_id}/oficial")
def definir_voz_oficial(voz_id: str, payload: OficialPayload | None = None) -> dict[str, Any]:
    perfil = obter_perfil(voz_id)
    motor_id = payload.motor_id if payload else None
    if perfil and not motor_id:
        motor_id = perfil["motor_preferencial"]
    prefs = salvar_preferencias({"voz_oficial_id": voz_id, "motor_oficial_id": motor_id})
    return {"ok": True, "preferencias": prefs}


@app.post("/vozes/{voz_id}/favoritar")
def favoritar_voz(voz_id: str) -> dict[str, Any]:
    prefs = obter_preferencias()
    favs = list(prefs.get("favoritas", []))
    if voz_id in favs:
        favs.remove(voz_id)
    else:
        favs.append(voz_id)
    prefs = salvar_preferencias({"favoritas": favs})
    return {"ok": True, "favorita": voz_id in favs, "preferencias": prefs}


@app.post("/gerar")
async def gerar(payload: GerarPayload) -> dict[str, Any]:
    job_id = str(uuid.uuid4())[:10]
    motor_id = _escolher_motor_padrao(payload.motor)
    _FILA_JOBS[job_id] = {
        "id": job_id,
        "status": "pendente",
        "motor": motor_id,
        "texto_preview": payload.texto[:80],
        "criado_em": int(time.time() * 1000),
    }

    async with _LOCK_INFERENCIA:
        if job_id in _CANCELADOS:
            _FILA_JOBS[job_id]["status"] = "cancelado"
            raise HTTPException(status_code=499, detail="Geração cancelada.")
        _FILA_JOBS[job_id]["status"] = "executando"
        try:
            resultado = await asyncio.to_thread(
                _executar_sintese_completa,
                job_id=job_id,
                texto=payload.texto,
                motor_id=motor_id,
                voz=payload.voz,
                perfil_id=payload.perfil_id,
                velocidade=payload.velocidade,
                expressividade=payload.expressividade,
                temperatura=payload.temperatura,
                categoria=payload.categoria,
                chave_frequente=payload.chave_frequente,
                usar_cache=payload.usar_cache,
                auto_otimizar=payload.auto_otimizar,
                executar_stt=payload.executar_stt,
                converter_whatsapp=payload.converter_whatsapp,
                rotulo=payload.rotulo,
                finalidade_comercial=payload.finalidade_comercial,
            )
            _FILA_JOBS[job_id]["status"] = "concluido"
            return {"ok": True, "job_id": job_id, **resultado}
        except HTTPException:
            _FILA_JOBS[job_id]["status"] = "erro"
            raise
        except Exception as exc:
            _FILA_JOBS[job_id]["status"] = "cancelado" if job_id in _CANCELADOS else "erro"
            raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/gerar/comparar")
async def gerar_comparacao(payload: CompararPayload) -> dict[str, Any]:
    resultados = []
    async with _LOCK_INFERENCIA:
        for opt in payload.opcoes:
            job_id = str(uuid.uuid4())[:10]
            try:
                motor_id = _escolher_motor_padrao(opt.get("motor"))
                res = await asyncio.to_thread(
                    _executar_sintese_completa,
                    job_id=job_id,
                    texto=payload.texto,
                    motor_id=motor_id,
                    voz=opt.get("voz"),
                    perfil_id=opt.get("perfil_id"),
                    velocidade=float(opt.get("velocidade", 1.0)),
                    expressividade=opt.get("expressividade"),
                    temperatura=opt.get("temperatura"),
                    categoria="gerado",
                    chave_frequente=None,
                    usar_cache=False,
                    auto_otimizar=False,
                    executar_stt=payload.executar_stt,
                    converter_whatsapp=True,
                    rotulo=opt.get("rotulo") or f"Comparador · {motor_id}",
                )
                resultados.append({"ok": True, **res})
            except Exception as exc:
                resultados.append({"ok": False, "opcao": opt, "erro": str(exc)})
    return {"ok": True, "texto": payload.texto, "resultados": resultados}


@app.get("/fila")
def consultar_fila() -> dict[str, Any]:
    jobs = sorted(_FILA_JOBS.values(), key=lambda j: j["criado_em"], reverse=True)[:25]
    return {"jobs": jobs, "motor_ativo": _MOTOR_ATIVO_ID}


@app.post("/cancelar/{job_id}")
def cancelar_job(job_id: str) -> dict[str, Any]:
    _CANCELADOS.add(job_id)
    if job_id in _FILA_JOBS:
        _FILA_JOBS[job_id]["status"] = "cancelado"
    return {"ok": True, "job_id": job_id, "cancelado": True}


@app.post("/transcrever")
async def transcrever(arquivo: UploadFile = File(...), idioma: str = Form("pt")) -> dict[str, Any]:
    sufixo = Path(arquivo.filename or "audio.ogg").suffix.lower()
    if sufixo not in {".wav", ".ogg", ".mp3", ".m4a", ".webm", ".flac"}:
        sufixo = ".ogg"
    temp = DIR_GERADOS / f"tmp_stt_{uuid.uuid4().hex[:10]}{sufixo}"
    conteudo = await arquivo.read()
    if len(conteudo) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Arquivo excede 25 MB.")
    temp.write_bytes(conteudo)
    try:
        res = await asyncio.to_thread(transcrever_arquivo, temp, idioma, "tiny")
        return {"ok": bool(res.get("disponivel")), **res}
    finally:
        temp.unlink(missing_ok=True)


@app.post("/converter-whatsapp")
async def converter_whatsapp(payload: ConverterPayload) -> dict[str, Any]:
    itens = listar_itens("todos")
    alvo = next((i for i in itens if i.get("id") == payload.item_id), None)
    if not alvo:
        raise HTTPException(status_code=404, detail="Áudio não encontrado na biblioteca.")
    wav = Path(alvo.get("caminho_wav", ""))
    if not wav.exists():
        raise HTTPException(status_code=404, detail="Arquivo WAV não encontrado no disco.")
    ogg = await asyncio.to_thread(converter_para_ogg_opus, wav, wav.with_suffix(".ogg"))
    cat_pasta = "originais" if alvo.get("categoria") == "original" else ("pregerados" if alvo.get("categoria") == "frequente" else "gerados")
    return {"ok": True, "url_ogg": f"/audio/{cat_pasta}/{ogg.name}", "caminho_ogg": str(ogg)}


@app.get("/biblioteca")
def get_biblioteca(categoria: str = "todos") -> dict[str, Any]:
    itens = listar_itens(categoria)
    benchmark = None
    if ARQUIVO_BENCHMARK.exists():
        try:
            benchmark = json.loads(ARQUIVO_BENCHMARK.read_text(encoding="utf-8"))
        except Exception:
            benchmark = None
    return {
        "itens": itens,
        "total": len(itens),
        "mensagens_frequentes": MENSAGENS_FREQUENTES_PADRAO,
        "preferencias": obter_preferencias(),
        "benchmark": benchmark,
    }


@app.post("/biblioteca/avaliar")
def avaliar_item(payload: AvaliarPayload) -> dict[str, Any]:
    try:
        atualizado = atualizar_avaliacao(payload.id, payload.avaliacao, payload.nota)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not atualizado:
        raise HTTPException(status_code=404, detail="Item não encontrado.")
    return {"ok": True, "item": atualizado}


@app.post("/biblioteca/upload")
async def upload_original(
    arquivo: UploadFile = File(...),
    rotulo: str = Form("Áudio original do consultor"),
    texto: str = Form(""),
    chave_frequente: str = Form(""),
    finalidade_comercial: str = Form("apresentacao"),
    aprovado_explicitamente: bool = Form(False),
    oficial: bool = Form(False),
) -> dict[str, Any]:
    ext = Path(arquivo.filename or "audio.ogg").suffix.lower()
    if ext not in {".wav", ".ogg", ".mp3", ".m4a", ".webm"}:
        raise HTTPException(status_code=400, detail="Formato não suportado. Use wav, ogg, mp3, m4a ou webm.")
    fin = (finalidade_comercial or "apresentacao").strip().lower()
    if fin not in FINALIDADES_VALIDAS:
        raise HTTPException(status_code=400, detail=f"Finalidade inválida: {fin}")
    conteudo = await arquivo.read()
    if len(conteudo) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Arquivo excede 25 MB.")
    item_id = str(uuid.uuid4())[:12]
    nome = f"orig_{item_id}{ext}"
    destino = DIR_ORIGINAIS / nome
    destino.write_bytes(conteudo)

    waveform = [0.0] * 96
    duracao = 0.0
    sr = 0
    dsp_res: dict[str, Any] = {"waveform": waveform, "defeitos": []}
    if ext == ".wav":
        try:
            audio, sr = sf.read(str(destino), dtype="float32")
            dsp_res = analisar_dsp(audio, sr)
            waveform = dsp_res["waveform"]
            duracao = dsp_res["duracao_seg"]
        except Exception:
            pass

    nome_ogg = None
    caminho_ogg = None
    comparacao_conv = None
    try:
        ogg_dest = DIR_ORIGINAIS / f"orig_{item_id}.ogg"
        if ext != ".ogg":
            ogg_path = await asyncio.to_thread(converter_para_ogg_opus, destino, ogg_dest)
            nome_ogg = ogg_path.name
            caminho_ogg = str(ogg_path)
            if ext == ".wav":
                comparacao_conv = await asyncio.to_thread(analisar_conversao_wav_vs_ogg, destino, ogg_path)
        else:
            nome_ogg = nome
            caminho_ogg = str(destino)
    except Exception as exc:
        dsp_res["aviso_conversao"] = str(exc)[:200]

    status_inicial = "aprovado" if aprovado_explicitamente else "pendente_aprovacao"
    av_inicial = "natural" if aprovado_explicitamente else None

    registro = adicionar_item(
        {
            "id": item_id,
            "categoria": "original",
            "status": status_inicial,
            "avaliacao_humana": av_inicial,
            "oficial": False,
            "finalidade_comercial": fin,
            "chave_frequente": chave_frequente.strip() or fin,
            "rotulo": rotulo.strip()[:120],
            "texto": texto.strip(),
            "motor": "original_consultor",
            "motor_nome": "Gravação Original do Consultor",
            "licenca_codigo": "Própria",
            "licenca_pesos": "Própria",
            "uso_comercial": "permitido",
            "voz": "consultor_humano",
            "perfil_nome": "Voz original gravada",
            "sample_rate": sr,
            "duracao_seg": duracao,
            "tempo_geracao_ms": 0,
            "caminho_wav": str(destino),
            "url_wav": f"/audio/originais/{nome}",
            "caminho_ogg": caminho_ogg,
            "url_ogg": f"/audio/originais/{nome_ogg}" if nome_ogg else None,
            "avaliacao_tecnica": {
                "nota_tecnica": None,
                "dsp": dsp_res,
                "conversao_whatsapp": comparacao_conv,
            },
            "identificacao_sintetica": False,
        }
    )
    if oficial and aprovado_explicitamente:
        atualizado = definir_original_oficial(registro["id"], fin)
        if atualizado:
            registro = atualizado
    return {"ok": True, "item": registro}


@app.post("/biblioteca/{item_id}/oficial")
def marcar_original_oficial(item_id: str, finalidade_comercial: str | None = None) -> dict[str, Any]:
    try:
        atualizado = definir_original_oficial(item_id, finalidade_comercial)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not atualizado:
        raise HTTPException(status_code=404, detail="Item não encontrado.")
    return {"ok": True, "item": atualizado}


@app.get("/qualidade/painel")
def painel_qualidade() -> dict[str, Any]:
    itens = listar_itens("todos")
    originais = [i for i in itens if i.get("categoria") == "original"]
    sinteticos = [i for i in itens if i.get("categoria") != "original"]

    finalidades_out = []
    comparacao_3vias = []
    for f in FINALIDADES_COMERCIAIS:
        fid = f["id"]
        roteiro = next((r for r in ROTEIROS_GRAVACOES_NECESSARIAS if r["finalidade"] == fid), None)
        origs_fin = [o for o in originais if o.get("finalidade_comercial") == fid or o.get("chave_frequente") == fid]
        orig_oficial = next((o for o in origs_fin if o.get("oficial") and item_explicitamente_aprovado(o)), None)
        orig_aprovados = [o for o in origs_fin if item_explicitamente_aprovado(o)]
        orig_pendentes = [o for o in origs_fin if o.get("status") == "pendente_aprovacao"]

        sint_fin = [
            s
            for s in sinteticos
            if s.get("finalidade_comercial") == fid or s.get("chave_frequente") == fid
        ]
        sint_aprovado = next((s for s in sint_fin if item_explicitamente_aprovado(s)), None)
        sint_ref = sint_aprovado or (sint_fin[0] if sint_fin else None)

        finalidades_out.append(
            {
                **f,
                "status_cobertura": "oficial_aprovada"
                if orig_oficial
                else ("aprovada_sem_oficial" if orig_aprovados else ("pendente_aprovacao" if orig_pendentes else "falta_gravar")),
                "oficial": orig_oficial,
                "originais_aprovados": len(orig_aprovados),
                "originais_pendentes": len(orig_pendentes),
                "originais": origs_fin,
                "sintetico_referencia": sint_ref,
                "roteiro_sugerido": roteiro,
            }
        )

        if orig_oficial or origs_fin or sint_ref:
            alvo_wpp = orig_oficial or sint_ref or (origs_fin[0] if origs_fin else None)
            comparacao_3vias.append(
                {
                    "finalidade": fid,
                    "titulo": f["titulo"],
                    "original": orig_oficial or (origs_fin[0] if origs_fin else None),
                    "sintetico": sint_ref,
                    "whatsapp_ogg": {
                        "id": alvo_wpp.get("id") if alvo_wpp else None,
                        "origem": "original" if (alvo_wpp and alvo_wpp.get("categoria") == "original") else "sintetico",
                        "url_ogg": alvo_wpp.get("url_ogg") if alvo_wpp else None,
                        "metricas": (alvo_wpp.get("avaliacao_tecnica") or {}).get("conversao_whatsapp") if alvo_wpp else None,
                    }
                    if alvo_wpp and alvo_wpp.get("url_ogg")
                    else None,
                }
            )

    return {
        "ok": True,
        "finalidades": finalidades_out,
        "comparacao_3vias": comparacao_3vias,
        "roteiros_necessarios": [
            r
            for r in ROTEIROS_GRAVACOES_NECESSARIAS
            if not any(
                f["id"] == r["finalidade"] and f["status_cobertura"] == "oficial_aprovada"
                for f in finalidades_out
            )
        ],
        "resumo": {
            "total_finalidades": len(FINALIDADES_COMERCIAIS),
            "oficiais_aprovadas": sum(1 for f in finalidades_out if f["status_cobertura"] == "oficial_aprovada"),
            "pendentes_aprovacao": sum(1 for f in finalidades_out if f["originais_pendentes"] > 0),
            "faltam_gravar": sum(1 for f in finalidades_out if f["status_cobertura"] == "falta_gravar"),
            "sinteticos_rejeitados": sum(
                1
                for s in sinteticos
                if s.get("status") == "rejeitado" or str(s.get("avaliacao_humana") or "").lower() in {"robotico", "rejeitado", "ruim", "descartar"}
            ),
        },
    }


@app.post("/biblioteca/pregerar")
async def pregerar_frequentes(motor: str | None = None, perfil_id: str | None = None) -> dict[str, Any]:
    motor_id = _escolher_motor_padrao(motor)
    gerados = []
    async with _LOCK_INFERENCIA:
        for msg in MENSAGENS_FREQUENTES_PADRAO:
            res = await asyncio.to_thread(
                _executar_sintese_completa,
                job_id=f"pre_{msg['id']}",
                texto=msg["texto"],
                motor_id=motor_id,
                voz=None,
                perfil_id=perfil_id,
                velocidade=1.0,
                expressividade=None,
                temperatura=None,
                categoria="frequente",
                chave_frequente=msg["chave"],
                usar_cache=True,
                auto_otimizar=True,
                executar_stt=False,
                converter_whatsapp=True,
                rotulo=msg["titulo"],
            )
            gerados.append(res)
    return {"ok": True, "total": len(gerados), "resultados": gerados}


@app.delete("/biblioteca/{item_id}")
def deletar_item(item_id: str) -> dict[str, Any]:
    if not remover_item(item_id):
        raise HTTPException(status_code=404, detail="Item não encontrado.")
    return {"ok": True, "removido": item_id}


@app.get("/audio/{categoria}/{arquivo}")
def servir_audio(categoria: str, arquivo: str):
    if categoria not in {"gerados", "originais", "pregerados"}:
        raise HTTPException(status_code=404, detail="Categoria inválida.")
    if not _REGEX_ARQUIVO_SEGURO.match(arquivo):
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    base = {"gerados": DIR_GERADOS, "originais": DIR_ORIGINAIS, "pregerados": DIR_PREGERADOS}[categoria]
    caminho = (base / arquivo).resolve()
    if base.resolve() not in caminho.parents or not caminho.exists():
        raise HTTPException(status_code=404, detail="Áudio não encontrado.")
    mapa_media = {
        ".ogg": "audio/ogg",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".webm": "audio/webm",
    }
    media = mapa_media.get(caminho.suffix.lower(), "application/octet-stream")
    return FileResponse(str(caminho), media_type=media, filename=arquivo)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST_PADRAO, port=PORTA_PADRAO, workers=1)
