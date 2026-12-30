# Benchmark de Hardware e Execução — Vez Voice Studio

> Dados **100% reais**, medidos diretamente nesta máquina em 28/12/2026. Nenhuma métrica foi simulada ou estimada como resultado de execução.

## 1. Hardware Diagnosticado

| Recurso | Valor Medido |
|---|---|
| **Sistema Operacional** | Microsoft Windows 10 IoT Enterprise LTSC (`10.0.19044`) |
| **CPU** | Intel Core i3-3220 @ 3.30 GHz (Ivy Bridge, 2 núcleos físicos / 4 threads) |
| **AVX / AVX2** | `PF_AVX = True` · **`PF_AVX2 = False`** |
| **Memória RAM** | 8,0 GB total (`8.257.700 KB`) · ~1,4 GB livre com WSL2/Docker/IDE/Painel ativos |
| **GPU** | NVIDIA GeForce GT 420 (2 GB Fermi, sem CUDA moderno) + Intel HD Graphics |
| **Armazenamento** | `C:` 26,37 GB livres · `D:` 167,34 GB livres (todo o ambiente `voz/` ficou em `D:`) |
| **Python utilizado** | Python 3.11.4 (64-bit) isolado via `uv` em `voz/.venv` |
| **FFmpeg** | `imageio-ffmpeg` 0.8.2 (`ffmpeg 9.0.2`, conversão WAV → OGG Opus `libopus 32k voip`) |

> Atenção: o `py` padrão do Windows apontava para Python 3.14 **32-bit**. Por isso o ambiente `voz/.venv` foi criado explicitamente com **Python 3.11.4 64-bit**.

## 2. Teste Crítico de Compatibilidade Sem AVX2

| Runtime / Pacote | Versão Testada | Resultado no i3-3220 (sem AVX2) |
|---|---|---|
| `onnxruntime` | `1.32.0` | **APROVADO** — sessão `MatMul` executou com `exit code 0`, `max_err = 0.0` |
| `supertonic` | `1.3.1` (`supertonic-3`) | **APROVADO** — inferência ONNX CPU estável em 7/7 testes |
| `kokoro-onnx` + `espeakng-loader` | `0.7.0` / `0.2.4` | **APROVADO** — inferência ONNX CPU estável em 7/7 testes (zero instalação admin) |
| `sherpa-onnx` | `2.0.4` | **APROVADO com ajuste** — wheel 2.0.x removeu frontend C `espeak` embutido; resolvido com `phonemizer` + `espeakng-loader` → `GenerationConfig.phoneme_codepoints` (100% de cobertura de fonemas) |
| `faster-whisper` + `ctranslate2` | `1.2.1` / `4.9.5` | **APROVADO** — `whisper-tiny int8` CPU rodou limpo como verificador STT independente |

## 3. Espaço em Disco Ocupado (`D:\01_Projetos\Programacao\Bots_Automacoes\vez\voz\modelos\`)

| Componente | Tamanho em Disco |
|---|---|
| `supertonic` (`supertonic-3`) | `384,8 MB` |
| `kokoro` (`kokoro-v1.0.onnx` + `voices-v1.0.bin`) | `337,4 MB` |
| `piper` (`cadu`, `faber`, `jeff` medium + `espeak-ng-data`) | `231,8 MB` |
| `whisper` (`faster-whisper-tiny` int8) | `74,6 MB` |
| `biblioteca/gerados` (26 WAV + 26 OGG Opus) | `15,7 MB` |
| **Total de pesos + amostras** | **`~1,04 GB`** |

## 4. Resultados Completos — Testes 01 a 07

Configuração de proteção de RAM: **1 modelo carregado por vez**, fila sequencial, `intra_op_num_threads=2`, `gc.collect()` na troca de motor. O STT independente (`faster-whisper-tiny int8`) foi executado nos Testes 01, 02, 06 e 07.

### 4.1. Supertonic-3 (`M1`, `speed=1.03`, `expressividade=0.70`)
- **Resumo:** 7 amostras · Tempo médio **`14.024,8 ms`** · RTF médio **`1,32x`** · RAM pico **`675,7 MB`** · Nota técnica objetiva (DSP+STT) **`9,49/10`** · WER médio bruto **`0,102`**

| Teste | Duração | Tempo | RTF | RAM Pico | Nota Técnica | WER Bruto | Tentativas | Defeitos DSP |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Teste 01 (Apresentação) | 12,61s | 18.947,2 ms | 1,50x | 522,0 MB | **10,0** | **0,000** | 1 | nenhum |
| Teste 02 (Espontânea) | 8,99s | 12.537,9 ms | 1,39x | 671,6 MB | 9,78 | 0,045 | 1 | nenhum |
| Teste 03 (Simulação) | 13,03s | 16.333,8 ms | 1,25x | 674,1 MB | **10,0** | — | 1 | nenhum |
| Teste 04 (Objeção) | 10,59s | 13.042,8 ms | 1,23x | 674,9 MB | **10,0** | — | 1 | nenhum |
| Teste 05 (Documentação) | 10,94s | 14.861,6 ms | 1,36x | 675,4 MB | **10,0** | — | 1 | nenhum |
| Teste 06 (Valores R$ 6.955,53) | 9,68s | 12.342,5 ms | 1,28x | 675,2 MB | 6,68* | 0,364* | 2 | nenhum |
| Teste 07 (Informal) | 8,15s | 10.107,9 ms | 1,24x | 675,7 MB | **10,0** | **0,000** | 1 | nenhum |

> \* **Nota transparente sobre o Teste 06:** o STT `whisper-tiny` transcreveu *"6.900 e 50 e 5 reais e 50 e 3 sentavos"* (numerais em vez de extenso). O valor **R$ 6.955,53** foi pronunciado corretamente; a penalidade de WER bruto veio da diferença de grafia dígitos vs extenso no comparador.

### 4.2. Kokoro-82M (`pm_alex`, `speed=1.02`, Apache 2.0)
- **Resumo:** 7 amostras · Tempo médio **`16.359,2 ms`** · RTF médio **`2,09x`** · RAM pico **`787,3 MB`** · Nota técnica objetiva **`8,99/10`** · WER médio bruto **`0,178`**

| Teste | Duração | Tempo | RTF | RAM Pico | Nota Técnica | WER Bruto | Tentativas | Defeitos DSP |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Teste 01 (Apresentação) | 9,00s | 18.496,7 ms | 2,06x | 652,3 MB | 9,23 | 0,154 | 1 | nenhum |
| Teste 02 (Espontânea) | 5,89s | 10.842,6 ms | 1,84x | 776,6 MB | 9,54 | 0,091 | 2 | nenhum |
| Teste 03 (Simulação) | 9,43s | 16.904,1 ms | 1,79x | 781,5 MB | 9,00 | — | 2 | `instabilidade_timbre` |
| Teste 04 (Objeção) | 8,60s | 16.103,0 ms | 1,87x | 786,4 MB | **10,0** | — | 2 | nenhum |
| Teste 05 (Documentação) | 8,30s | 16.889,6 ms | 2,03x | 787,2 MB | **10,0** | — | 1 | nenhum |
| Teste 06 (Valores R$ 6.955,53) | 8,17s | 23.700,6 ms | 2,90x | 787,3 MB | 5,46* | 0,409* | 2 | `instabilidade_timbre` |
| Teste 07 (Informal) | 5,38s | 11.578,1 ms | 2,15x | 787,1 MB | 9,71 | 0,059 | 1 | nenhum |

> \* **Transcrição Whisper do Teste 06:** *"Na primeira possibilidade, o valor líquido estimado seria de 6,955 reais e 50 e 3 centavos."* — pronúncia numérica correta. No Teste 01, *"Vez"* foi entendido como *"vejo"* e *"Oi"* como *"Ou"*.

### 4.3. Piper pt-BR via Sherpa-ONNX (`pt_BR-cadu-medium`, `speed=1.02`, `noise_scale=0.50`, `noise_w=0.333`, Apache 2.0 + CC0)
- **Resumo:** 7 amostras · Tempo médio **`1.818,2 ms`** · RTF médio **`0,26x` (~3,8x mais rápido que tempo real)** · RAM pico **`470,5 MB`** · Nota técnica objetiva **`8,79/10`** · WER médio bruto **`0,198`**

| Teste | Duração | Tempo | RTF | RAM Pico | Nota Técnica | WER Bruto | Tentativas | Defeitos DSP |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Teste 01 (Apresentação) | 8,18s | 2.273,3 ms | 0,28x | 323,2 MB | 8,23 | 0,154 | 2 | `instabilidade_timbre` |
| Teste 02 (Espontânea) | 5,26s | 1.304,7 ms | 0,25x | 459,3 MB | 9,32 | 0,136 | 1 | nenhum |
| Teste 03 (Simulação) | 8,53s | 2.018,7 ms | 0,24x | 459,6 MB | 9,00 | — | 2 | `instabilidade_timbre` |
| Teste 04 (Objeção) | 7,70s | 2.002,3 ms | 0,26x | 457,3 MB | **10,0** | — | 1 | nenhum |
| Teste 05 (Documentação) | 7,12s | 2.197,0 ms | 0,31x | 446,6 MB | **10,0** | — | 1 | nenhum |
| Teste 06 (Valores R$ 6.955,53) | 7,35s | 1.650,2 ms | 0,22x | 463,7 MB | 6,00* | 0,500* | 2 | nenhum |
| Teste 07 (Informal) | 5,39s | 1.281,2 ms | 0,24x | 470,5 MB | 9,00 | **0,000** | 2 | `instabilidade_timbre` |

> \* **Transcrição Whisper do Teste 06:** *"Na primeira possibilidade, o valor líquido estimado seria de 6.955 reais e 53 sentados."* (pronunciou os números certos; *"centavos"* soou ligeiramente como *"sentados"* para o `whisper-tiny`, e *"Capital Cred"* no Teste 01 soou como *"capital C"*).

## 5. Previews dos 5 Perfis Masculinos (Galeria)

| Perfil | Motor | Voz | Duração | Tempo | RTF | Nota Técnica | Defeitos |
|---|---|---|---:|---:|---:|---:|---|
| Jovem e Descontraído | `supertonic` | `M1` | 12,54s | 15.819,6 ms | 1,26x | **10,0** | nenhum |
| Jovem e Confiante | `kokoro` | `pm_alex` | 9,00s | 17.883,6 ms | 1,99x | **10,0** | nenhum |
| Grave e Tranquilo | `kokoro` | `pm_santa` | 9,28s | 16.693,1 ms | 1,80x | **10,0** | nenhum |
| Simpático e Comunicativo | `supertonic` | `M4` | 12,05s | 15.254,2 ms | 1,27x | 9,0 | `instabilidade_timbre` |
| Casual com Leve Sotaque Regional | `supertonic` | `M5` | 13,24s | 17.178,8 ms | 1,30x | **10,0** | nenhum |

> **Nota sobre naturalidade:** a nota técnica (`0–10`) mede **exclusivamente** qualidade de sinal DSP e fidelidade de transcrição STT. **A avaliação de naturalidade humana, empatia e proximidade do sotaque goiano deve ser feita por você ouvindo as amostras no Vez Voice Studio.**
