"""Benchmark real no hardware local (i3-3220 sem AVX2, 8 GB RAM).

Executa sequencialmente (1 modelo por vez) os 7 textos oficiais em todos os
motores compatíveis + previews dos 5 perfis masculinos + autoavaliação DSP/STT.
Salva progresso contínuo em voz/resultados_benchmark.json e na biblioteca.
"""

from __future__ import annotations

import gc
import json
import sys
import time
from pathlib import Path
from typing import Any

import soundfile as sf

RAIZ = Path(__file__).resolve().parent
if str(RAIZ) not in sys.path:
    sys.path.insert(0, str(RAIZ))

from avaliacao import analisar_dsp, pontuar_tecnico_objetivo, sugerir_ajuste_parametros
from biblioteca import adicionar_item, hash_audio_cache, listar_itens, salvar_preferencias
from config import (
    ARQUIVO_BENCHMARK,
    DIR_GERADOS,
    TEXTOS_TESTE_OFICIAIS,
    detectar_hardware,
    memoria_processo_mb,
)
from conversor import converter_para_ogg_opus
from motores.kokoro_motor import KokoroMotor
from motores.piper_motor import PiperSherpaMotor
from motores.supertonic_motor import SupertonicMotor
from normalizador_ptbr import normalizar_texto_ptbr
from perfis import PERFIS_MASCULINOS
from stt import avaliar_com_stt, descarregar_whisper


def _salvar_progresso(dados: dict[str, Any]) -> None:
    tmp = ARQUIVO_BENCHMARK.with_suffix(".tmp")
    tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(ARQUIVO_BENCHMARK)


def _rodar_amostra(
    motor: Any,
    texto: str,
    voz: str,
    velocidade: float,
    expressividade: float | None,
    rotulo: str,
    teste_id: str,
    perfil_id: str | None = None,
    perfil_nome: str | None = None,
    executar_stt: bool = True,
    max_tentativas: int = 2,
) -> dict[str, Any]:
    vel_t = velocidade
    exp_t = expressividade
    params_sup = {p["nome"] for p in motor.parametros_suportados()}
    melhor = None
    tentativas = []
    item_id = f"bm_{motor.id_motor}_{teste_id}_{voz}".replace("-", "_")[:36]

    for tent in range(1, max_tentativas + 1):
        res = motor.sintetizar(
            texto=texto,
            voz=voz,
            velocidade=vel_t,
            expressividade=exp_t if "expressividade" in params_sup else None,
        )
        arq_tmp = DIR_GERADOS / f"{item_id}_t{tent}.wav"
        sf.write(str(arq_tmp), res.audio, res.sample_rate)

        dsp = analisar_dsp(res.audio, res.sample_rate)
        stt_res = avaliar_com_stt(arq_tmp, texto, tamanho="tiny") if executar_stt else None
        nota_tec = pontuar_tecnico_objetivo(dsp, stt_res)

        tentativas.append(
            {
                "tentativa": tent,
                "velocidade": vel_t,
                "expressividade": exp_t if "expressividade" in params_sup else None,
                "tempo_geracao_ms": res.tempo_geracao_ms,
                "duracao_seg": res.duracao_seg,
                "ram_pico_mb": res.ram_pico_mb,
                "nota_tecnica": nota_tec,
                "defeitos": dsp["defeitos"],
                "wer": stt_res.get("wer") if stt_res else None,
                "transcricao": stt_res.get("texto") if stt_res else None,
            }
        )

        if melhor is None or nota_tec > melhor["nota_tecnica"]:
            if melhor and Path(melhor["arq"]).exists():
                Path(melhor["arq"]).unlink(missing_ok=True)
            melhor = {"nota_tecnica": nota_tec, "res": res, "dsp": dsp, "stt": stt_res, "arq": str(arq_tmp), "vel": vel_t, "exp": exp_t}
        else:
            arq_tmp.unlink(missing_ok=True)

        wer_ok = (not stt_res) or (not stt_res.get("disponivel")) or stt_res.get("wer", 0) <= 0.18
        if not dsp["defeitos"] and wer_ok:
            break
        if tent < max_tentativas:
            vel_t, exp_nova, ajuste = sugerir_ajuste_parametros(dsp["defeitos"], stt_res, vel_t, exp_t, tent)
            if "expressividade" in params_sup:
                exp_t = exp_nova
            tentativas[-1]["ajuste_seguinte"] = ajuste

    assert melhor is not None
    final_wav = DIR_GERADOS / f"{item_id}.wav"
    Path(melhor["arq"]).replace(final_wav)
    url_ogg = None
    caminho_ogg = None
    try:
        ogg = converter_para_ogg_opus(final_wav, DIR_GERADOS / f"{item_id}.ogg")
        url_ogg = f"/audio/gerados/{ogg.name}"
        caminho_ogg = str(ogg)
    except Exception:
        pass

    params_final = {"velocidade": melhor["vel"]}
    if "expressividade" in params_sup and melhor["exp"] is not None:
        params_final["expressividade"] = melhor["exp"]

    # Evita duplicar ID se benchmark rodar novamente
    existentes = [i for i in listar_itens("todos") if i.get("id") == item_id]
    reg = {
        "id": item_id,
        "categoria": "gerado",
        "chave_frequente": f"bench_{teste_id}" if teste_id.startswith("teste_") else None,
        "rotulo": rotulo,
        "texto": texto,
        "texto_normalizado": normalizar_texto_ptbr(texto),
        "motor": motor.id_motor,
        "motor_nome": motor.nome,
        "licenca_codigo": motor.licenca_codigo,
        "licenca_pesos": motor.licenca_pesos,
        "uso_comercial": motor.uso_comercial,
        "voz": voz,
        "perfil_id": perfil_id,
        "perfil_nome": perfil_nome or voz,
        "parametros": params_final,
        "sample_rate": melhor["res"].sample_rate,
        "duracao_seg": melhor["res"].duracao_seg,
        "tempo_geracao_ms": melhor["res"].tempo_geracao_ms,
        "rtf": round((melhor["res"].tempo_geracao_ms / 1000.0) / max(0.05, melhor["res"].duracao_seg), 2),
        "ram_antes_mb": melhor["res"].ram_antes_mb,
        "ram_pico_mb": melhor["res"].ram_pico_mb,
        "ram_depois_mb": melhor["res"].ram_depois_mb,
        "cache_hash": hash_audio_cache(texto, motor.id_motor, voz, params_final),
        "caminho_wav": str(final_wav),
        "url_wav": f"/audio/gerados/{final_wav.name}",
        "caminho_ogg": caminho_ogg,
        "url_ogg": url_ogg,
        "avaliacao_tecnica": {
            "nota_tecnica": melhor["nota_tecnica"],
            "nota_sobre": "Qualidade técnica objetiva (DSP + STT). Avaliação humana de naturalidade deve ser feita manualmente.",
            "dsp": melhor["dsp"],
            "stt": melhor["stt"],
            "tentativas": tentativas,
        },
        "identificacao_sintetica": True,
    }
    if not existentes:
        adicionar_item(reg)
    return {
        "teste_id": teste_id,
        "rotulo": rotulo,
        "motor": motor.id_motor,
        "voz": voz,
        "duracao_seg": reg["duracao_seg"],
        "tempo_geracao_ms": reg["tempo_geracao_ms"],
        "rtf": reg["rtf"],
        "ram_pico_mb": reg["ram_pico_mb"],
        "nota_tecnica": melhor["nota_tecnica"],
        "defeitos": melhor["dsp"]["defeitos"],
        "wer": melhor["stt"].get("wer") if melhor["stt"] else None,
        "correspondencia_pct": melhor["stt"].get("correspondencia_pct") if melhor["stt"] else None,
        "numeros_ok": melhor["stt"].get("numeros_ok") if melhor["stt"] else None,
        "transcricao_stt": melhor["stt"].get("texto") if melhor["stt"] else None,
        "tentativas": len(tentativas),
        "url_wav": reg["url_wav"],
        "url_ogg": reg["url_ogg"],
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--somente-pendentes", action="store_true")
    args = parser.parse_args()

    hw = detectar_hardware()
    if args.somente_pendentes and ARQUIVO_BENCHMARK.exists():
        relatorio = json.loads(ARQUIVO_BENCHMARK.read_text(encoding="utf-8"))
        relatorio["atualizado_em"] = time.strftime("%Y-%m-%d %H:%M:%S")
        relatorio["hardware"] = hw
    else:
        relatorio = {
            "executado_em": time.strftime("%Y-%m-%d %H:%M:%S"),
            "hardware": hw,
            "motores": {},
            "previews_perfis": [],
        }
    _salvar_progresso(relatorio)

    candidatos: list[tuple[Any, str, float, float | None]] = [
        (SupertonicMotor(), "M1", 1.03, 0.70),
        (KokoroMotor(), "pm_alex", 1.02, None),
        (PiperSherpaMotor(), "pt_BR-cadu-medium", 1.02, 0.50),
    ]

    for motor, voz_padrao, vel, exp in candidatos:
        ja_ok = relatorio.get("motores", {}).get(motor.id_motor, {})
        if args.somente_pendentes and ja_ok.get("resumo", {}).get("total_amostras", 0) >= 7:
            print(f"\n=== PULANDO {motor.id_motor} (já concluído: {ja_ok['resumo']['total_amostras']} amostras) ===", flush=True)
            continue

        ok, detalhe = motor.disponivel()
        print(f"\n=== MOTOR: {motor.id_motor} | disponivel={ok} | {detalhe} ===", flush=True)
        if not ok:
            relatorio["motores"][motor.id_motor] = {"disponivel": False, "motivo": detalhe, "amostras": []}
            _salvar_progresso(relatorio)
            continue

        amostras = []
        ram_base = memoria_processo_mb()
        erro_motor = None
        relatorio["motores"][motor.id_motor] = {
            "disponivel": True,
            "nome": motor.nome,
            "voz_benchmark": voz_padrao,
            "licenca_codigo": motor.licenca_codigo,
            "licenca_pesos": motor.licenca_pesos,
            "ram_base_mb": ram_base,
            "amostras": amostras,
        }
        try:
            for t in TEXTOS_TESTE_OFICIAIS:
                print(f"  -> {motor.id_motor} / {t['id']} ...", flush=True)
                usar_stt = t["id"] in {"teste_01", "teste_02", "teste_06", "teste_07"}
                m_res = _rodar_amostra(
                    motor=motor,
                    texto=t["texto"],
                    voz=voz_padrao,
                    velocidade=vel,
                    expressividade=exp,
                    rotulo=f"{t['titulo']} · {motor.nome}",
                    teste_id=t["id"],
                    executar_stt=usar_stt,
                    max_tentativas=2,
                )
                print(
                    f"     dur={m_res['duracao_seg']}s | tempo={m_res['tempo_geracao_ms']}ms | "
                    f"rtf={m_res['rtf']} | ram={m_res['ram_pico_mb']}MB | tec={m_res['nota_tecnica']} | "
                    f"wer={m_res['wer']} | defeitos={m_res['defeitos']}",
                    flush=True,
                )
                amostras.append(m_res)
                relatorio["motores"][motor.id_motor]["amostras"] = amostras
                _salvar_progresso(relatorio)
        except Exception as exc:
            erro_motor = str(exc)
            print(f"  ! ERRO no motor {motor.id_motor}: {erro_motor}", flush=True)
        finally:
            motor.descarregar()
            descarregar_whisper()
            gc.collect()

        tempos = [a["tempo_geracao_ms"] for a in amostras]
        rtfs = [a["rtf"] for a in amostras]
        notas = [a["nota_tecnica"] for a in amostras]
        picos = [a["ram_pico_mb"] for a in amostras]
        wers = [a["wer"] for a in amostras if a["wer"] is not None]
        relatorio["motores"][motor.id_motor]["resumo"] = {
            "total_amostras": len(amostras),
            "tempo_medio_ms": round(sum(tempos) / len(tempos), 1) if tempos else 0,
            "rtf_medio": round(sum(rtfs) / len(rtfs), 2) if rtfs else 0,
            "ram_pico_mb": max(picos) if picos else 0,
            "nota_tecnica_media": round(sum(notas) / len(notas), 2) if notas else 0,
            "wer_medio": round(sum(wers) / len(wers), 3) if wers else None,
            "erro": erro_motor,
        }
        _salvar_progresso(relatorio)

    # Gera previews reais dos 5 perfis masculinos (1 frase de apresentação curta cada)
    texto_preview = TEXTOS_TESTE_OFICIAIS[0]["texto"]
    mapa_motores = {
        "supertonic": SupertonicMotor(),
        "kokoro": KokoroMotor(),
        "piper_sherpa": PiperSherpaMotor(),
    }
    print("\n=== PREVIEWS DOS 5 PERFIS MASCULINOS ===", flush=True)
    for perfil in PERFIS_MASCULINOS:
        m_id = perfil["motor_preferencial"]
        motor = mapa_motores.get(m_id)
        if not motor or not motor.disponivel()[0]:
            m_id = next((k for k, m in mapa_motores.items() if m.disponivel()[0]), None)
            if not m_id:
                break
            motor = mapa_motores[m_id]
        cfg = perfil["mapeamentos"].get(m_id, {})
        print(f"  -> Perfil {perfil['id']} ({m_id} / {cfg.get('voz')}) ...", flush=True)
        try:
            prev = _rodar_amostra(
                motor=motor,
                texto=texto_preview,
                voz=cfg.get("voz", "M1"),
                velocidade=float(cfg.get("velocidade", 1.0)),
                expressividade=cfg.get("expressividade"),
                rotulo=f"Perfil: {perfil['nome']}",
                teste_id=f"perfil_{perfil['id']}",
                perfil_id=perfil["id"],
                perfil_nome=perfil["nome"],
                executar_stt=False,
                max_tentativas=1,
            )
            relatorio["previews_perfis"].append({"perfil_id": perfil["id"], **prev})
            _salvar_progresso(relatorio)
        finally:
            motor.descarregar()
            gc.collect()

    salvar_preferencias({"voz_oficial_id": "jovem_descontraido", "motor_oficial_id": "supertonic"})
    print("\nBENCHMARK CONCLUIDO!", flush=True)


if __name__ == "__main__":
    main()
