import datetime
import uuid
from typing import Annotated, Literal

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_serializer,
    field_validator,
)

import timestamps

Category = Literal["alimentation", "boissons", "entretien", "hygiene", "outils", "other"]

MAX_CHANGES_PER_SYNC = 500

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class ItemChange(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "description": "A single item as pushed by a client (no server-assigned fields)."
        }
    )

    id: uuid.UUID
    name: NonBlank
    unit: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None = None
    category: Category = "other"
    quantity: Annotated[float, Field(ge=0, allow_inf_nan=False)]
    updated_at: AwareDatetime
    updated_by: NonBlank

    @field_validator("updated_at")
    @classmethod
    def _truncate_to_milliseconds(
        cls, value: datetime.datetime
    ) -> datetime.datetime:
        return timestamps.parse(timestamps.to_js_iso_string(value))

    @field_serializer("updated_at")
    def _serialise_as_js_iso_string(self, value: datetime.datetime) -> str:
        return timestamps.to_js_iso_string(value)


class Item(ItemChange):
    model_config = ConfigDict(
        json_schema_extra={
            "description": "An item as stored and returned by the server, carrying its seq."
        }
    )

    seq: int


class SyncRequest(BaseModel):
    since: int = Field(0, ge=0)
    changes: list[ItemChange] = Field(default_factory=list, max_length=MAX_CHANGES_PER_SYNC)


class SyncResponse(BaseModel):
    cursor: int
    changes: list[Item]
    rejected: list[uuid.UUID]


class AuthRequest(BaseModel):
    passphrase: str


class AuthResponse(BaseModel):
    token: str
