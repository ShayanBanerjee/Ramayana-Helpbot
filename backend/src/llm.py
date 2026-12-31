"""One door to the language model, whoever serves it.

OpenAI, Ollama, LM Studio, llama.cpp's llama-server and vLLM all speak the same
OpenAI-style HTTP API, so switching between them is configuration, not code:

    LLM_PROVIDER=ollama
    LLM_MODEL=qwen3.5:9b

Every call passes through one process-wide gate (LLM_MAX_CONCURRENCY). A council
is several calls at once and many readers can ask at once; a hosted API shrugs
that off, but a local model given more requests than it has slots slows down for
everybody. Waiting at the gate keeps each running answer fast.
"""
import os
import re
import threading
from dataclasses import dataclass, replace
from typing import Iterator, Optional

from src import ledger

# provider -> (base_url, default model, default concurrency)
PROVIDERS = {
    "openai": (None, "gpt-6-luna", 24),
    "ollama": ("http://127.0.0.1:11434/v1", "qwen3.5:9b", 4),
    "lmstudio": ("http://127.0.0.1:1234/v1", "local-model", 4),
    "llamacpp": ("http://127.0.0.1:8081/v1", "local-model", 4),
    "vllm": ("http://127.0.0.1:8000/v1", "local-model", 32),
}


@dataclass(frozen=True)
class Settings:
    provider: str
    model: str
    base_url: Optional[str]
    api_key: str
    max_concurrency: int
    timeout: float

    @property
    def is_local(self) -> bool:
        return self.provider != "openai"


def settings() -> Settings:
    provider = os.getenv("LLM_PROVIDER", "openai").strip().lower()
    if provider not in PROVIDERS:
        raise ValueError(f"LLM_PROVIDER={provider!r} is not one of {', '.join(PROVIDERS)}")
    url, model, concurrency = PROVIDERS[provider]
    local = provider != "openai"
    return Settings(
        provider=provider,
        # OPENAI_MODEL / OPENAI_API_KEY stay the names for OpenAI, and are never sent to another server.
        model=os.getenv("LLM_MODEL") or (model if local else os.getenv("OPENAI_MODEL") or model),
        base_url=os.getenv("LLM_BASE_URL") or url,
        api_key=(os.getenv("LLM_API_KEY") or "local") if local else os.getenv("OPENAI_API_KEY", ""),
        max_concurrency=max(1, int(os.getenv("LLM_MAX_CONCURRENCY") or concurrency)),
        timeout=float(os.getenv("LLM_TIMEOUT") or (300 if local else 90)),
    )


# GPT-5 and later think before they write, and bill for it. Grantha's answers are held to retrieved
# passages, so that thought buys little: "none" starts the answer sooner and costs less. Older models
# reject the setting. OPENAI_REASONING_EFFORT=low is there to try.
_REASONING_MODEL = re.compile(r"^gpt-(?:[5-9]|\d\d)")


def openai_options(model: str) -> dict:
    if not _REASONING_MODEL.match(model):
        return {"temperature": 0.2}
    effort = os.getenv("OPENAI_REASONING_EFFORT") or "none"
    # A model that is reasoning accepts only its default temperature.
    return {"reasoning_effort": effort, **({"temperature": 0.4} if effort == "none" else {})}


# Reasoning models may think aloud before answering; readers should only get the answer.
_THINK_RE = re.compile(r"<think>.*?(?:</think>|\Z)", re.DOTALL)


def strip_thinking(text: str) -> str:
    return _THINK_RE.sub("", text or "").lstrip()


@dataclass
class Reply:
    content: str
    usage_metadata: Optional[dict] = None


class LLM:
    """`invoke(prompt)` for a whole reply, `stream(prompt)` for pieces of one."""

    def __init__(self, config: Settings):
        from langchain_openai import ChatOpenAI

        self.config = config
        self.model_name = config.model
        self._gate = threading.BoundedSemaphore(config.max_concurrency)
        extra = {"temperature": 0.2} if config.is_local else openai_options(config.model)
        if config.is_local:
            # Asks hybrid reasoning models (Qwen 3.x and friends) to answer directly: a silent minute
            # of thought before each word is no use in a chat. Servers ignore what they don't support.
            extra["extra_body"] = {"reasoning_effort": "none", "chat_template_kwargs": {"enable_thinking": False}}
        self._chat = ChatOpenAI(
            model=config.model,
            api_key=config.api_key,
            base_url=config.base_url,
            timeout=config.timeout,
            max_retries=2,
            stream_usage=True,
            **extra,
        )

    def invoke(self, prompt) -> Reply:
        with self._gate:
            resp = self._chat.invoke(prompt)
        ledger.record(self.model_name, resp.usage_metadata)
        return Reply(strip_thinking(resp.content), resp.usage_metadata)

    def stream(self, prompt) -> Iterator[Reply]:
        """Yields text as it arrives. The last item is empty and carries token usage."""
        usage, raw, sent = None, "", 0
        with self._gate:
            for chunk in self._chat.stream(prompt):
                usage = chunk.usage_metadata or usage
                raw += chunk.content or ""
                # A reply that may still turn out to open with <think> is held back.
                if "<think>".startswith(raw.lstrip()[:7]) and len(raw.lstrip()) < 7:
                    continue
                visible = strip_thinking(raw)
                if len(visible) > sent:
                    yield Reply(visible[sent:])
                    sent = len(visible)
        ledger.record(self.model_name, usage)
        visible = strip_thinking(raw)
        yield Reply(visible[sent:], usage)


_instances = {}
_instances_lock = threading.Lock()


def get_llm(model: str = "") -> LLM:
    """The shared client: one connection pool and one gate per configuration. `model` overrides the
    one in .env, for OpenAI only: a local server has just the model it was started with."""
    config = settings()
    if model and not config.is_local:
        config = replace(config, model=model)
    with _instances_lock:
        if config not in _instances:
            _instances[config] = LLM(config)
        return _instances[config]


def explain_failure(error: Exception) -> str:
    """What to tell the reader when the model fails. Details stay in the server log."""
    code = getattr(error, "code", None) or ""
    if code in ("credit_balance_exhausted", "insufficient_quota"):
        return "The AI account behind Grantha has run out of credits. The library and voices still work; please try again later."
    status = getattr(error, "status_code", None)
    if status in (401, 403):
        return "Grantha could not sign in to its AI provider. The API key needs checking."
    if status == 429:
        return "Many readers are asking at once. Please try again in a minute."
    if type(error).__name__ in ("APIConnectionError", "APITimeoutError"):
        return "Grantha could not reach its language model. Please try again shortly."
    return "The assistant could not generate a response. Please try again."
