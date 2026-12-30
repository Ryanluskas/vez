# Comparativo de Modelos de Voz — Vez Voice Studio

> Matriz técnica e jurídica auditada em 28/12/2026 com foco em **português brasileiro (`pt-BR`)**, **execução local**, **uso comercial na CapitalCred** e **compatibilidade com Intel Core i3-3220 (8 GB RAM, sem AVX2)**.

## 1. Tabela Comparativa Principal

| Modelo | Português BR | RAM | Tempo | Qualidade | Licença |
|---|---|---|---|---|---|
| **Supertonic-3** (`Supertone/supertonic-3`) | Sim (nativo, 5 vozes masc. `M1`–`M5`) | **675,7 MB pico** (CPU ONNX) | **14,0s médio** (RTF `1,32x`) | Técnica **9,49/10** · WER `0,102` (0,0 em T01/T07) · *aguarda avaliação humana* | Código **MIT** / Pesos **OpenRAIL-M** (comercial c/ cláusulas) |
| **Kokoro-82M** (`kokoro-onnx` + blends SLERP) | Sim (nativo, `pm_alex`, `pm_santa` + 3 blends) | **787,3 MB pico** (CPU ONNX) | **16,4s médio** (RTF `2,09x`) | Técnica **8,99/10** · WER `0,178` · *aguarda avaliação humana* | Código **Apache-2.0** / Pesos **Apache-2.0** (100% livre) |
| **Piper pt-BR via Sherpa-ONNX** (`cadu`/`faber`/`jeff`) | Sim (nativo, 22,05 kHz) | **470,5 MB pico** (CPU ONNX) | **1,8s médio** (RTF **`0,26x`**) | Técnica **8,79/10** · WER `0,198` · dicção mais seca em `Capital Cred`/`centavos` | Runtime **Apache-2.0** / Vozes **CC0** (`MODEL_CARD` verificado) |
| **Chatterbox Multilingual pt-BR** (`ResembleAI`) | Sim (fine-tune `pt-BR`) | 8–16 GB RAM + **6–12 GB VRAM** | Não testado (sem GPU) | Alta referência pública de expressividade | **MIT** (código e pesos) |
| **Qwen3-TTS 0.6B** (`CustomVoice`/`VoiceDesign`) | Sim (`pt` nativo) | 8 GB RAM + **4–6 GB VRAM** | Não testado (sem GPU) | Voz original por texto (VoiceDesign) | **Apache-2.0** (código e pesos) |
| **CosyVoice** (`FunAudioLLM`) | Sim (versões recentes) | **6+ GB VRAM** recomendada | Não testado (sem GPU) | Alta expressividade multilíngue | **Apache-2.0** |
| **F5-TTS** (pesos oficiais Emilia) | Sim (zero-shot) | CPU/GPU | **Bloqueado** | Não testado | Código MIT / Pesos **CC-BY-NC-4.0** |
| **Fish-Speech** | Sim | GPU recomendada | **Bloqueado** | Não testado | Pesos restritivos / **NC** |
| **VoiceStudio** (`debpalash/VoiceStudio`) | Sim (`pt-BR`/`pt-PT`) | App desktop + Python | **Bloqueado** | Não testado | **AGPL-3.0** + backends incluem pesos NC (OmniVoice) |
| **KittenTTS** | Sim (multilíngue) | CPU leve | **Não adotado** | Não testado | Pesos sob **Stellon Community License** (teto receita/registro) |

## 2. Classificação Oficial de Cada Alternativa

- **Funciona no computador atual:**
  - **Supertonic-3** (`M1`–`M5`) — melhor equilíbrio entre dicção `pt-BR` (`WER 0,0` em T01 e T07), 5 vozes masculinas originais e RAM segura (`675,7 MB`).
  - **Kokoro-82M** (`pm_alex`, `pm_santa` + 3 blends vetoriais SLERP) — licença mais limpa (`Apache-2.0` integral), timbre grave agradável em `pm_santa`.
  - **Piper pt-BR via Sherpa-ONNX** (`cadu`, `faber`, `jeff`) — campeão absoluto em velocidade (`RTF 0,26x`, ~4x mais rápido que tempo real) e RAM (`470,5 MB`), com `MODEL_CARD` **CC0**.
- **Funciona com limitações:**
  - Nenhum dos três motores CPU oferece **controle explícito de sotaque goiano leve**. Eles entregam `pt-BR` geral (o perfil *Casual com Leve Sotaque Regional* usa variação de cadência/timbre, sem garantia de sotaque regional fiel).
  - Supertonic (`1,32x`) e Kokoro (`2,09x`) são mais lentos que tempo real no i3-3220; para atendimento fluido, **pré-geração + cache SHA-256** são essenciais.
- **Requer GPU dedicada (adaptadores já prontos em `voz/motores/upgrade_stub.py`):**
  - **Chatterbox Multilingual pt-BR** (MIT)
  - **Qwen3-TTS 0.6B CustomVoice/VoiceDesign** (Apache-2.0)
  - **CosyVoice** (Apache-2.0)
- **Licença incompatível / bloqueado para operação empresarial:**
  - **F5-TTS** (pesos oficiais `CC-BY-NC-4.0`)
  - **Fish-Speech** (pesos restritivos/NC)
  - **VoiceStudio** (`AGPL-3.0` + OmniVoice NC)
  - **KittenTTS** (licença comunitária com teto/registro)
- **Não testado no hardware atual:** Chatterbox, Qwen3-TTS, CosyVoice (preservando estabilidade da máquina de 8 GB RAM sem GPU).

## 3. Recomendação Honesta: Agora vs Pós-Upgrade

### Melhor alternativa **atualmente** (i3-3220, 8 GB RAM, sem AVX2)
- **Qualidade de pronúncia `pt-BR` + variedade de timbres masculinos:** **Supertonic-3** (com **Kokoro-82M `pm_alex`/`pm_santa`** como alternativa Apache-2.0 pura).
- **Respostas rápidas / baixo consumo de CPU e RAM:** **Piper pt-BR `cadu` via Sherpa-ONNX 2.0** (`1,8s` médio, `470 MB` RAM).
- **Estratégia recomendada hoje:** **sistema híbrido** — pré-gerar as 5 mensagens frequentes, manter cache SHA-256, e usar **avaliação humana no Vez Voice Studio** antes de enviar qualquer áudio em atendimento real.

### Melhor alternativa **após o upgrade** (Ryzen 7 5700X + GPU dedicada ≥ 6–8 GB VRAM)
1. **Qwen3-TTS 0.6B VoiceDesign (`Apache-2.0`)** para criar uma voz masculina jovem-adulta **100% sintética e original**, podendo descrever diretamente *"jovem goiano, 22 anos, natural de WhatsApp, leve sotaque goiano"* sem clonar ninguém.
2. **Chatterbox Multilingual pt-BR (`MIT`)** caso deseje máxima expressividade emocional em `pt-BR` usando uma referência própria gravada por você (ou licenciada).
