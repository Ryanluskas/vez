# Pendências e Próximos Passos — Vez Voice Studio

## 1. Avaliação Humana Obrigatória (Depende de Você)
- Os áudios já foram gerados e avaliados **tecnicamente** (DSP + STT). **Nenhuma nota de naturalidade foi inventada.**
- Acesse `http://localhost:3001/voz`, ouça os 26 áudios reais no **Comparador** e na **Galeria de vozes**, e marque cada um como `Excelente`, `Natural`, `Aceitável`, `Robótico`, `Ruim` ou `Descartar`.
- Selecione a **Voz Oficial do Vez** na Galeria após ouvir os 5 perfis masculinos.

## 2. Limitações Honestas do Hardware Atual (i3-3220, 8 GB RAM, sem AVX2)
1. **Sotaque goiano leve:** nenhum dos 3 motores CPU locais atuais (`Supertonic-3`, `Kokoro-82M`, `Piper`) possui controle explícito de sotaque regional goiano. Eles entregam `pt-BR` geral. Esse refino ficará disponível após o upgrade para GPU dedicada com **Qwen3-TTS VoiceDesign** (`Apache-2.0`) ou **Chatterbox Multilingual pt-BR** (`MIT`).
2. **Latência em CPU:** Supertonic-3 (`1,32x` RTF) e Kokoro-82M (`2,09x` RTF) demoram ~`14–16s` por frase curta. Use a pré-geração das 5 mensagens frequentes na aba **Biblioteca** para economizar processamento.
3. **Pequenas nuances fonéticas observadas pelo STT:**
   - **Kokoro-82M** no Teste 01: *"Vez"* soou próximo de *"vejo"* e *"Oi"* próximo de *"Ou"*.
   - **Piper `cadu`** no Teste 01: *"Capital Cred"* soou próximo de *"capital C"*; no Teste 06: *"centavos"* soou próximo de *"sentados"* para o `whisper-tiny`.
   - **Supertonic-3** teve a melhor transcrição nos Testes 01 e 07 (`WER = 0,000`).
4. **Comparador do Teste 06 (números vs extenso):** aprimorar `normalizar_para_comparacao()` em `voz/normalizador_ptbr.py` para expandir algarismos retornados pelo Whisper (`6.955`, `53`) ao calcular WER, evitando falsa penalidade quando o áudio está correto.

## 3. Pendências de Integração com WhatsApp Real (Quando Autorizar)
- Plugar `criarOrquestradorVozHibrido()` ao fluxo real de envio (`motor/src/fluxo.js` / `evolution/cliente.js` `sendWhatsAppAudio`) **somente após** você aprovar uma voz oficial na Galeria e autorizar o piloto de áudio.
- Criar fluxo no painel para o consultor ouvir e clicar **Aprovar e Enviar Áudio** antes do disparo de qualquer apresentação contendo valores financeiros.

## 4. Plano Pós-Upgrade (Ryzen 7 5700X + GPU Dedicada ≥ 6–8 GB VRAM)
- Instalar PyTorch com CUDA + pesos de **Qwen3-TTS 0.6B (`Apache-2.0`)** e **Chatterbox Multilingual pt-BR (`MIT`)** reutilizando os adaptadores já criados em `voz/motores/upgrade_stub.py`.
- Executar novamente o benchmark com os mesmos Testes 01–07 e comparar diretamente com as amostras atuais da biblioteca.
- Opcional: subir o verificador STT de `whisper-tiny` para `whisper-small` ou `whisper-medium` para auditar pronúncia com precisão ainda maior.
