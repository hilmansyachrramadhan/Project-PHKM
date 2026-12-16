import os
from fastapi import Header, HTTPException, status

SERVICE_TOKEN = os.environ.get("WF360_DS_SERVICE_TOKEN", "wf360-internal-ds-token-dev")


def verify_service_token(x_service_token: str | None = Header(default=None)) -> str:
    if not x_service_token or x_service_token != SERVICE_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing service authentication token.",
        )
    return x_service_token
