"""Validated input and output contracts; monetary values are integer USD cents."""

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Cents = Annotated[int, Field(strict=True, ge=0, le=999_999_999)]
PositiveCents = Annotated[int, Field(strict=True, gt=0, le=999_999_999)]
Identifier = Annotated[str, Field(strict=True, min_length=1, max_length=64)]


def valid_date(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Use a calendar date in YYYY-MM-DD format")
    date.fromisoformat(value)
    return value


def valid_month(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}", value):
        raise ValueError("Use a calendar month in YYYY-MM format")
    date.fromisoformat(value + "-01")
    if value == "9999-12":
        raise ValueError("Month must be before December 9999")
    return value


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Category(Contract):
    id: str
    name: str
    color: str


class TransactionInput(Contract):
    description: Annotated[str, Field(strict=True, min_length=1, max_length=160)]
    amount_cents: PositiveCents
    kind: Literal["income", "expense"]
    category_id: Identifier
    occurred_on: str

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Description cannot be blank")
        return value

    @field_validator("occurred_on")
    @classmethod
    def calendar_date(cls, value: str) -> str:
        return valid_date(value)


class Transaction(TransactionInput):
    id: str
    created_at: str


class BudgetInput(Contract):
    month: str
    amount_cents: Cents

    @field_validator("month")
    @classmethod
    def calendar_month(cls, value: str) -> str:
        return valid_month(value)


class Budget(BudgetInput):
    category_id: str
    spent_cents: int
    remaining_cents: int
    percentage: float | None


class CategorySpending(Contract):
    category_id: str
    name: str
    color: str
    expense_cents: int


class TrendPoint(Contract):
    date: str
    income_cents: int
    expense_cents: int
    balance_cents: int


class Summary(Contract):
    start: str | None
    end: str | None
    income_cents: int
    expense_cents: int
    balance_cents: int
    transaction_count: int
    categories: list[CategorySpending]
    trend: list[TrendPoint]


class Health(Contract):
    status: Literal["ok"]
    application: Literal["project100-finance"]
    schema_version: Literal[1]
