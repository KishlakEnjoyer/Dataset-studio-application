from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Path, Query, Request, Response
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from dataset_studio.datasets.csv_input import MAX_BYTES, file_format, preview_csv, source_file
from dataset_studio.datasets.workspace import Workspace, export_rows, get_cell, get_rows
from dataset_studio.errors import StudioError
from dataset_studio.schemas import (
    Cell,
    ColumnDetail,
    CsvExport,
    Dataset,
    Distribution,
    ExportRows,
    FileImport,
    Health,
    ImportOptions,
    Overview,
    Preview,
    RowQuery,
    Rows,
)

Index = Annotated[int, Path(ge=0)]


def routes(workspace: Workspace, *, web_uploads: bool) -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    def health() -> Health:
        return Health()

    @router.get("/datasets")
    def current_dataset() -> Dataset | None:
        return workspace.current()

    @router.post("/datasets/preview")
    def preview_file(request: FileImport) -> Preview:
        with source_file(request.path) as (content, name, _):
            return preview_csv(content, name, request)

    @router.post("/datasets/import", status_code=201)
    def import_file(request: FileImport) -> Dataset:
        return workspace.import_file(request)

    @router.post("/datasets/example", status_code=201)
    def open_example() -> Dataset:
        return workspace.example()

    @router.post("/datasets/upload/{mode}")
    async def upload(
        request: Request,
        mode: Literal["preview", "import"],
        name: Annotated[str, Query(min_length=1, max_length=255)],
        options: Annotated[str, Query(max_length=4096)] = "{}",
    ) -> Preview | Dataset:
        if not web_uploads:
            raise StudioError("ROUTE_NOT_FOUND", "This route is unavailable.", 404)
        if "/" in name or "\\" in name or "\0" in name:
            raise StudioError("INVALID_PATH", "The uploaded file name is invalid.")
        file_format(name)
        try:
            parsed_options = ImportOptions.model_validate_json(options)
        except ValidationError as exc:
            raise StudioError("INVALID_REQUEST", "The import settings are invalid.") from exc
        content = bytearray()
        async for chunk in request.stream():
            if len(content) + len(chunk) > MAX_BYTES:
                raise StudioError("FILE_TOO_LARGE", "Imports are limited to 32 MiB.", 413)
            content.extend(chunk)
        if mode == "preview":
            return await run_in_threadpool(preview_csv, bytes(content), name, parsed_options)
        return await run_in_threadpool(workspace.load, bytes(content), name, parsed_options)

    @router.delete("/datasets/{dataset_id}", status_code=204)
    def close_dataset(dataset_id: UUID) -> Response:
        workspace.close(str(dataset_id))
        return Response(status_code=204)

    @router.get("/datasets/{dataset_id}/overview")
    def dataset_overview(dataset_id: UUID) -> Overview:
        return workspace.get(str(dataset_id)).inspect()

    @router.post("/datasets/{dataset_id}/rows")
    def dataset_rows(dataset_id: UUID, query: RowQuery) -> Rows:
        return get_rows(workspace.get(str(dataset_id)).frame, query)

    @router.get("/datasets/{dataset_id}/columns/{column}")
    def column_detail(dataset_id: UUID, column: Index) -> ColumnDetail:
        return workspace.get(str(dataset_id)).get_column_detail(column)

    @router.get("/datasets/{dataset_id}/columns/{column}/distribution")
    def column_distribution(
        dataset_id: UUID,
        column: Index,
        bins: Annotated[int, Query(ge=5, le=80)] = 20,
        top: Annotated[int, Query(ge=3, le=30)] = 10,
    ) -> Distribution:
        return workspace.get(str(dataset_id)).get_distribution(column, bins, top)

    @router.get("/datasets/{dataset_id}/rows/{row}/cells/{column}")
    def dataset_cell(dataset_id: UUID, row: Index, column: Index) -> Cell:
        return get_cell(workspace.get(str(dataset_id)), row, column)

    @router.post("/datasets/{dataset_id}/export/rows")
    def selected_rows(dataset_id: UUID, request: ExportRows) -> CsvExport:
        content = export_rows(workspace.get(str(dataset_id)).frame, request)
        return CsvExport(csv=content)

    return router
