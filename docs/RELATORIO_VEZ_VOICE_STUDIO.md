# Relatório Final — Vez Voice Studio

## 1. Resumo Executivo

Foi pesquisado, instalado, testado em hardware real, integrado ao motor e publicado localmente no painel o módulo **Vez Voice Studio** (`/voz`), operando **100% localmente** em `D:\01_Projetos\Programacao\Bots_Automacoes\vez\voz\`, sem serviços pagos, sem clonagem de terceiros e sem uso dos áudios antigos do ChatGPT.

- **3 motores comerciais compatíveis** funcionaram no Intel Core i3-3220 (8 GB RAM, **sem AVX2**): **Supertonic-3**, **Kokoro-82M** e **Piper pt-BR via Sherpa-ONNX 2.0**.
- **26 áudios reais** foram gerados (7 Testes Oficiais × 3 motores + 5 previews de perfis masculinos), todos salvos em **WAV + OGG Opus (WhatsApp PTT)** (`52` arquivos, `15,7 MB`).
- **Autoavaliação objetiva** rodando com DSP (`numpy`/`scipy`) + **STT independente (`faster-whisper-tiny int8`)** sem erros de AVX2.
- **3 motores GPU-first (`MIT`/`Apache-2.0`)** já possuem adaptadores arquiteturais plugáveis para o upgrade Ryzen 7 5700X + GPU dedicada.
- **4 soluções com licença incompatível/restritiva** (`F5-TTS` weights NC, `Fish-Speech` NC, `VoiceStudio` AGPL+NC, `KittenTTS` teto comunitário) foram explicitamente bloqueadas para uso comercial.

## 2. Arquitetura Implementada

### 2.1. Serviço Local de Voz (`voz/` — FastAPI em `127.0.0.1:8090`)
- [config.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/config.py) — detecção real de hardware (AVX/AVX2, RAM, CUDA), catálogo de licenças e os 7 textos oficiais.
- [normalizador_ptbr.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/normalizador_ptbr.py) — conversão de moedas (`R$ 6.955,53`), percentuais, siglas (`INSS`, `CNPJ`, `CET`, `IOF`, `CapitalCred` → `Capital Cred`).
- [supertonic_motor.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/motores/supertonic_motor.py) — Supertonic-3 (`M1`–`M5`, `velocidade`, `expressividade`).
- [kokoro_motor.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/motores/kokoro_motor.py) — Kokoro-82M (`pm_alex`, `pm_santa` + blends vetoriais SLERP originais).
- [piper_motor.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/motores/piper_motor.py) — Piper pt-BR (`cadu`, `faber`, `jeff` **CC0**) via Sherpa-ONNX 2.0 + `phonemizer` (`espeakng-loader`).
- [upgrade_stub.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/motores/upgrade_stub.py) — adaptadores `Chatterbox-pt-br`, `Qwen3-TTS` e `CosyVoice` prontos para GPU.
- [perfis.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/perfis.py) — 5 perfis masculinos originais com nota honesta sobre limitação de sotaque goiano em CPU.
- [avaliacao.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/avaliacao.py) — DSP objetivo (dBFS, clipping, silêncio, SNR, cortes, estabilidade espectral, waveform 96 picos) + comparação WER/numérica + loop de até 3 tentativas.
- [stt.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/stt.py) — Faster-Whisper `tiny int8` sob demanda e descarregável.
- [conversor.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/conversor.py) — WAV → OGG Opus (`libopus 32k voip`) via `imageio-ffmpeg`.
- [biblioteca.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/biblioteca.py) — índice JSON, cache exato SHA-256, avaliação humana e 5 mensagens comerciais frequentes.
- [servidor.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/servidor.py) — API REST com lock sequencial (1 modelo por vez), cancelamento e proteção contra path traversal.
- [executar_benchmark.py](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/voz/executar_benchmark.py) — benchmark resumível (`--somente-pendentes`).

### 2.2. Integração Híbrida no Motor (`motor/src/voz/`)
- [cliente_voz.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/voz/cliente_voz.js) — cliente HTTP desacoplado (`VEZ_VOZ_URL`).
- [hibrido.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/src/voz/hibrido.js) — prioridade: (1) áudio original do consultor, (2) cache aprovado exato, (3) geração dinâmica com **validação financeira obrigatória** contra simulação validada, exigência de **aprovação humana** + aviso de **voz sintética** + **condições por escrito**, (4) fallback automático para texto se o serviço estiver offline ou qualidade técnica < `4,5`.
- Testes: [vez_voice.test.js](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/motor/test/vez_voice.test.js) — **`5/5` passaram**.

### 2.3. Painel Web (`http://localhost:3001/voz`)
- [Rail.tsx](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/components/painel/Rail.tsx) — adicionado item **Vez Voice Studio**.
- [route.ts](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/app/api/voz/[...rota]/route.ts) — proxy autenticado (`usuarioAtual()`) com streaming de áudio e upload multipart.
- [page.tsx](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/app/(painel)/voz/page.tsx) e [VoiceStudioCliente.tsx](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/painel/components/voz/VoiceStudioCliente.tsx) — abas **Estúdio**, **Galeria de vozes**, **Comparador A/B** e **Biblioteca**, exibindo somente parâmetros realmente suportados por cada modelo, onda sonora real, download WAV/OGG e classificação manual (`Excelente`, `Natural`, `Aceitável`, `Robótico`, `Ruim`, `Descartar`).

## 3. Segurança e Privacidade Preservadas
- Nenhum envio real pelo WhatsApp, nenhum cliente real, nenhum deploy, nenhum push, nenhuma alteração no banco de produção.
- `.gitignore` atualizado para ignorar `voz/.venv/`, `voz/modelos/`, `voz/cache/`, `voz/hf_cache/`, `voz/uv_cache/`, `voz/biblioteca/gerados/`, `voz/biblioteca/originais/`, `voz/biblioteca/pregerados/` e `voz/*.log`.
- Todos os áudios financeiros exigem lastro explícito na simulação validada + aprovação humana + aviso de síntese + condições por escrito.

## 4. Documentos Relacionados
- [BENCHMARK_HARDWARE_VOZ.md](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/docs/BENCHMARK_HARDWARE_VOZ.md)
- [COMPARATIVO_MODELOS_VOZ.md](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/docs/COMPARATIVO_MODELOS_VOZ.md)
- [PENDENCIAS_VOZ.md](file:///D:/01_Projetos/Programacao/Bots_Automacoes/vez/docs/PENDENCIAS_VOZ.md)
