from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.main import create_app
from app.services.diagrams import get_example_diagram


@pytest.fixture
def client():
    with TestClient(create_app(Settings(_env_file=None))) as test_client:
        yield test_client


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "name": "LittleU"}


def test_diagram_preserves_original_payload(client):
    response = client.get("/api/diagram")
    assert response.status_code == 200
    diagram = response.json()
    assert set(diagram) == {"nodes", "edges"}
    assert [node["id"] for node in diagram["nodes"]] == ["reader", "loan", "book"]
    assert diagram["nodes"][0] == {
        "id": "reader", "type": "umlClass",
        "position": {"x": 70, "y": 160},
        "data": {"name": "Reader", "attributes": ["- id: string", "- name: string"],
                 "methods": ["+ borrow(book): void", "+ returnBook(book): void"]},
    }
    assert diagram["edges"] == [
        {"id": "reader-loan", "source": "reader", "target": "loan", "label": "borrows"},
        {"id": "loan-book", "source": "loan", "target": "book", "label": "references"},
    ]
    node_ids = {node["id"] for node in diagram["nodes"]}
    assert all(edge["source"] in node_ids and edge["target"] in node_ids for edge in diagram["edges"])


def test_example_mutations_do_not_leak():
    first = get_example_diagram()
    first.nodes[0].data.attributes.append("- injected: string")
    first.edges.clear()
    second = get_example_diagram()
    assert second.nodes[0].data.attributes == ["- id: string", "- name: string"]
    assert len(second.edges) == 2


def test_openapi_documents_response_models(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert set(schema["paths"]) == {"/api/health", "/api/diagram"}
    model = schema["paths"]["/api/diagram"]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    assert model["$ref"].endswith("/DiagramResponse")
    assert client.get("/docs").status_code == 200


def test_environment_configuration(monkeypatch):
    monkeypatch.setenv("LITTLEU_APP_NAME", "LittleU Test")
    settings = Settings(_env_file=None)
    with TestClient(create_app(settings)) as configured_client:
        assert configured_client.get("/openapi.json").json()["info"]["title"] == "LittleU Test"


def test_unsupported_route_and_method(client):
    assert client.get("/api/missing").status_code == 404
    assert client.post("/api/diagram", json={}).status_code == 405


def test_legacy_entry_point():
    from main import app
    from app.main import app as canonical_app
    assert app is canonical_app
