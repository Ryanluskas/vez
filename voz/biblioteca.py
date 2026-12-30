"""Biblioteca persistente de áudios, cache SHA-256 e preferências de voz."""

from __future__ import annotations

import hashlib
import json
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from config import (
    ARQUIVO_BIBLIOTECA,
    ARQUIVO_PREFERENCIAS,
    DIR_GERADOS,
    DIR_ORIGINAIS,
    DIR_PREGERADOS,
)
from normalizador_ptbr import normalizar_texto_ptbr

_LOCK = threading.Lock()

FINALIDADES_COMERCIAIS: list[dict[str, str]] = [
    {"id": "apresentacao", "titulo": "Apresentação", "descricao": "Primeiro contato após confirmação de quem fala."},
    {"id": "explicacao_consultoria", "titulo": "Explicação da consultoria", "descricao": "Como funciona a análise de contratos."},
    {"id": "solicitacao_simulacao", "titulo": "Solicitação de simulação", "descricao": "Pedido leve de autorização para simular."},
    {"id": "acompanhamento", "titulo": "Acompanhamento", "descricao": "Aviso de retorno/andamento sem pressão."},
    {"id": "explicacao_prazo", "titulo": "Explicação de prazo", "descricao": "Prazo, parcelas e conferência antes de fechar."},
    {"id": "duvidas_frequentes", "titulo": "Dúvidas frequentes", "descricao": "Segurança, golpe, senha e sem custo inicial."},
    {"id": "orientacao_documental", "titulo": "Orientação documental", "descricao": "Como enviar documentos legíveis em foto/PDF."},
    {"id": "tutorial_santander", "titulo": "Tutorial Santander", "descricao": "Onde achar o contrato no app Santander."},
    {"id": "confirmacao_recebimento", "titulo": "Confirmação de recebimento", "descricao": "Aviso imediato de recebimento de documento."},
    {"id": "pos_venda", "titulo": "Pós-venda", "descricao": "Agradecimento e suporte após conclusão confirmada."},
]

FINALIDADES_VALIDAS = {f["id"] for f in FINALIDADES_COMERCIAIS}

ROTEIROS_GRAVACOES_NECESSARIAS: list[dict[str, Any]] = [
    {
        "finalidade": "apresentacao",
        "titulo": "Apresentação inicial",
        "quando_usar": "Após o cliente confirmar quem é ou perguntar quem está falando.",
        "duracao_alvo_seg": 9,
        "roteiro": (
            "Oi, tudo bem? Aqui é o Ryan, da Capital Cred. Tô te chamando sobre uma possibilidade "
            "de revisar os contratos que você já tem, pra ver se dá pra melhorar as condições."
        ),
    },
    {
        "finalidade": "explicacao_consultoria",
        "titulo": "Explicação da consultoria",
        "quando_usar": "Quando o cliente pede para entender como o trabalho funciona.",
        "duracao_alvo_seg": 12,
        "roteiro": (
            "Funciona assim: a gente analisa o contrato que você já paga hoje e compara com as opções "
            "disponíveis no banco. Se aparecer alguma melhora de verdade, te mostro tudo certinho antes "
            "de você decidir qualquer coisa."
        ),
    },
    {
        "finalidade": "solicitacao_simulacao",
        "titulo": "Solicitação de simulação",
        "quando_usar": "Quando for pedir permissão leve para consultar uma simulação.",
        "duracao_alvo_seg": 9,
        "roteiro": (
            "Se você quiser, posso puxar uma simulação sem compromisso só pra gente ver como ficaria no "
            "seu caso. Aí você analisa com calma e me fala se faz sentido, tá bom?"
        ),
    },
    {
        "finalidade": "acompanhamento",
        "titulo": "Acompanhamento sem pressão",
        "quando_usar": "Quando o cliente pediu tempo ou está aguardando análise.",
        "duracao_alvo_seg": 8,
        "roteiro": (
            "Passando só pra te manter informado! Assim que tiver retorno da sua análise eu já te aviso "
            "por aqui. E fica tranquilo, pode olhar tudo no seu tempo."
        ),
    },
    {
        "finalidade": "explicacao_prazo",
        "titulo": "Explicação de prazo e alongamento",
        "quando_usar": "Quando o cliente pergunta sobre prazo, parcelas ou liberação.",
        "duracao_alvo_seg": 11,
        "roteiro": (
            "Sobre prazo, é sempre importante olhar o contrato inteiro: a gente te mostra as opções "
            "disponíveis e você confere antes se prefere um prazo menor ou outra condição. Nada é fechado "
            "sem você entender tudo."
        ),
    },
    {
        "finalidade": "duvidas_frequentes",
        "titulo": "Dúvidas frequentes (segurança / sem custo inicial)",
        "quando_usar": "Quando o cliente demonstra receio de golpe ou pergunta se paga antes.",
        "duracao_alvo_seg": 11,
        "roteiro": (
            "Entendo totalmente seu cuidado, tem que desconfiar mesmo. Aqui a gente não pede senha e não "
            "cobra nada adiantado pra simular. Tudo é conferido nos canais oficiais do banco antes de você confirmar."
        ),
    },
    {
        "finalidade": "orientacao_documental",
        "titulo": "Orientação documental",
        "quando_usar": "Quando for explicar quais documentos separar e como enviar.",
        "duracao_alvo_seg": 10,
        "roteiro": (
            "Vou te mandar por escrito os documentos que a gente precisa pra conferência. Tira uma foto "
            "bem legível ou manda em PDF, e se tiver dificuldade pra achar algum, me chama que te ajudo!"
        ),
    },
    {
        "finalidade": "tutorial_santander",
        "titulo": "Tutorial Santander",
        "quando_usar": "Quando o cliente Santander não sabe onde achar o contrato ou assinar.",
        "duracao_alvo_seg": 12,
        "roteiro": (
            "No aplicativo do Santander, entra na parte de empréstimos e abre os contratos ativos pra conferir "
            "os dados. Qualquer dúvida no caminho, me manda o print da tela que eu vou te guiando passo a passo."
        ),
    },
    {
        "finalidade": "confirmacao_recebimento",
        "titulo": "Confirmação de recebimento",
        "quando_usar": "Logo após o cliente enviar documento ou informação importante.",
        "duracao_alvo_seg": 7,
        "roteiro": (
            "Perfeito, recebi certinho aqui! Já vou conferir os dados e te dou um retorno logo em seguida, tá bom?"
        ),
    },
    {
        "finalidade": "pos_venda",
        "titulo": "Pós-venda",
        "quando_usar": "Após conclusão confirmada da operação.",
        "duracao_alvo_seg": 9,
        "roteiro": (
            "Deu tudo certo por aqui! Quero te agradecer pela confiança no atendimento. Qualquer dúvida que "
            "surgir daqui pra frente, pode me chamar nesse mesmo contato que estou à disposição."
        ),
    },
]

MENSAGENS_FREQUENTES_PADRAO: list[dict[str, str]] = [
    {
        "id": "freq_saudacao",
        "chave": "saudacao_inicial",
        "finalidade_comercial": "apresentacao",
        "titulo": "Saudação inicial Capital Cred",
        "texto": (
            "Boa tarde! Tudo bem? Você está falando com o atendimento do Ryan, "
            "consultor financeiro aqui da Capital Cred. Essa primeira etapa é automatizada."
        ),
    },
    {
        "id": "freq_vou_verificar",
        "chave": "vou_verificar",
        "finalidade_comercial": "acompanhamento",
        "titulo": "Vou verificar com o consultor",
        "texto": (
            "Ah, sim! Agora eu entendi o que você quis dizer. "
            "Pera aí que eu vou dar uma olhadinha nisso aqui pra você."
        ),
    },
    {
        "id": "freq_simulacao_pronta",
        "chave": "simulacao_pronta",
        "finalidade_comercial": "acompanhamento",
        "titulo": "Aviso de simulação pronta (sem valores)",
        "texto": (
            "Opa, sua simulação ficou pronta! A gente encontrou duas possibilidades bem interessantes pra você. "
            "Vou te explicar direitinho como funciona cada uma delas."
        ),
    },
    {
        "id": "freq_lista_docs",
        "chave": "lista_documentos",
        "finalidade_comercial": "orientacao_documental",
        "titulo": "Envio da lista de documentos",
        "texto": (
            "Perfeito então! Vou te mandar a listinha dos documentos que a gente precisa. "
            "Se você tiver alguma dificuldade, pode me chamar aqui, tá bom?"
        ),
    },
    {
        "id": "freq_encerramento_calma",
        "chave": "encerramento_calma",
        "finalidade_comercial": "acompanhamento",
        "titulo": "Acompanhamento sem pressão",
        "texto": (
            "Ah, tranquilo! Sem problema nenhum. Pode olhar com calma e depois você me dá um retorno, beleza?"
        ),
    },
]

AVALIACOES_APROVADAS = {"excelente", "natural", "aceitavel"}
AVALIACOES_REPROVADAS = {"robotico", "rejeitado"}
AVALIACOES_ALIASES = {"ruim": "rejeitado", "descartar": "rejeitado"}
AVALIACOES_VALIDAS = AVALIACOES_APROVADAS | AVALIACOES_REPROVADAS


def hash_audio_cache(texto: str, motor_id: str, voz: str, parametros: dict[str, Any]) -> str:
    chave = {
        "texto": normalizar_texto_ptbr(texto),
        "motor": motor_id,
        "voz": voz,
        "velocidade": round(float(parametros.get("velocidade", 1.0)), 2),
        "expressividade": round(float(parametros["expressividade"]), 2)
        if parametros.get("expressividade") is not None
        else None,
        "temperatura": round(float(parametros["temperatura"]), 2)
        if parametros.get("temperatura") is not None
        else None,
    }
    raw = json.dumps(chave, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def _ler_json(caminho: Path, padrao: Any) -> Any:
    try:
        if caminho.exists():
            return json.loads(caminho.read_text(encoding="utf-8"))
    except Exception:
        pass
    return padrao


def _salvar_json(caminho: Path, dados: Any) -> None:
    tmp = caminho.with_suffix(".tmp")
    tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(caminho)


def _normalizar_avaliacao(avaliacao: str) -> str:
    av = (avaliacao or "").strip().lower()
    av = AVALIACOES_ALIASES.get(av, av)
    if av not in AVALIACOES_VALIDAS:
        raise ValueError(f"Avaliação inválida: {av}. Use: {', '.join(sorted(AVALIACOES_VALIDAS))}")
    return av


def item_explicitamente_aprovado(item: dict[str, Any] | None) -> bool:
    if not item:
        return False
    av = str(item.get("avaliacao_humana") or "").strip().lower()
    av = AVALIACOES_ALIASES.get(av, av)
    if av in AVALIACOES_REPROVADAS or item.get("status") == "rejeitado":
        return False
    return item.get("status") == "aprovado" and av in AVALIACOES_APROVADAS


def listar_itens(categoria: str | None = None) -> list[dict[str, Any]]:
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
    if not categoria or categoria == "todos":
        return sorted(itens, key=lambda i: i.get("criado_em", 0), reverse=True)
    if categoria == "aprovados":
        filtrados = [i for i in itens if item_explicitamente_aprovado(i)]
    elif categoria == "rejeitados":
        filtrados = [
            i
            for i in itens
            if i.get("status") == "rejeitado"
            or AVALIACOES_ALIASES.get(str(i.get("avaliacao_humana") or "").lower(), str(i.get("avaliacao_humana") or "").lower()) in AVALIACOES_REPROVADAS
        ]
    elif categoria == "pendentes":
        filtrados = [i for i in itens if i.get("status") in {"gerado", "pendente_aprovacao"}]
    elif categoria == "frequentes":
        filtrados = [i for i in itens if i.get("categoria") == "frequente"]
    elif categoria == "originais":
        filtrados = [i for i in itens if i.get("categoria") == "original"]
    else:
        filtrados = [i for i in itens if i.get("categoria") == categoria]
    return sorted(filtrados, key=lambda i: i.get("criado_em", 0), reverse=True)


def buscar_cache_aprovado(cache_hash: str) -> dict[str, Any] | None:
    """Retorna SOMENTE item explicitamente aprovado pelo Ryan (nunca 'gerado')."""
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
    for item in reversed(itens):
        if item.get("cache_hash") == cache_hash and item_explicitamente_aprovado(item):
            arq = Path(item.get("caminho_wav", ""))
            if arq.exists():
                return item
    return None


def esta_rejeitado_no_cache(cache_hash: str) -> bool:
    """Retorna True se esta exata síntese já foi reprovada pelo Ryan."""
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
    for item in reversed(itens):
        if item.get("cache_hash") == cache_hash:
            av = str(item.get("avaliacao_humana") or "").strip().lower()
            av = AVALIACOES_ALIASES.get(av, av)
            if item.get("status") == "rejeitado" or av in AVALIACOES_REPROVADAS:
                return True
    return False


def adicionar_item(registro: dict[str, Any]) -> dict[str, Any]:
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        item = {
            "id": registro.get("id") or str(uuid.uuid4())[:12],
            "criado_em": registro.get("criado_em") or int(time.time() * 1000),
            "status": registro.get("status") or "gerado",
            "avaliacao_humana": registro.get("avaliacao_humana"),
            "nota_humana_texto": registro.get("nota_humana_texto"),
            "oficial": bool(registro.get("oficial", False)),
            **registro,
        }
        itens.append(item)
        _salvar_json(ARQUIVO_BIBLIOTECA, itens)
        return item


def atualizar_avaliacao(item_id: str, avaliacao: str, nota: str | None = None) -> dict[str, Any] | None:
    av = _normalizar_avaliacao(avaliacao)
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        alvo = None
        for item in itens:
            if item.get("id") == item_id:
                item["avaliacao_humana"] = av
                item["avaliado_em"] = int(time.time() * 1000)
                if nota is not None:
                    item["nota_humana_texto"] = nota.strip()[:300]
                if av in AVALIACOES_APROVADAS:
                    item["status"] = "aprovado"
                else:
                    item["status"] = "rejeitado"
                    item["oficial"] = False
                alvo = item
                break
        if alvo is not None:
            _salvar_json(ARQUIVO_BIBLIOTECA, itens)
        return alvo


def definir_original_oficial(item_id: str, finalidade_comercial: str | None = None) -> dict[str, Any] | None:
    """Marca uma gravação original explicitamente aprovada como oficial da finalidade."""
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        alvo = next((i for i in itens if i.get("id") == item_id), None)
        if not alvo:
            return None
        if not item_explicitamente_aprovado(alvo):
            raise ValueError("Somente áudios explicitamente aprovados podem ser definidos como oficiais.")

        fin = (finalidade_comercial or alvo.get("finalidade_comercial") or "").strip().lower()
        if fin and fin not in FINALIDADES_VALIDAS:
            raise ValueError(f"Finalidade inválida: {fin}")
        if fin:
            alvo["finalidade_comercial"] = fin

        for i in itens:
            if i.get("id") == item_id:
                i["oficial"] = True
            elif fin and i.get("categoria") == alvo.get("categoria") and i.get("finalidade_comercial") == fin:
                i["oficial"] = False
        _salvar_json(ARQUIVO_BIBLIOTECA, itens)
        return alvo


def remover_item(item_id: str) -> bool:
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        novos = []
        removido = None
        for item in itens:
            if item.get("id") == item_id:
                removido = item
            else:
                novos.append(item)
        if not removido:
            return False
        _salvar_json(ARQUIVO_BIBLIOTECA, novos)
    for k in ("caminho_wav", "caminho_ogg"):
        p = removido.get(k)
        if p:
            try:
                arq = Path(p)
                if arq.exists() and any(base in arq.parents for base in (DIR_GERADOS, DIR_ORIGINAIS, DIR_PREGERADOS)):
                    arq.unlink()
            except Exception:
                pass
    return True


def obter_preferencias() -> dict[str, Any]:
    with _LOCK:
        return _ler_json(
            ARQUIVO_PREFERENCIAS,
            {
                "voz_oficial_id": None,
                "motor_oficial_id": None,
                "favoritas": [],
            },
        )


def salvar_preferencias(prefs: dict[str, Any]) -> dict[str, Any]:
    with _LOCK:
        atual = _ler_json(
            ARQUIVO_PREFERENCIAS,
            {"voz_oficial_id": None, "motor_oficial_id": None, "favoritas": []},
        )
        atual.update(prefs)
        _salvar_json(ARQUIVO_PREFERENCIAS, atual)
        return atual


def pasta_por_categoria(categoria: str) -> Path:
    if categoria == "original":
        return DIR_ORIGINAIS
    if categoria == "frequente":
        return DIR_PREGERADOS
    return DIR_GERADOS
