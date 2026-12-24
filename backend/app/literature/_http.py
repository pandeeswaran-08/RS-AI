import time

import httpx


def request_with_retry(
    client: httpx.Client,
    url: str,
    params: dict[str, str | int],
    *,
    error_cls: type[Exception],
    service_name: str,
    max_retries: int = 2,
) -> httpx.Response:
    """Shared GET helper retrying transient 429/5xx, timeout, and network errors."""
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = client.get(url, params=params)
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_retries:
                time.sleep(0.35 * (attempt + 1))
                continue
            resp.raise_for_status()
            return resp
        except (httpx.TimeoutException, httpx.NetworkError) as exc:
            last_exc = exc
            if attempt < max_retries:
                time.sleep(0.35 * (attempt + 1))
                continue
            raise error_cls(f"{service_name} request failed: {exc}") from exc
        except httpx.HTTPStatusError as exc:
            raise error_cls(
                f"{service_name} API returned HTTP {exc.response.status_code}."
            ) from exc
    raise error_cls(f"{service_name} request failed: {last_exc}")
