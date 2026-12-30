# Vez Voice — Auditoria Completa de Qualidade (V2)

**Data:** 2026-12-30  
**Escopo:** Revisão completa de `motor/src/escuta.js`, `motor/src/voz/politica_canal.js`, `motor/src/voz/hibrido.js`, `motor/src/voz/persistencia_audio.js`, serviço Python (`voz/`) e painel (`painel/components/voz/VoiceStudioCliente.tsx`).  
**Restrições respeitadas:** Zero chamadas a APIs pagas, zero mensagens enviadas ao WhatsApp, zero ruído/chiado artificial adicionado, zero alteração em banco de produção e zero push.

---

## 1. Diagnóstico Encontrado (Causa Raiz)

1. **Gravações originais ignoradas no modo `seletivo`:** `motor/src/escuta.js` só consultava `/biblioteca?categoria=original` quando `modoVoz === "somente_originais"`, impedindo uso prioritário da voz real do Ryan no modo padrão (`seletivo`).
2. **"Não rejeitado" tratado como aprovado:** `motor/src/voz/hibrido.js`, `motor/src/escuta.js` e `voz/biblioteca.py` (`buscar_cache_aprovado`) aceitavam `status !== "rejeitado"` ou `status == "gerado"` como elegíveis para reutilização automática.
3. **Correspondência rígida por texto literal:** `escuta.js` exigia igualdade exata da transcrição com o rascunho para localizar uma gravação original, sem validar compatibilidade semântica nem bloquear dados factuais incompatíveis (nome diferente na transcrição, valor monetário/taxa/prazo/CPF ou banco conflitante).
4. **Overshoot / clipping na conversão WAV → OGG/Opus:** A análise real dos pares em `voz/biblioteca/gerados/` mostrou pico de **`+0,27 dBFS` e `0,002%` de clipping** em `gemini_tts_01_apresentacao.ogg` (partindo de WAV em `-1,01 dBFS`), além de **`-0,20 dBFS`** em `gemini_tts_02_espontaneo.ogg`.
5. **Inconsistência de normalização e metadados:** `normalizador_ptbr.py` convertia `Ryan` para `"Rian"` enquanto `gemini_tts_motor.py` usava `"Rían"`; `config.py` ainda citava `voice_jfk4m819bdln` em vez de `voice_5e26whak38o9`.
6. **Lacunas no controle de concorrência/repetição:** faltavam trava síncrona antes da síntese (prevenindo duas gerações simultâneas para o mesmo evento), liberação segura em falha **pré-envio** (permitindo fallback para texto autorizado) e checagem explícita impedindo texto de duplicar áudio já em trânsito/enviado/incerto.
7. **Estado atual da biblioteca local (`voz/biblioteca/indice.json`):** 35 itens totais (`33 generated`, `1 motor_atendimento`, `1 teste_pronuncia`; `34 status=gerado`, `1 status=rejeitado/robotico`; **0 gravações originais do Ryan enviadas até o momento**).

---

## 2. Pipeline Completo Auditado

```text
Texto → Normalização PT-BR (normalizador_ptbr.py / _limpar_texto_gemini_tts)
      → Seleção de Modelo & Perfil (Gemini 3.8 Flash TTS · voice_5e26whak38o9 / Supertonic / Kokoro / Piper)
      → Geração WAV (24 kHz Gemini / 44.1 kHz Supertonic / 22.05 kHz Piper)
      → Conversão Single-Pass OGG/Opus 48 kHz mono 64 kbps + alimiter=-1.5 dBFS (conversor.py)
      → Envio Evolution API (encoding: false para OGG já pronto — zero dupla compressão Opus→Opus)
      → Reprodução final WhatsApp PTT
```

- **Dupla compressão:** verificada e evitada — em `motor/src/evolution/cliente.js`, arquivos `ogg` seguem com `encoding: false` (pass-through).
- **Ruído/chiado artificial:** **zero** adicionado. O limiter `alimiter=limit=0.84:attack=5:release=50:level=disabled` atua apenas em picos > `-1,5 dBFS` (fallback `volume=-1.5dB` caso a build não suporte `alimiter`).
- **Transparência sobre voz sintetizada:** preservada via `AVISO_AUDIO_SINTETICO` em `hibrido.js`, bloqueio de áudio sintético em respostas de identidade/robô em `politica_canal.js` e campo `identificacao_sintetica`.

---

## 3. Comparação Real WAV Original vs OGG/Opus Final (Antes × Depois)

Medições reais executadas localmente sobre arquivos existentes em `voz/biblioteca/gerados/` (zero chamada de API externa):

| Arquivo | WAV Pico / RMS / Bytes | OGG **Antes** (Pico / Clip) | OGG **Depois** (`alimiter` 64k) | Compressão | Δ Duração |
|---|---|---|---|---|---|
| `gemini_tts_01_apresentacao.wav` | `-1,01` / `-15,84 dBFS` / `447.920 B` | **`+0,27 dBFS` / `0,002%`** | **`-1,17 dBFS` / `0,0%`** (`rms -15,86 dBFS`, `90.174 B`) | `4,97×` | `0,0s` |
| `gemini_tts_02_espontaneo.wav` | `-1,46` / `-16,03 dBFS` / `568.880 B` | `-0,20 dBFS` / `0,0%` | **`-1,05 dBFS` / `0,0%`** (`rms -16,03 dBFS`, `116.188 B`) | `4,90×` | `0,0s` |
| `bm_supertonic_teste_01_M1.wav` | `-5,81` / `-25,55 dBFS` / `1.112.108 B` | `-6,49 dBFS` / `0,0%` | **`-5,59 dBFS` / `0,0%`** (`rms -25,54 dBFS`, `108.535 B`) | `10,25×` | `0,0s` |
| `bm_piper_sherpa_teste_07_pt_BR_cadu_.wav` | `-4,79` / `-23,17 dBFS` / `237.804 B` | `-4,96 dBFS` / `0,0%` | **`-4,72 dBFS` / `0,0%`** (`rms -23,16 dBFS`, `49.936 B`) | `4,76×` | `0,0s` |

> **Observação honesta sobre timbre/prosódia:** `gemini_tts_01` e `02` preservam excelente fidelidade e zero clipping, mas mantêm `variacao_timbre_cv` de `1,11–1,15` (sinalizando variação espectral natural/expressiva, porém o ouvido do Ryan ainda percebe artificialidade em alguns trechos sintéticos). Por isso as **gravações originais aprovadas** do Ryan agora têm prioridade máxima em `seletivo` e `somente_originais`.

---

## 4. Evoluções Implementadas

### 4.1 Prioridade de 7 Fatores (`motor/src/voz/politica_canal.js`)
1. Preferência explícita do cliente (`preferencia_canal === "texto"`).
2. Contexto da conversa (`opt_out`, `so_voce`, `estagio === "aguardando_voce"`, `etapa` encerrada).
3. Ativação/modo (`desligado`, `somente_originais`, `seletivo`).
4. Necessidade obrigatória de texto (`opt_out`, identidade/robô, CPF/RG numéricos).
5. Histórico de envios (`cooldown_audio`, `limite_frequencia_audio`).
6. Gravação original **explicitamente aprovada** (prioritária em `seletivo` E `somente_originais`, inclusive se o serviço dinâmico estiver offline).
7. Disponibilidade do serviço e aprovação/rejeição do áudio sintético.

### 4.2 Biblioteca Semântica e Factual (`motor/src/voz/biblioteca_originais.js`)
- 10 finalidades comerciais estruturadas com roteiros curtos prontos.
- `ehItemExplicitamenteAprovado()` exige `status === "aprovado"` e ausência de avaliação reprovada (`robotico`, `rejeitado`, `ruim`, `descartar`).
- `validarCompatibilidadeOriginal()` dispensa igualdade literal, mas bloqueia estritamente: vocativo/nome incompatível, `R$`, `%`, `x`/`meses`, CPF, banco, cidade ou convênio divergente, e intenção contraditória (opt-out/humano).

### 4.3 Controle de Repetição e Concorrência (`motor/src/voz/persistencia_audio.js` + `motor/src/escuta.js`)
- `reservarAudio()` aplica lock síncrono em memória + persistência `"reservado"` em disco antes de gerar/carregar áudio (impede duas gerações simultâneas).
- `liberarReservaFalhaPreEnvio()` libera a reserva somente quando falha antes de qualquer transmissão (permitindo fallback para texto contextual autorizado).
- `verificarTextoDuplicandoAudio()` impede texto de duplicar acidentalmente áudio já `enviando`, `enviado`, `confirmado` ou `resultado_incerto`.
- Pós-tentativa de transmissão incerta continua **bloqueando** reenvio automático (garantia P0 preservada).

### 4.4 Serviço Python (`voz/`) e Painel (`VoiceStudioCliente.tsx`)
- `voz/biblioteca.py`: `AVALIACOES_VALIDAS = {excelente, natural, aceitavel, robotico, rejeitado}`, `buscar_cache_aprovado` exige aprovação explícita, `esta_rejeitado_no_cache`, `definir_original_oficial`.
- `voz/servidor.py`: upload com `finalidade_comercial` + `aprovado_explicitamente` + conversão single-pass OGG/Opus + métricas WAV vs OGG; novos endpoints `POST /biblioteca/{id}/oficial` e `GET /qualidade/painel`.
- `painel/components/voz/VoiceStudioCliente.tsx`: nova aba **Laboratório de Qualidade** com comparação lado a lado de 3 vias (**Gravação Original** · **Voz Sintética WAV** · **Convertido WhatsApp OGG/Opus**), avaliação em 5 níveis, seleção de gravações oficiais e lista de roteiros pendentes.

---

## 5. Roteiros Curtos — 10 Gravações Originais Sugeridas para o Ryan

| Finalidade | Duração alvo | Roteiro sugerido |
|---|---|---|
| **1. Apresentação** | ~9s | "Oi, tudo bem? Aqui é o Ryan, da Capital Cred. Tô te chamando sobre uma possibilidade de revisar os contratos que você já tem, pra ver se dá pra melhorar as condições." |
| **2. Explicação da consultoria** | ~12s | "Funciona assim: a gente analisa o contrato que você já paga hoje e compara com as opções disponíveis no banco. Se aparecer alguma melhora de verdade, te mostro tudo certinho antes de você decidir qualquer coisa." |
| **3. Solicitação de simulação** | ~9s | "Se você quiser, posso puxar uma simulação sem compromisso só pra gente ver como ficaria no seu caso. Aí você analisa com calma e me fala se faz sentido, tá bom?" |
| **4. Acompanhamento** | ~8s | "Passando só pra te manter informado! Assim que tiver retorno da sua análise eu já te aviso por aqui. E fica tranquilo, pode olhar tudo no seu tempo." |
| **5. Explicação de prazo** | ~11s | "Sobre prazo, é sempre importante olhar o contrato inteiro: a gente te mostra as opções disponíveis e você confere antes se prefere um prazo menor ou outra condição. Nada é fechado sem você entender tudo." |
| **6. Dúvidas frequentes** | ~11s | "Entendo totalmente seu cuidado, tem que desconfiar mesmo. Aqui a gente não pede senha e não cobra nada adiantado pra simular. Tudo é conferido nos canais oficiais do banco antes de você confirmar." |
| **7. Orientação documental** | ~10s | "Vou te mandar por escrito os documentos que a gente precisa pra conferência. Tira uma foto bem legível ou manda em PDF, e se tiver dificuldade pra achar algum, me chama que te ajudo!" |
| **8. Tutorial Santander** | ~12s | "No aplicativo do Santander, entra na parte de empréstimos e abre os contratos ativos pra conferir os dados. Qualquer dúvida no caminho, me manda o print da tela que eu vou te guiando passo a passo." |
| **9. Confirmação de recebimento** | ~7s | "Perfeito, recebi certinho aqui! Já vou conferir os dados e te dou um retorno logo em seguida, tá bom?" |
| **10. Pós-venda** | ~9s | "Deu tudo certo por aqui! Quero te agradecer pela confiança no atendimento. Qualquer dúvida que surgir daqui pra frente, pode me chamar nesse mesmo contato que estou à disposição." |

---

## 6. Resultados Reais dos Testes Locais

| Suíte | Comando | Resultado |
|---|---|---|
| **Python qualidade real WAV→OGG + biblioteca** | `voz\.venv\Scripts\python.exe voz\test_qualidade_local.py` | **100% PASS** (4 pares reais sem clipping, `Δdur=0.0s`; aprovação explícita, rejeição e oficial validados) |
| **Node voz V2 + política + P0 + roteiro** | `node --test test/vez_voice_qualidade_v2.test.js test/politica_canal_voz.test.js test/auditoria_p0_confiabilidade.test.js test/simulacao_roteiro_capitalcred.test.js` | **34/34 ✔, 0 falhas** (`2979ms`) |
| **Painel TypeScript** | `npx tsc --noEmit` (em `painel/`) | **0 erros** |

*(Durante os testes, duas falhas reais foram encontradas e corrigidas: regex case-sensitive no prefixo de vocativo em `extrairVocativoProvavel` e ausência de rota `/biblioteca` no mock de `auditoria_p0_confiabilidade.test.js`.)*

---

## 7. Riscos Residuais e Próximos Passos

1. **Gravações originais ainda não gravadas:** existem **0 originais** na biblioteca; enquanto o Ryan não subir as 10 gravações acima, o sistema cairá para texto (ou voz sintética aprovada no modo `seletivo`).
2. **Qualidade perceptual:** avaliação subjetiva de naturalidade/sotaque/respiração depende da escuta humana do Ryan na nova aba **Laboratório de Qualidade** — métricas DSP/STT não substituem o ouvido humano.
3. **Cota Free Tier do Gemini TTS:** não foram realizadas novas chamadas pagas nem de síntese em nuvem nesta revisão; em produção comercial recomenda-se Paid Tier ou priorização total de gravações originais aprovadas (`somente_originais`).
4. **Campo `preferencia_canal` no Supabase:** o motor já respeita `conversa.preferencia_canal` em memória/objeto, mas a coluna ainda não foi criada no banco de produção (mantido fora da query PostgREST para não causar erro `400`).
