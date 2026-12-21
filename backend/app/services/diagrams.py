"""Example diagram data; no database or AI calls yet."""
from app.schemas.diagram import DiagramResponse


def get_example_diagram() -> DiagramResponse:
    return DiagramResponse.model_validate({
        "nodes": [
            {
                "id": "reader", "type": "umlClass",
                "position": {"x": 70, "y": 160},
                "data": {
                    "name": "Reader",
                    "attributes": ["- id: string", "- name: string"],
                    "methods": ["+ borrow(book): void", "+ returnBook(book): void"],
                },
            },
            {
                "id": "loan", "type": "umlClass",
                "position": {"x": 430, "y": 60},
                "data": {
                    "name": "Loan",
                    "attributes": ["- borrowedAt: Date", "- returnedAt: Date"],
                    "methods": ["+ close(): void"],
                },
            },
            {
                "id": "book", "type": "umlClass",
                "position": {"x": 790, "y": 200},
                "data": {
                    "name": "Book",
                    "attributes": ["- isbn: string", "- title: string"],
                    "methods": ["+ isAvailable(): boolean"],
                },
            },
        ],
        "edges": [
            {"id": "reader-loan", "source": "reader", "target": "loan", "label": "borrows"},
            {"id": "loan-book", "source": "loan", "target": "book", "label": "references"},
        ],
    })
