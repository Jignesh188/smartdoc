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


def hard_quota(detail):
    return any(marker in str(detail).lower() for marker in (
        "insufficient_quota", "quota exceeded", "quota exhausted", "billing", "payment required",
    ))


def model_limit(status, detail=""):
    return str(status) in ("402", "429") or any(marker in str(detail).lower() for marker in (
        "rate_limit_exceeded", "rate limit exceeded", "too many requests",
        "insufficient_quota", "quota exceeded", "quota exhausted", "resource_exhausted",
    ))


class ModelUnavailable(Exception):
    reason = "is temporarily unavailable"

    def __init__(self, status=None):
        self.status_code = status
