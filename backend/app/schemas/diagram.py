"""Models for the existing frontend API format (not the YAML file format)."""
from typing import Literal

from pydantic import BaseModel


class Position(BaseModel):
    x: float
    y: float


class ClassData(BaseModel):
    name: str
    attributes: list[str]
    methods: list[str]


class ClassNode(BaseModel):
    id: str
    type: Literal["umlClass"]
    position: Position
    data: ClassData


class DiagramEdge(BaseModel):
    id: str
    source: str
    target: str
    label: str


class DiagramResponse(BaseModel):
    nodes: list[ClassNode]
    edges: list[DiagramEdge]
