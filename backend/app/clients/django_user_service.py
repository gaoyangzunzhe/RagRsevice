import json
from dataclasses import dataclass
from typing import Any
from urllib import error, request

from fastapi import HTTPException

from ..core.config import DJANGO_AUTH_BASE_URL


@dataclass(slots=True)
class ProxyResult:
    status_code: int
    content_type: str
    body: bytes


class DjangoUserServiceClient:
    def _request_json(
        self,
        method: str,
        url: str,
        payload: dict[str, Any] | None = None,
        authorization: str | None = None,
    ) -> ProxyResult:
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        outgoing_request = request.Request(url, data=body, method=method)
        outgoing_request.add_header("Accept", "application/json")
        outgoing_request.add_header("Content-Type", "application/json")
        if authorization:
            outgoing_request.add_header("Authorization", authorization)

        try:
            with request.urlopen(outgoing_request, timeout=8) as response:
                return ProxyResult(
                    status_code=response.status,
                    content_type=response.headers.get(
                        "Content-Type", "application/json"
                    ),
                    body=response.read(),
                )
        except error.HTTPError as exc:
            return ProxyResult(
                status_code=exc.code,
                content_type=exc.headers.get("Content-Type", "application/json"),
                body=exc.read(),
            )
        except error.URLError as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Unable to reach Django user service: {exc.reason}",
            ) from exc

    def register(self, payload: dict[str, Any]) -> ProxyResult:
        return self._request_json("POST", f"{DJANGO_AUTH_BASE_URL}/register/", payload)

    def login(self, payload: dict[str, Any]) -> ProxyResult:
        return self._request_json("POST", f"{DJANGO_AUTH_BASE_URL}/login/", payload)

    def refresh(self, payload: dict[str, Any]) -> ProxyResult:
        return self._request_json("POST", f"{DJANGO_AUTH_BASE_URL}/refresh/", payload)

    def get_profile(self, authorization: str | None) -> ProxyResult:
        return self._request_json(
            "GET", f"{DJANGO_AUTH_BASE_URL}/me/", authorization=authorization
        )

    def update_profile(
        self, payload: dict[str, Any], authorization: str | None
    ) -> ProxyResult:
        return self._request_json(
            "PATCH",
            f"{DJANGO_AUTH_BASE_URL}/me/",
            payload=payload,
            authorization=authorization,
        )
