from dataclasses import dataclass
import time

import httpx

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)

# Short-lived cooldown when primary model returns 503/429 in live sessions
_CONGESTED_MODEL_UNTIL: dict[tuple[str, str], float] = {}
# Short-lived answer cache for repeated live questions over identical excerpts
_LLM_SUMMARY_TTL_SEC = 180.0
_LLM_SUMMARY_CACHE_MAX = 32
_LLM_SUMMARY_CACHE: dict[tuple, tuple[float, "LLMGenerationResult"]] = {}


def _cache_llm_summary(cache_key: tuple, result: "LLMGenerationResult") -> None:
    if len(_LLM_SUMMARY_CACHE) >= _LLM_SUMMARY_CACHE_MAX:
        oldest = min(_LLM_SUMMARY_CACHE, key=lambda k: _LLM_SUMMARY_CACHE[k][0])
        _LLM_SUMMARY_CACHE.pop(oldest, None)
    _LLM_SUMMARY_CACHE[cache_key] = (time.monotonic(), result)


@dataclass
class LLMGenerationResult:
    """Result from optional LLM call or retrieval-only fallback."""

    text: str
    used_llm: bool
    provider: str
    model: str | None = None
    warning: str | None = None


def extract_gemini_interaction_text(payload: dict) -> str:
    """
    Extract plain text response from Google Gemini Interactions API JSON payload.
    Supports `steps` (type='model_output' -> content blocks) and fallback shapes.
    """
    chunks: list[str] = []

    steps = payload.get("steps")
    if isinstance(steps, list):
        for step in steps:
            if not isinstance(step, dict):
                continue
            if step.get("type") == "model_output":
                for block in step.get("content") or []:
                    if isinstance(block, dict) and block.get("text"):
                        chunks.append(str(block["text"]).strip())

    if chunks:
        return "\n".join(c for c in chunks if c)

    outputs = payload.get("outputs")
    if isinstance(outputs, list):
        for out in outputs:
            if isinstance(out, dict) and out.get("text"):
                chunks.append(str(out["text"]).strip())
        if chunks:
            return "\n".join(c for c in chunks if c)

    direct = payload.get("output_text") or payload.get("text")
    if isinstance(direct, str) and direct.strip():
        return direct.strip()
    return ""


def _build_grounded_prompt(question: str, evidence_snippets: list[str]) -> str:
    context_block = "\n".join(
        f"[Source {i + 1}] {snippet}" for i, snippet in enumerate(evidence_snippets[:6])
    )
    return (
        "You are a scientific bioinformatics assistant. Answer ONLY using the numbered "
        "source excerpts below. Cite sources inline as [Source N]. Do not invent papers, "
        "genes, mechanisms, or causal claims not supported by the excerpts.\n\n"
        f"Research Question: {question}\n\n"
        f"Retrieved Sources:\n{context_block}\n\n"
        "Concise Source-Grounded Summary:"
    )


class GeminiInteractionsClient:
    """
    Optional Google Gemini Interactions API client (/v1beta/interactions).
    Enforces strict source-grounded summarization and falls back cleanly on unavailability.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.enabled = settings.ENABLE_LLM
        self.api_key = settings.GEMINI_API_KEY.strip()
        self.model = settings.GEMINI_MODEL.strip() or "gemini-4-hydrogen"
        self.fallback_model = settings.GEMINI_FALLBACK_MODEL.strip()
        self.url = settings.GEMINI_INTERACTIONS_URL.strip()
        self.timeout = settings.EXTERNAL_API_TIMEOUT_SEC
        self._http_client = http_client

    def _post_interaction(
        self, client: httpx.Client, *, model: str, prompt: str
    ) -> tuple[str | None, int | None, str | None]:
        resp = client.post(
            self.url,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key,
            },
            json={"model": model, "input": prompt},
        )
        if resp.status_code >= 400:
            err_msg = resp.text[:300]
            try:
                err_json = resp.json()
                err_msg = str(
                    (err_json.get("error") or {}).get("message") or err_msg
                )
            except Exception:
                pass
            return None, resp.status_code, err_msg

        text = extract_gemini_interaction_text(resp.json())
        if not text:
            return None, resp.status_code, "Empty response text from Gemini Interactions API."
        return text, resp.status_code, None

    def generate_grounded_summary(
        self,
        *,
        question: str,
        evidence_snippets: list[str],
        fallback_summary: str,
    ) -> LLMGenerationResult:
        if not self.enabled or not self.api_key:
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
            )

        if not evidence_snippets:
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
                warning="No retrieved evidence chunks available for grounded LLM synthesis.",
            )

        prompt = _build_grounded_prompt(question, evidence_snippets)
        own_client = self._http_client is None
        cache_key = (
            self.url,
            " ".join(question.lower().split()),
            tuple(evidence_snippets[:6]),
        )
        if own_client and cache_key in _LLM_SUMMARY_CACHE:
            ts, cached_res = _LLM_SUMMARY_CACHE[cache_key]
            if (time.monotonic() - ts) <= _LLM_SUMMARY_TTL_SEC:
                return cached_res

        client = self._http_client or httpx.Client(timeout=self.timeout)
        model_key = (self.url, self.model)
        skip_primary = (
            own_client
            and bool(self.fallback_model)
            and self.fallback_model != self.model
            and time.monotonic() < _CONGESTED_MODEL_UNTIL.get(model_key, 0.0)
        )
        try:
            if skip_primary:
                text, status_code, err_msg = None, 503, f"Primary model '{self.model}' temporarily cooled down"
            else:
                text, status_code, err_msg = self._post_interaction(
                    client, model=self.model, prompt=prompt
                )
            if text:
                result = LLMGenerationResult(
                    text=text,
                    used_llm=True,
                    provider="gemini",
                    model=self.model,
                )
                if own_client:
                    _cache_llm_summary(cache_key, result)
                return result

            if (
                status_code in (429, 500, 502, 503, 504)
                and self.fallback_model
                and self.fallback_model != self.model
            ):
                if own_client and status_code in (429, 503):
                    _CONGESTED_MODEL_UNTIL[model_key] = time.monotonic() + 120.0
                if not skip_primary:
                    logger.info(
                        "Gemini model '%s' returned HTTP %s; trying fallback model '%s'.",
                        self.model,
                        status_code,
                        self.fallback_model,
                    )
                fb_text, _fb_status, fb_err = self._post_interaction(
                    client, model=self.fallback_model, prompt=prompt
                )
                if fb_text:
                    result = LLMGenerationResult(
                        text=fb_text,
                        used_llm=True,
                        provider="gemini",
                        model=self.fallback_model,
                        warning=(
                            f"Primary model '{self.model}' unavailable (HTTP {status_code}); "
                            f"used fallback '{self.fallback_model}'."
                        ),
                    )
                    if own_client:
                        _cache_llm_summary(cache_key, result)
                    return result
                err_msg = fb_err or err_msg

            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
                warning=f"Gemini Interactions API unavailable ({err_msg}); returned retrieval-only synthesis.",
            )
        except Exception as exc:
            logger.info("Gemini Interactions API error (%s); using retrieval-only mode.", exc)
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
                warning=f"Gemini API request failed ({exc}); returned retrieval-only synthesis.",
            )
        finally:
            if own_client:
                client.close()


class LocalOllamaClient:
    """
    Optional local Ollama LLM abstraction.
    Never required for retrieval, BM25 indexing, or citation validation.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.enabled = settings.ENABLE_LLM
        self.base_url = settings.OLLAMA_BASE_URL.rstrip("/")
        self.model = settings.OLLAMA_MODEL
        self.timeout = settings.EXTERNAL_API_TIMEOUT_SEC
        self._http_client = http_client

    def generate_grounded_summary(
        self,
        *,
        question: str,
        evidence_snippets: list[str],
        fallback_summary: str,
    ) -> LLMGenerationResult:
        """
        Generate a strictly source-grounded summary if ENABLE_LLM=True and Ollama responds;
        otherwise return the deterministic retrieval-only summary cleanly.
        """
        if not self.enabled:
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
            )

        if not evidence_snippets:
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
                warning="No retrieved evidence chunks available for grounded LLM synthesis.",
            )

        prompt = _build_grounded_prompt(question, evidence_snippets)
        own_client = self._http_client is None
        client = self._http_client or httpx.Client(timeout=self.timeout)
        try:
            resp = client.post(
                f"{self.base_url}/api/generate",
                json={
                    "model": self.model,
                    "prompt": prompt,
                    "stream": False,
                    "options": {"temperature": 0.1},
                },
            )
            resp.raise_for_status()
            generated = str(resp.json().get("response") or "").strip()
            if generated:
                return LLMGenerationResult(
                    text=generated,
                    used_llm=True,
                    provider="ollama",
                    model=self.model,
                )
        except Exception as exc:
            logger.info("Local Ollama unavailable (%s); falling back to retrieval-only mode.", exc)
            return LLMGenerationResult(
                text=fallback_summary,
                used_llm=False,
                provider="retrieval-only",
                warning=f"Local LLM unavailable ({exc}); returned retrieval-only synthesis.",
            )
        finally:
            if own_client:
                client.close()

        return LLMGenerationResult(
            text=fallback_summary,
            used_llm=False,
            provider="retrieval-only",
            warning="Local Ollama returned an empty response; used retrieval-only summary.",
        )


def get_llm_client(
    settings: Settings,
    *,
    http_client: httpx.Client | None = None,
) -> GeminiInteractionsClient | LocalOllamaClient:
    """
    Select the configured optional LLM client (Gemini Interactions API or local Ollama).
    When ENABLE_LLM=False, calls return deterministic retrieval-only output with zero I/O.
    """
    provider = settings.LLM_PROVIDER.lower().strip()
    if provider == "gemini" or (provider == "auto" and settings.GEMINI_API_KEY.strip()):
        return GeminiInteractionsClient(settings, http_client=http_client)
    return LocalOllamaClient(settings, http_client=http_client)
