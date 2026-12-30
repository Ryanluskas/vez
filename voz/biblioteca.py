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

MENSAGENS_FREQUENTES_PADRAO: list[dict[str, str]] = [
    {
        "id": "freq_saudacao",
        "chave": "saudacao_inicial",
        "titulo": "Saudação inicial Capital Cred",
        "texto": (
            "Oi, boa tarde! Tudo bem com você? Aqui é o Vez, assistente virtual da Capital Cred. "
            "Eu queria te explicar rapidinho como funciona a nossa consultoria."
        ),
    },
    {
        "id": "freq_vou_verificar",
        "chave": "vou_verificar",
        "titulo": "Vou verificar com o consultor",
        "texto": (
            "Ah, sim! Agora eu entendi o que você quis dizer. "
            "Pera aí que eu vou dar uma olhadinha nisso aqui pra você."
        ),
    },
    {
        "id": "freq_simulacao_pronta",
        "chave": "simulacao_pronta",
        "titulo": "Aviso de simulação pronta (sem valores)",
        "texto": (
            "Opa, sua simulação ficou pronta! A gente encontrou duas possibilidades bem interessantes pra você. "
            "Vou te explicar direitinho como funciona cada uma delas."
        ),
    },
    {
        "id": "freq_lista_docs",
        "chave": "lista_documentos",
        "titulo": "Envio da lista de documentos",
        "texto": (
            "Perfeito então! Vou te mandar a listinha dos documentos que a gente precisa. "
            "Se você tiver alguma dificuldade, pode me chamar aqui, tá bom?"
        ),
    },
    {
        "id": "freq_encerramento_calma",
        "chave": "encerramento_calma",
        "titulo": "Acompanhamento sem pressão",
        "texto": (
            "Ah, tranquilo! Sem problema nenhum. Pode olhar com calma e depois você me dá um retorno, beleza?"
        ),
    },
]

AVALIACOES_VALIDAS = {"excelente", "natural", "aceitavel", "robotico", "ruim", "descartar"}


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


def listar_itens(categoria: str | None = None) -> list[dict[str, Any]]:
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
    if not categoria or categoria == "todos":
        return sorted(itens, key=lambda i: i.get("criado_em", 0), reverse=True)
    if categoria == "aprovados":
        filtrados = [i for i in itens if i.get("status") == "aprovado" or i.get("avaliacao_humana") in {"excelente", "natural"}]
    elif categoria == "rejeitados":
        filtrados = [i for i in itens if i.get("status") == "rejeitado" or i.get("avaliacao_humana") in {"robotico", "ruim", "descartar"}]
    elif categoria == "frequentes":
        filtrados = [i for i in itens if i.get("categoria") == "frequente"]
    elif categoria == "originais":
        filtrados = [i for i in itens if i.get("categoria") == "original"]
    else:
        filtrados = [i for i in itens if i.get("categoria") == categoria]
    return sorted(filtrados, key=lambda i: i.get("criado_em", 0), reverse=True)


def buscar_cache_aprovado(cache_hash: str) -> dict[str, Any] | None:
    """Retorna item aprovado exato para evitar regeração desnecessária."""
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
    for item in reversed(itens):
        if item.get("cache_hash") == cache_hash and item.get("status") in {"aprovado", "gerado"}:
            arq = Path(item.get("caminho_wav", ""))
            if arq.exists():
                return item
    return None


def adicionar_item(registro: dict[str, Any]) -> dict[str, Any]:
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        item = {
            "id": registro.get("id") or str(uuid.uuid4())[:12],
            "criado_em": registro.get("criado_em") or int(time.time() * 1000),
            "status": registro.get("status") or "gerado",
            "avaliacao_humana": registro.get("avaliacao_humana"),
            "nota_humana_texto": registro.get("nota_humana_texto"),
            **registro,
        }
        itens.append(item)
        _salvar_json(ARQUIVO_BIBLIOTECA, itens)
        return item


def atualizar_avaliacao(item_id: str, avaliacao: str, nota: str | None = None) -> dict[str, Any] | None:
    av = (avaliacao or "").strip().lower()
    if av not in AVALIACOES_VALIDAS:
        raise ValueError(f"Avaliação inválida: {av}. Use: {', '.join(sorted(AVALIACOES_VALIDAS))}")
    with _LOCK:
        itens: list[dict[str, Any]] = _ler_json(ARQUIVO_BIBLIOTECA, [])
        alvo = None
        for item in itens:
            if item.get("id") == item_id:
                item["avaliacao_humana"] = av
                item["avaliado_em"] = int(time.time() * 1000)
                if nota is not None:
                    item["nota_humana_texto"] = nota.strip()[:300]
                if av in {"excelente", "natural", "aceitavel"}:
                    item["status"] = "aprovado"
                else:
                    item["status"] = "rejeitado"
                alvo = item
                break
        if alvo is not None:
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
