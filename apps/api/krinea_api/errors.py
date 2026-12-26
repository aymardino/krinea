"""Refusals the web app can put in the reader's language.

A refusal keeps its English `detail` (for the logs, the API docs and scripts) and carries a
`code` that the interface translates, with the `params` its sentence needs. The codes are the
keys of `apiErrors` in apps/web/messages; tests/test_error_codes.py checks that each has a
sentence in both languages."""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse


class Refusal(HTTPException):
    """An HTTPException with a stable code: `raise Refusal(401, "bad_credentials", "Wrong email or password")`."""

    def __init__(self, status_code: int, code: str, detail: str, **params: Any):
        super().__init__(status_code, detail)
        self.code = code
        self.params = params


async def refusal_handler(_: Request, exc: Refusal) -> JSONResponse:
    body: dict[str, Any] = {"detail": exc.detail, "code": exc.code}
    if exc.params:
        body["params"] = exc.params
    return JSONResponse(body, status_code=exc.status_code)
