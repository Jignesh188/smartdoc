"""Provider error classification shared with chat."""
class ModelError(Exception):
    message = "The AI model is unavailable. Please try again later."

    def __init__(self, status=None, provider="Google Gemini"):
        self.status_code = status
        if status in (401, 403):
            self.message = f"{provider} rejected the configured credentials or access permissions."
        elif status == 404:
            self.message = f"The configured {provider} model was not found."
        elif status in (400, 422):
            self.message = f"{provider} rejected the model request."
        elif status == "config":
            self.message = f"{provider} credentials are missing."


class ModelLimit(ModelError):
    message = "Model limit reached. Please try again later."


def model_limit(status, detail=""):
    return str(status) in ("402", "429") or any(marker in str(detail).lower() for marker in (
        "rate_limit_exceeded", "rate limit exceeded", "too many requests",
        "insufficient_quota", "quota exceeded", "quota exhausted", "resource_exhausted",
    ))


class ModelUnavailable(Exception):
    reason = "is temporarily unavailable"

    def __init__(self, status=None):
        self.status_code = status

async def provider_budget(scope: str, rpm: int):
    """Apply a deployment-wide ceiling in addition to account limits."""
    if not rpm:
        return
    from fastapi import HTTPException
    from app.core.rate_limit import enforce_rate_limit
    try:
        await enforce_rate_limit("provider", scope, rpm)
    except HTTPException as exc:
        if exc.status_code == 429:
            raise ModelLimit(429, provider=scope) from None
        raise
