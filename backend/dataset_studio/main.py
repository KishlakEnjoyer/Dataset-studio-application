import logging
from hmac import compare_digest

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from dataset_studio.api.routes import routes
from dataset_studio.datasets.workspace import Workspace
from dataset_studio.errors import StudioError

logger = logging.getLogger("dataset_studio")


def create_app(token: str, *, web_uploads: bool = False) -> FastAPI:
    if len(token) < 32:
        raise ValueError("A session token of at least 32 characters is required.")
    app = FastAPI(
        title="Dataset Studio local API",
        version="0.1.0",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.include_router(routes(Workspace(), web_uploads=web_uploads), prefix="/api/v1")
    expected = ("Bearer " + token).encode("ascii")

    @app.middleware("http")
    async def authorize(request: Request, call_next):
        credential = request.headers.get("authorization", "").encode("latin-1")
        if not compare_digest(credential, expected):
            issue = StudioError("UNAUTHORIZED", "A valid local session is required.", 401)
            return JSONResponse(issue.envelope(), status_code=issue.status)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(StudioError)
    async def studio_error(_request: Request, exc: StudioError):
        return JSONResponse(exc.envelope(), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, exc: RequestValidationError):
        fields = [
            {"path": ".".join(map(str, err["loc"])), "type": err["type"]} for err in exc.errors()
        ]
        issue = StudioError(
            "INVALID_REQUEST", "The request contains invalid settings.", fields=fields
        )
        return JSONResponse(issue.envelope(), status_code=issue.status)

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException):
        issue = StudioError("HTTP_ERROR", str(exc.detail), exc.status_code)
        return JSONResponse(issue.envelope(), status_code=issue.status, headers=exc.headers)

    @app.exception_handler(Exception)
    async def unexpected_error(_request: Request, exc: Exception):
        logger.error("event=unhandled_request error_type=%s", type(exc).__name__)
        issue = StudioError(
            "INTERNAL_ERROR", "The local backend could not complete the request.", 500
        )
        return JSONResponse(issue.envelope(), status_code=500)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[],
        allow_methods=[],
        allow_headers=[],
    )
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
    )
    return app
