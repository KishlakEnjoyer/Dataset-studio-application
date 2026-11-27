import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from dataset_studio.datasets.csv_input import parse_csv
from dataset_studio.datasets.workspace import Workspace
from dataset_studio.errors import StudioError
from dataset_studio.main import create_app
from dataset_studio.schemas import ImportOptions

TOKEN = "test-workspace-token-12345678901234567890"
ROOT = "/api/v1"


@pytest.fixture
def client():
    return TestClient(create_app(TOKEN), headers={"Authorization": f"Bearer {TOKEN}"})


def write(tmp_path: Path, text: str, name: str = "fixture.csv") -> Path:
    path = tmp_path / name
    path.write_text(text, encoding="utf-8")
    return path


def load(client, path: Path, **options) -> dict:
    response = client.post(ROOT + "/datasets/import", json={"path": str(path), **options})
    assert response.status_code == 201, response.text
    return response.json()


def test_health_security_and_error_envelope(client):
    assert client.get(ROOT + "/health").json() == {"status": "ok", "version": "0.1.0"}
    untrusted = TestClient(create_app(TOKEN))
    assert untrusted.get(ROOT + "/health").status_code == 401
    cors = client.options(
        ROOT + "/health",
        headers={
            "Origin": "https://example.invalid",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert cors.status_code == 400
    assert "access-control-allow-origin" not in cors.headers
    invalid = client.post(ROOT + "/datasets/import", json={"path": "/test.csv", "skip_rows": -1})
    assert invalid.json()["error"]["code"] == "INVALID_REQUEST"
    native_upload = client.post(ROOT + "/datasets/upload/import?name=test.csv", content=b"x\n1\n")
    assert native_upload.status_code == 404


def test_full_workflow_and_source_preservation(client, tmp_path):
    path = write(
        tmp_path,
        "id,price,category,unused,current\n"
        "0123,1.5,North,,true\n0124,2,South,,false\n0125,2,South,,false\n"
        "0125,2,South,,false\n0126,inf,North,,true\n0127,,West,,true\n",
        "orders sample.csv",
    )
    contents = path.read_bytes()
    preview = client.post(ROOT + "/datasets/preview", json={"path": str(path)})
    assert preview.json()["rows"][0][0] == "0123"
    assert client.get(ROOT + "/datasets").json() is None
    dataset = load(client, path)
    endpoint = ROOT + "/datasets/" + dataset["id"]
    result = client.get(endpoint + "/overview").json()
    assert result["duplicate_rows"] == 1
    assert result["missing_cells"] == 7
    assert result["columns"][1]["unique_pct"] == 60
    assert {item["rule"] for item in result["issues"]} >= {"empty_column", "infinite_values"}
    detail = client.get(endpoint + "/columns/1").json()
    assert detail["numeric"]["mean"] == pytest.approx(1.875)
    assert detail["numeric"]["infinite"] == 1
    chart = client.get(endpoint + "/columns/1/distribution?bins=10").json()
    assert sum(item["count"] for item in chart["bins"]) == 4
    assert chart["excluded_infinite"] == chart["missing"] == 1
    query = client.post(
        endpoint + "/rows",
        json={
            "search": "south",
            "sort": "price",
            "descending": True,
            "offset": 1,
            "limit": 1,
            "filters": [{"column": "price", "mode": "range", "minimum": 1, "maximum": 3}],
        },
    ).json()
    assert query["total"] == 6 and query["filtered"] == 3
    assert query["rows"] == [{"id": 2, "cells": ["0125", 2, "South", None, False]}]
    assert client.get(endpoint + "/rows/4/cells/1").json() == "∞"
    assert client.get(endpoint + "/columns/40").status_code == 404
    assert client.delete(endpoint).status_code == 204
    assert client.get(endpoint + "/overview").json()["error"]["code"] == "DATASET_NOT_FOUND"
    assert path.read_bytes() == contents


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        (b"", "EMPTY_FILE"),
        (b"a,a\n1,2\n", "DUPLICATE_COLUMNS"),
        (b"a,b\n1\n", "CSV_ROW_WIDTH"),
        (b"a,b\n1,2,3\n", "CSV_ROW_WIDTH"),
        (b'a,b\n1,"unterminated\n', "INVALID_CSV"),
        (b"a,b\n1,\xff\n", "INVALID_ENCODING"),
        (b"a,b\n1,\x00\n", "INVALID_ENCODING"),
    ],
)
def test_invalid_csv(payload, code):
    with pytest.raises(StudioError) as error:
        parse_csv(payload, "fixture.csv", ImportOptions())
    assert error.value.code == code


def test_header_only_undefined_metrics_and_failed_replacement(client, tmp_path):
    dataset = load(client, write(tmp_path, "date,all_missing\n"))
    endpoint = ROOT + "/datasets/" + dataset["id"]
    result = client.get(endpoint + "/overview").json()
    assert result["dataset"]["row_count"] == 0
    assert result["missing_pct"] is None
    assert result["columns"][0]["unique_pct"] is None
    assert result["issues"][0]["rule"] == "empty_dataset"
    invalid = write(tmp_path, "a,a\n1,2\n", "bad.csv")
    assert client.post(ROOT + "/datasets/import", json={"path": str(invalid)}).status_code == 422
    assert client.get(ROOT + "/datasets").json()["id"] == dataset["id"]


def test_dialect_date_category_null_and_large_integer(client, tmp_path):
    path = write(
        tmp_path, "ignored\n1,25;2025-08-01;café;9007199254740993\n2,50;2025-08-02;unknown;0\n"
    )
    dataset = load(
        client,
        path,
        header=False,
        decimal=",",
        delimiter=";",
        skip_rows=1,
        missing_values=["unknown"],
    )
    assert [col["kind"] for col in dataset["columns"]] == [
        "number",
        "datetime",
        "category",
        "integer",
    ]
    endpoint = ROOT + "/datasets/" + dataset["id"]
    rows = client.post(endpoint + "/rows", json={}).json()["rows"]
    assert rows[0]["cells"][-1] == "9007199254740993"
    assert rows[1]["cells"][2] is None
    chart = client.get(endpoint + "/columns/2/distribution").json()
    assert chart["categories"] == [{"value": "café", "count": 1, "percentage": 100.0}]
    assert client.get(endpoint + "/columns/1").json()["dates"]["range_seconds"] == 86400


def test_export_selection_uses_original_values_and_neutralizes_formulas(client, tmp_path):
    value = "a" * 800
    file = write(tmp_path, "=column,comment\n@formula," + value + "\n")
    dataset = load(client, file)
    endpoint = ROOT + "/datasets/" + dataset["id"]
    assert client.post(endpoint + "/rows", json={}).json()["rows"][0]["cells"][1].endswith("…")
    result = client.post(
        endpoint + "/export/rows", json={"ids": [0], "columns": ["=column", "comment"]}
    )
    assert result.status_code == 200
    assert list(__import__("csv").reader(io.StringIO(result.json()["csv"]))) == [
        ["'=column", "comment"],
        ["'@formula", value],
    ]
    assert client.get(endpoint + "/rows/0/cells/1").json() == value


def test_example_is_explicit_and_replacement_invalidates_previous(client):
    assert client.get(ROOT + "/datasets").json() is None
    first = client.post(ROOT + "/datasets/example").json()
    assert first["row_count"] == 248 and first["source_path"] is None
    second = client.post(ROOT + "/datasets/example").json()
    assert first["id"] != second["id"]
    assert client.get(ROOT + "/datasets/" + first["id"] + "/overview").status_code == 404


def test_all_finite_stats_constant_and_all_infinite(client, tmp_path):
    data = load(client, write(tmp_path, "constant,infinite,mixed\n1,inf,1\n1,-inf,text\n1,inf,3\n"))
    endpoint = ROOT + "/datasets/" + data["id"]
    profile = client.get(endpoint + "/overview").json()
    assert profile["constant_columns"] == 1
    assert profile["columns"][2]["kind"] == "category"
    info = client.get(endpoint + "/columns/1").json()["numeric"]
    assert info["mean"] is None and info["infinite"] == 3
    assert client.get(endpoint + "/columns/1/distribution").json()["bins"] == []


def test_workspace_imports_windows_encoding_and_quoted_multiline():
    data = 'name;cost\r\n"Иван\r\nПетров";1,25\r\n'.encode("cp1251")
    workspace = Workspace()
    dataset = workspace.load(data, "local.csv", ImportOptions(encoding="cp1251", decimal=","))
    assert dataset.row_count == 1
    assert workspace.get(dataset.id).frame.iloc[0, 1] == 1.25
