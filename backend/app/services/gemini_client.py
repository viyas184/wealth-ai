"""Google Gemini API wrapper using the official google-genai SDK with Structured Outputs."""

from __future__ import annotations

import logging
from typing import Optional, Type, TypeVar

from pydantic import BaseModel

from app.config import get_settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class GeminiService:
    """Thin resilient wrapper around google-genai supporting Pydantic structured outputs."""

    def __init__(self) -> None:
        self._client = None

    @property
    def is_configured(self) -> bool:
        return get_settings().has_gemini_key

    def _get_client(self):
        if not self.is_configured:
            return None
        if self._client is None:
            from google import genai  # lazy import for fast startup & clean testing

            settings = get_settings()
            self._client = genai.Client(api_key=settings.gemini_api_key.strip())
        return self._client

    def generate_structured(
        self,
        prompt: str,
        response_schema: Type[T],
        system_instruction: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Optional[T]:
        """Call client.models.generate_content with Pydantic JSON schema enforcement.

        Tries configured primary model (e.g., gemini-3.8-flash) then configured fallback models.
        Returns None if GEMINI_API_KEY is not configured or all model attempts fail.
        """
        client = self._get_client()
        if client is None:
            return None

        from google.genai import types

        settings = get_settings()
        config_kwargs = {
            "response_mime_type": "application/json",
            "response_schema": response_schema,
            "temperature": temperature,
        }
        if system_instruction:
            config_kwargs["system_instruction"] = system_instruction

        config = types.GenerateContentConfig(**config_kwargs)

        for model_name in settings.fallback_model_list:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                # Prefer native parsed object when available
                parsed = getattr(response, "parsed", None)
                if isinstance(parsed, response_schema):
                    return parsed
                text = getattr(response, "text", None)
                if text:
                    return response_schema.model_validate_json(text)
            except Exception as exc:  # pragma: no cover - depends on external API/key
                logger.warning("Gemini model '%s' failed: %s", model_name, exc)
                continue

        return None


gemini_service = GeminiService()
