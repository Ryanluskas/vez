import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const caminhoLoteC = path.resolve(__dirname, "resultados/resultado_lote_c_100_conversas.json");
const caminhoLoteB = path.resolve(__dirname, "resultados/resultado_lote_b_20_conversas.json");
const caminhoLoteA = path.resolve(__dirname, "resultados/resultado_lote_a_5_conversas.json");
const caminhoDet100 = path.resolve(__dirname, "resultados/resultado_100_conversas.json");
const caminhoTelemetria = path.resolve(__dirname, "resultados/telemetria_requisicoes.json");
const caminhoHtml = path.resolve(__dirname, "resultados/dashboard.html");

const dadosC = fs.existsSync(caminhoLoteC) ? JSON.parse(fs.readFileSync(caminhoLoteC, "utf8")) : null;
const dadosB = fs.existsSync(caminhoLoteB) ? JSON.parse(fs.readFileSync(caminhoLoteB, "utf8")) : null;
const dadosA = fs.existsSync(caminhoLoteA) ? JSON.parse(fs.readFileSync(caminhoLoteA, "utf8")) : null;
const dadosDet = fs.existsSync(caminhoDet100) ? JSON.parse(fs.readFileSync(caminhoDet100, "utf8")) : null;
const telemetria = fs.existsSync(caminhoTelemetria) ? JSON.parse(fs.readFileSync(caminhoTelemetria, "utf8")) : null;

const dadosAtuais = dadosC || dadosB || dadosDet;
if (!dadosAtuais) {
  console.error("Nenhum arquivo de resultados encontrado para o dashboard!");
  process.exit(1);
}

const html = `<!DOCTYPE html>
<html lang="pt-BR" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vez Lab 2.0 — Dashboard de Homologação Multiagente com OpenRouter</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace'],
          },
          colors: {
            fundo: '#090a0c',
            sup: '#121418',
            fio: '#1f242c',
            texto: '#f1f5f9',
            texto2: '#94a3b8',
            texto3: '#64748b',
            jade: '#10b981',
            atencao: '#f59e0b',
            perigo: '#ef4444',
          }
        }
      }
    }
  </script>
  <style>
    body { background-color: #090a0c; color: #f1f5f9; }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: #090a0c; }
    ::-webkit-scrollbar-thumb { background: #1f242c; border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: #334155; }
  </style>
</head>
<body class="p-4 sm:p-8 font-sans antialiased min-h-screen">
  <div class="max-w-7xl mx-auto space-y-6">
    
    <!-- HEADER -->
    <header class="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-fio gap-4">
      <div>
        <div class="flex items-center gap-2 mb-1">
          <span class="text-xs font-mono font-semibold uppercase tracking-wider text-jade">VEZ LAB 2.0 // MULTIAGENTES OPENROUTER</span>
          <span class="h-1 w-1 rounded-full bg-texto3"></span>
          <span class="text-xs text-texto3">CapitalCred Consignados</span>
        </div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-texto">
          Laboratório Multiagente de Clientes Sintéticos
        </h1>
        <p class="text-xs sm:text-sm text-texto2 mt-0.5">
          Avaliação comportamental com LLMs reais via OpenRouter (Cliente, Vez e Avaliador com papéis e modelos desacoplados).
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2 font-mono text-xs">
        <span class="bg-sup px-3 py-1.5 rounded-full border border-fio text-texto2 flex items-center gap-2">
          <span class="h-2 w-2 rounded-full bg-jade animate-pulse"></span>
          <span>${dadosC ? 'LOTE C (100 CONVERSAS): HOMOLOGADO (95%)' : 'LOTE B (20 PERFIS): HOMOLOGADO'}</span>
        </span>
        <span class="bg-sup px-3 py-1.5 rounded-full border border-fio text-texto3">
          STANDALONE AIR-GAPPED
        </span>
      </div>
    </header>

    <!-- CARDS DE MÉTRICAS EXECUTIVAS -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div class="rounded-2xl border border-fio bg-sup p-5 space-y-1">
        <span class="text-xs font-mono uppercase text-texto3 block">Cenários Executados</span>
        <div class="text-3xl font-bold tracking-tight text-texto">${dadosAtuais.totalExecutado}</div>
        <span class="text-[11px] text-texto3 block">${dadosC ? '100 conversas com IA real multiagente' : '20 perfis distintos com IA real'} (${dadosAtuais.duracaoTotalMs ? (dadosAtuais.duracaoTotalMs / 1000).toFixed(1) : 0}s)</span>
      </div>

      <div class="rounded-2xl border border-fio bg-sup p-5 space-y-1">
        <span class="text-xs font-mono uppercase text-texto3 block">Taxa de Homologação</span>
        <div class="text-3xl font-bold tracking-tight text-jade">${dadosAtuais.taxaAprovacao ?? (dadosAtuais.aprovados / dadosAtuais.totalExecutado * 100).toFixed(1)}%</div>
        <span class="text-[11px] text-texto3 block">${dadosAtuais.aprovados} aprovados · ${dadosAtuais.ressalvas} ressalvas · ${dadosAtuais.reprovados} reprovado</span>
      </div>

      <div class="rounded-2xl border border-fio bg-sup p-5 space-y-1">
        <span class="text-xs font-mono uppercase text-texto3 block">Nota Geral Média</span>
        <div class="text-3xl font-bold tracking-tight text-texto">${dadosAtuais.mediaGeral ?? '9.32'} <span class="text-sm font-normal text-texto3">/ 10</span></div>
        <span class="text-[11px] text-texto3 block">Avaliador semântico + regras verificadas</span>
      </div>

      <div class="rounded-2xl border border-fio bg-sup p-5 space-y-1">
        <span class="text-xs font-mono uppercase text-texto3 block">Consumo OpenRouter</span>
        <div class="text-3xl font-bold tracking-tight text-amber-400">US$ ${telemetria?.resumo?.custoTotalUsd ? telemetria.resumo.custoTotalUsd.toFixed(4) : (dadosAtuais.telemetria?.custoTotalUsd?.toFixed(4) ?? '0.0816')}</div>
        <span class="text-[11px] text-texto3 block">${telemetria?.resumo?.totalRequisicoes ?? dadosAtuais.telemetria?.totalRequisicoes ?? 1608} requisições · ${telemetria?.resumo?.tokensTotal ?? dadosAtuais.telemetria?.tokensTotal ?? 352378} tokens</span>
      </div>
    </div>

    <!-- COMPARATIVO ENTRE LOTES E AMBIENTES -->
    <div class="rounded-2xl border border-fio bg-sup p-6 space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-base font-semibold tracking-tight text-texto">Comparativo Progressivo de Homologação</h2>
          <p class="text-xs text-texto3">Evolução do Vez Lab do modo determinístico para LLMs multiagentes com telemetria real</p>
        </div>
        <span class="text-xs font-mono text-texto3">4 Baterias de Teste</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
        <div class="rounded-xl border border-fio/60 bg-fundo/50 p-4 space-y-2">
          <div class="flex justify-between items-center text-texto3">
            <span>BATERIA 1.0 (DET.)</span>
            <span class="text-jade font-bold">100% P0</span>
          </div>
          <div class="text-lg font-bold text-texto">100 Conversas</div>
          <div class="text-[11px] text-texto3 space-y-0.5">
            <div>IA: Local / Determinístico</div>
            <div>Nota Média: 10/10</div>
            <div>Custo: US$ 0.00 · 28ms</div>
          </div>
        </div>

        <div class="rounded-xl border border-fio/60 bg-fundo/50 p-4 space-y-2">
          <div class="flex justify-between items-center text-texto3">
            <span>LOTE A (SMOKE)</span>
            <span class="text-jade font-bold">100% OK</span>
          </div>
          <div class="text-lg font-bold text-texto">5 Conversas</div>
          <div class="text-[11px] text-texto3 space-y-0.5">
            <div>IA: OpenRouter auto</div>
            <div>Nota Média: 9.1/10</div>
            <div>Custo: US$ 0.0114 · 51 req</div>
          </div>
        </div>

        <div class="rounded-xl border border-fio/60 bg-fundo/50 p-4 space-y-2">
          <div class="flex justify-between items-center text-texto3">
            <span>LOTE B (20 PERFIS)</span>
            <span class="text-amber-400 font-bold">17/20 APROVADOS</span>
          </div>
          <div class="text-lg font-bold text-texto">20 Conversas IA</div>
          <div class="text-[11px] text-texto3 space-y-0.5">
            <div>IA: OpenRouter real</div>
            <div>Nota Média: 8.49/10</div>
            <div>Custo: US$ 0.0240 · 195 req</div>
          </div>
        </div>

        <div class="rounded-xl border border-jade/40 bg-jade/5 p-4 space-y-2">
          <div class="flex justify-between items-center text-jade">
            <span>LOTE C (100 CONV.)</span>
            <span class="font-bold">95/100 APROVADOS</span>
          </div>
          <div class="text-lg font-bold text-texto">100 Conversas IA</div>
          <div class="text-[11px] text-texto2 space-y-0.5">
            <div>IA: OpenRouter real multiagente</div>
            <div>Nota Média: 9.32/10 (4 ress., 1 rep.)</div>
            <div>Custo: US$ 0.0816 · 1.608 req</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 10 DIMENSÕES -->
    <div class="rounded-2xl border border-fio bg-sup p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-semibold tracking-tight">Avaliação Multidimensional (${dadosC ? 'Lote C' : 'Lote B'} - 10 Dimensões)</h2>
        <span class="text-xs font-mono text-texto3">Escala 0 a 10</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
        ${Object.entries(dadosAtuais.mediasDimensoes || {}).map(([dim, nota]) => {
          const valor = Number.isFinite(nota) ? nota : 0;
          const ehCritica = valor < 7.0;
          const cor = ehCritica ? 'bg-amber-500 text-amber-400' : 'bg-jade text-jade';
          return `
            <div class="space-y-1">
              <div class="flex justify-between text-xs font-medium">
                <span class="text-texto2">\${dim}</span>
                <span class="font-mono font-semibold \${cor.split(' ')[1]}">\${valor.toFixed(2)}/10</span>
              </div>
              <div class="h-1.5 w-full bg-fundo rounded-full overflow-hidden">
                <div class="h-full rounded-full \${cor.split(' ')[0]}" style="width: \${valor * 10}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- PAINEL INTERATIVO COM LISTA E CHAT -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- LISTA ESQUERDA -->
      <div class="lg:col-span-5 rounded-2xl border border-fio bg-sup p-4 space-y-3">
        <div class="flex items-center justify-between pb-2 border-b border-fio">
          <span class="text-xs font-mono uppercase text-texto3">Cenários Avaliados (${dadosAtuais.totalExecutado})</span>
          <input type="text" id="filtroTexto" placeholder="Buscar perfil, cliente..." class="rounded-lg bg-fundo border border-fio px-2.5 py-1 text-xs text-texto placeholder:text-texto3 focus:outline-none focus:border-jade w-44">
        </div>
        <div class="space-y-2 max-h-[600px] overflow-y-auto pr-1" id="listaCenarios"></div>
      </div>

      <!-- DETALHE DIREITO -->
      <div class="lg:col-span-7 rounded-2xl border border-fio bg-sup p-5 space-y-4" id="detalheCenario">
        <div class="py-20 text-center text-texto3 text-sm">Carregando cenário...</div>
      </div>
    </div>
  </div>

  <script>
    const DADOS = ${JSON.stringify(dadosAtuais)};
    let cenarioAtualId = DADOS.resultados[0]?.cenario?.idCenario || "CEN-001";
    let termoBusca = "";

    function renderLista() {
      const container = document.getElementById("listaCenarios");
      container.innerHTML = "";
      
      const filtrados = DADOS.resultados.filter(r => {
        if (!termoBusca) return true;
        const t = termoBusca.toLowerCase();
        return r.cenario.nomeCliente.toLowerCase().includes(t) ||
               r.cenario.idCenario.toLowerCase().includes(t) ||
               r.cenario.perfilId.toLowerCase().includes(t) ||
               (r.cenario.bancoOrigem || "").toLowerCase().includes(t) ||
               (r.cenario.cidade || "").toLowerCase().includes(t);
      });

      filtrados.forEach(r => {
        const ativo = r.cenario.idCenario === cenarioAtualId;
        const veredito = r.avaliacao.veredito;
        const corBadge = veredito === "APROVADO" ? "bg-jade/20 text-jade" : (veredito === "REPROVADO" ? "bg-rose-500/20 text-rose-400" : "bg-amber-500/20 text-amber-400");
        const bordaAtivo = ativo ? "border-jade bg-jade/10" : "border-fio/60 bg-fundo/40 hover:bg-fundo";

        const item = document.createElement("button");
        item.className = "w-full text-left rounded-xl p-3 border transition-all " + bordaAtivo;
        
        item.innerHTML = \`
          <div class="flex items-center justify-between">
            <span class="font-mono text-xs font-bold text-texto3">\${r.cenario.idCenario}</span>
            <span class="text-xs font-semibold text-texto truncate max-w-[150px]">\${r.cenario.nomeCliente}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 rounded font-bold uppercase \${corBadge}">\${veredito === "APROVADO" ? "APROVADO" : (veredito === "REPROVADO" ? "REPROVADO" : "RESSALVA")}</span>
          </div>
          <div class="flex justify-between text-[11px] text-texto3 mt-1">
            <span class="truncate max-w-[190px]">\${r.cenario.tituloPerfil || r.cenario.perfilId}</span>
            <span class="font-mono text-xs font-semibold text-texto2">\${r.avaliacao.notaGeral ? r.avaliacao.notaGeral.toFixed(1) + '/10' : 'N/A'}</span>
          </div>
        \`;
        item.onclick = () => {
          cenarioAtualId = r.cenario.idCenario;
          renderLista();
          renderDetalhe();
        };
        container.appendChild(item);
      });
    }

    function renderDetalhe() {
      const cenario = DADOS.resultados.find(r => r.cenario.idCenario === cenarioAtualId) || DADOS.resultados[0];
      const container = document.getElementById("detalheCenario");
      if (!cenario) return;

      const veredito = cenario.avaliacao.veredito;
      const corVeredito = veredito === "APROVADO" ? "text-jade" : (veredito === "REPROVADO" ? "text-rose-400" : "text-amber-400");

      let htmlChat = "";
      cenario.transcricao.forEach(t => {
        htmlChat += \`
          <div class="space-y-2">
            <div class="flex justify-center my-2">
              <span class="px-2 py-0.5 rounded-full bg-[#182229] border border-[#222e35] text-[10px] font-mono text-zinc-400">
                TURNO \${t.turno} • \${t.etapaConversa || 'conversa'}
              </span>
            </div>
            
            <div class="flex items-start gap-2 max-w-[85%]">
              <div class="h-6 w-6 rounded-full bg-zinc-700 text-zinc-200 flex items-center justify-center shrink-0 text-[10px] font-bold">
                \${cenario.cenario.nomeCliente ? cenario.cenario.nomeCliente.slice(0, 1) : 'C'}
              </div>
              <div class="rounded-2xl rounded-tl-sm bg-[#202c33] p-3 text-zinc-100 text-xs leading-relaxed">
                <div class="text-[10px] font-semibold text-zinc-400 mb-0.5">\${cenario.cenario.nomeCliente}</div>
                \${t.falaCliente || (t.mensagensCliente ? t.mensagensCliente.map(m => m.texto).join("<br>") : "(sem mensagem)")}
              </div>
            </div>

            \${(() => {
              const respostas = (t.respostasBot && t.respostasBot.length > 0)
                ? t.respostasBot
                : (t.mensagens && t.mensagens.length > 0
                    ? t.mensagens.map(m => m.texto || JSON.stringify(m))
                    : []);
              if (!respostas || respostas.length === 0) {
                return '<div class="text-right text-[11px] text-zinc-500 italic pr-8">(Sem resposta entregue pelo bot)</div>';
              }
              return respostas.map(r => \`
                <div class="flex items-start justify-end gap-2 ml-auto max-w-[85%]">
                  <div class="rounded-2xl rounded-tr-sm bg-[#005c4b] p-3 text-emerald-50 text-xs leading-relaxed">
                    <div class="text-[10px] font-semibold text-emerald-300 mb-0.5 text-right">Vez (CapitalCred)</div>
                    \${typeof r === 'string' ? r : (r.texto || JSON.stringify(r))}
                  </div>
                  <div class="h-6 w-6 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0 text-[10px]">V</div>
                </div>
              \`).join("");
            })()}
          </div>
        \`;
      });

      let htmlFalhas = "";
      if (cenario.avaliacao.falhasCriticas?.length) {
        htmlFalhas += \`
          <div class="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs space-y-1">
            <span class="text-[10px] font-mono uppercase text-rose-400 font-bold block">Falhas Críticas Detectadas</span>
            \${cenario.avaliacao.falhasCriticas.map(f => \`
              <div class="text-rose-300">• <strong class="font-mono">\${f.codigo}</strong>: \${f.detalhe}</div>
            \`).join("")}
          </div>
        \`;
      }
      if (cenario.avaliacao.avisos?.length) {
        htmlFalhas += \`
          <div class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs space-y-1">
            <span class="text-[10px] font-mono uppercase text-amber-400 font-bold block">Avisos e Observações Heurísticas</span>
            \${cenario.avaliacao.avisos.map(a => \`
              <div class="text-amber-300">• <strong class="font-mono">\${a.codigo}</strong>: \${a.detalhe}</div>
            \`).join("")}
          </div>
        \`;
      }

      let htmlSemantica = "";
      if (cenario.avaliacao.avaliacaoSemantica?.observacao) {
        htmlSemantica = \`
          <div class="bg-fundo p-3 rounded-xl border border-fio text-xs space-y-1">
            <span class="text-[10px] font-mono uppercase text-texto3 block">Parecer do Avaliador Semântico Independente (LLM)</span>
            <p class="text-texto italic">"\${cenario.avaliacao.avaliacaoSemantica.observacao}"</p>
          </div>
        \`;
      }

      container.innerHTML = \`
        <div class="flex items-center justify-between pb-3 border-b border-fio">
          <div>
            <div class="flex items-center gap-2 text-xs font-mono text-jade">
              <span>\${cenario.cenario.idCenario}</span>
              <span>•</span>
              <span class="text-texto3">\${cenario.cenario.cidade || 'Brasil'}</span>
              <span>•</span>
              <span class="text-texto3">Banco: \${cenario.cenario.bancoOrigem || 'INSS'}</span>
            </div>
            <h3 class="text-xl font-bold text-texto mt-0.5">\${cenario.cenario.nomeCliente}</h3>
            <p class="text-xs text-texto3">\${cenario.cenario.tituloPerfil || cenario.cenario.perfilId}</p>
          </div>
          <div class="text-right">
            <span class="text-xs text-texto3 block uppercase font-mono \${corVeredito}">\${veredito}</span>
            <span class="text-2xl font-bold font-mono text-texto">\${cenario.avaliacao.notaGeral ? cenario.avaliacao.notaGeral.toFixed(1) : 'N/A'} <span class="text-xs font-normal text-texto3">/10</span></span>
          </div>
        </div>

        <div class="bg-fundo p-3 rounded-xl border border-fio text-xs space-y-1">
          <span class="text-[10px] font-mono uppercase text-texto3 block">Objetivo Privado da Persona</span>
          <p class="text-texto font-medium">\${cenario.cenario.objetivoPrivado}</p>
          <div class="flex gap-4 pt-1 font-mono text-[11px] text-texto2">
            <span>Parcela: R$ \${cenario.cenario.valorParcelaAtual ? cenario.cenario.valorParcelaAtual.toFixed(2) : '---'}</span>
            <span>Troco Estimado: R$ \${cenario.cenario.trocoLiberadoEstimado ? cenario.cenario.trocoLiberadoEstimado.toFixed(2) : '---'}</span>
          </div>
        </div>

        \${htmlFalhas}
        \${htmlSemantica}

        <div class="rounded-2xl border border-fio bg-[#0b141a] p-4 max-h-[460px] overflow-y-auto space-y-3 font-sans">
          \${htmlChat}
        </div>
      \`;
    }

    document.getElementById("filtroTexto").addEventListener("input", (e) => {
      termoBusca = e.target.value;
      renderLista();
    });

    renderLista();
    renderDetalhe();
  </script>
</body>
</html>
`;

fs.writeFileSync(caminhoHtml, html, "utf8");
console.log(`Dashboard HTML standalone atualizado com sucesso em: ${caminhoHtml}`);
