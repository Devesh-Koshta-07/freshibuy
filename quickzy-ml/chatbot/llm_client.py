"""
LLM Client — Abstraction layer for Ollama (primary) and Groq (fallback).
Handles API calls, retries, and model selection.
"""

import os
import json
from dotenv import load_dotenv

load_dotenv()


class LLMClient:
    def __init__(self):
        self.ollama_base = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        self.ollama_model = os.getenv("OLLAMA_MODEL", "llama3")
        self.groq_key = os.getenv("GROQ_API_KEY", "")
        self.groq_model = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")
        self._ollama_available: bool | None = None

    async def generate(self, system_prompt: str, user_message: str) -> str:
        """
        Generate a response using Ollama (primary) or Groq (fallback).
        """
        # Try Ollama first
        if self._ollama_available is not False:
            result = await self._try_ollama(system_prompt, user_message)
            if result is not None:
                self._ollama_available = True
                return result
            self._ollama_available = False
            print("[LLM] Ollama unavailable, falling back to Groq")

        # Fallback to Groq
        if self.groq_key:
            result = await self._try_groq(system_prompt, user_message)
            if result is not None:
                return result

        return (
            "I'm sorry, I'm unable to process your request right now. "
            "The prediction service is temporarily unavailable. Please try again later."
        )

    async def _try_ollama(self, system_prompt: str, user_message: str) -> str | None:
        """Call Ollama local API."""
        try:
            import httpx

            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    f"{self.ollama_base}/api/chat",
                    json={
                        "model": self.ollama_model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_message},
                        ],
                        "stream": False,
                        "options": {
                            "temperature": 0.7,
                            "top_p": 0.9,
                            "num_predict": 500,
                        },
                    },
                )
                if response.status_code == 200:
                    data = response.json()
                    return data.get("message", {}).get("content", "")
                return None
        except Exception as e:
            print(f"[LLM] Ollama error: {e}")
            return None

    async def _try_groq(self, system_prompt: str, user_message: str) -> str | None:
        """Call Groq API."""
        try:
            import httpx

            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.groq_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": self.groq_model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_message},
                        ],
                        "temperature": 0.7,
                        "max_tokens": 500,
                        "top_p": 0.9,
                    },
                )
                if response.status_code == 200:
                    data = response.json()
                    return (
                        data.get("choices", [{}])[0]
                        .get("message", {})
                        .get("content", "")
                    )
                else:
                    print(f"[LLM] Groq error {response.status_code}: {response.text}")
                    return None
        except Exception as e:
            print(f"[LLM] Groq error: {e}")
            return None

    async def health_check(self) -> dict:
        """Check which LLM backends are available."""
        result = {"ollama": False, "groq": False}

        try:
            import httpx

            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.ollama_base}/api/tags")
                result["ollama"] = resp.status_code == 200
        except Exception:
            pass

        result["groq"] = bool(self.groq_key)

        return result
