"""Testes reais locais de processamento de voz (zero API paga, zero WhatsApp)."""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import biblioteca as bib
import config
from conversor import analisar_conversao_wav_vs_ogg, converter_para_ogg_opus


def testar_conversao_single_pass_sem_clipping() -> None:
    amostras = [
        config.DIR_GERADOS / "gemini_tts_01_apresentacao.wav",
        config.DIR_GERADOS / "gemini_tts_02_espontaneo.wav",
        config.DIR_GERADOS / "bm_supertonic_teste_01_M1.wav",
        config.DIR_GERADOS / "bm_piper_sherpa_teste_07_pt_BR_cadu_.wav",
    ]
    existentes = [p for p in amostras if p.exists()]
    assert len(existentes) >= 2, "Nenhuma amostra WAV real encontrada em voz/biblioteca/gerados/"

    print("=== TESTE REAL WAV -> OGG/OPUS (COM LIMITER TRANSPARENTE, ZERO RUÍDO) ===")
    with tempfile.TemporaryDirectory(prefix="vez_voz_test_") as td:
        tmp = Path(td)
        for wav in existentes:
            ogg = tmp / f"{wav.stem}.ogg"
            converter_para_ogg_opus(wav, ogg, bitrate="64k")
            comp = analisar_conversao_wav_vs_ogg(wav, ogg)
            assert comp["ok"], f"Falha na comparação WAV/OGG: {comp}"
            assert comp["ogg"]["taxa_clipping_pct"] == 0.0, (
                f"Clipping detectado em {wav.name}: {comp['ogg']['taxa_clipping_pct']}%"
            )
            assert comp["ogg"]["pico_dbfs"] <= -0.5, (
                f"Pico alto demais após Opus em {wav.name}: {comp['ogg']['pico_dbfs']} dBFS"
            )
            assert comp["delta_duracao_seg"] <= 0.05, (
                f"Corte ou variação de duração em {wav.name}: {comp['delta_duracao_seg']}s"
            )
            print(
                f"  OK {wav.name}: WAV peak={comp['wav']['pico_dbfs']} dBFS rms={comp['wav']['rms_dbfs']} "
                f"({comp['wav']['bytes']}B) -> OGG peak={comp['ogg']['pico_dbfs']} dBFS "
                f"rms={comp['ogg']['rms_dbfs']} clip={comp['ogg']['taxa_clipping_pct']}% "
                f"({comp['ogg']['bytes']}B, {comp['razao_compressao']}x, Δdur={comp['delta_duracao_seg']}s)"
            )


def testar_biblioteca_aprovacao_explicita_e_oficial() -> None:
    print("=== TESTE REAL BIBLIOTECA (APROVAÇÃO EXPLÍCITA, REJEIÇÃO E OFICIAL) ===")
    orig_arq = bib.ARQUIVO_BIBLIOTECA
    with tempfile.TemporaryDirectory(prefix="vez_bib_test_") as td:
        tmp = Path(td)
        bib.ARQUIVO_BIBLIOTECA = tmp / "indice.json"
        wav_fake = tmp / "sample.wav"
        wav_fake.write_bytes(b"RIFF")
        try:
            i_gerado = bib.adicionar_item(
                {
                    "id": "g1",
                    "categoria": "gerado",
                    "status": "gerado",
                    "cache_hash": "hash_g1",
                    "caminho_wav": str(wav_fake),
                    "texto": "Texto gerado não aprovado",
                }
            )
            assert bib.buscar_cache_aprovado("hash_g1") is None, "Não pode reutilizar 'gerado' como aprovado!"

            i_rej = bib.atualizar_avaliacao(i_gerado["id"], "robotico")
            assert i_rej and i_rej["status"] == "rejeitado"
            assert bib.esta_rejeitado_no_cache("hash_g1") is True

            i_orig = bib.adicionar_item(
                {
                    "id": "o1",
                    "categoria": "original",
                    "status": "pendente_aprovacao",
                    "finalidade_comercial": "apresentacao",
                    "caminho_wav": str(wav_fake),
                    "texto": "Oi, tudo bem? Aqui é o Ryan.",
                }
            )
            try:
                bib.definir_original_oficial(i_orig["id"], "apresentacao")
                raise AssertionError("Não deve permitir marcar pendente como oficial!")
            except ValueError:
                pass

            bib.atualizar_avaliacao(i_orig["id"], "excelente")
            of = bib.definir_original_oficial(i_orig["id"], "apresentacao")
            assert of and of["oficial"] is True and of["status"] == "aprovado"
            assert bib.item_explicitamente_aprovado(of) is True

            # Ao reprovar, perde status oficial automaticamente
            rep = bib.atualizar_avaliacao(i_orig["id"], "rejeitado")
            assert rep and rep["oficial"] is False and rep["status"] == "rejeitado"
            print("  OK aprovação explícita, bloqueio de robótico/rejeitado e oficial validados!")
        finally:
            bib.ARQUIVO_BIBLIOTECA = orig_arq


if __name__ == "__main__":
    testar_conversao_single_pass_sem_clipping()
    testar_biblioteca_aprovacao_explicita_e_oficial()
    print("TODOS OS TESTES LOCAIS DE QUALIDADE DE VOZ PASSARAM!")
