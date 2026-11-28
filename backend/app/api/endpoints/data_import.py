from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Form
from sqlalchemy.orm import Session
import pandas as pd
import io
import json
from datetime import date
from math import isfinite
import re
from threading import Lock
from zipfile import BadZipFile
from sqlalchemy import text
from app.core.database import get_db
from app.models.domain import Transaction, Business

router = APIRouter()
# Serialize import requests within this server process so retries see committed rows.
import_lock = Lock()


def optional_text(row, field, default):
    value = row.get(field)
    return default if pd.isna(value) else str(value).strip() or default

def read_data_file(file):
    try:
        contents = io.BytesIO(file.file.read())
        filename = (file.filename or "").lower()
        if filename.endswith(".csv"):
            return pd.read_csv(contents, dtype=str, keep_default_na=False)
        if filename.endswith(".xlsx"):
            return pd.read_excel(contents)
    except pd.errors.EmptyDataError:
        return pd.DataFrame()
    except (ValueError, OSError, TypeError, KeyError, BadZipFile):
        raise HTTPException(status_code=400, detail="Could not read the file. Check that it is a valid CSV or XLSX.")
    raise HTTPException(status_code=400, detail="Upload a CSV or XLSX file.")


@router.post("/preview")
def preview_data_file(file: UploadFile = File(...)):
    df = read_data_file(file)
    return {
        "filename": file.filename,
        "columns": df.columns.tolist(),
        "total_rows": len(df),
        "preview": df.head(5).fillna("").to_dict(orient="records"),
    }


@router.post("/process")
def process_and_import_data(
    file: UploadFile = File(...),
    column_mapping: str = Form(...),  # JSON string mapping system field -> CSV column
    business_id: str = None,
    db: Session = Depends(get_db)
):
    try:
        mapping = json.loads(column_mapping)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON column mapping provided.")

    df = read_data_file(file)

    if df.empty:
        return {
            "status": "Failed",
            "total_rows": 0,
            "imported_count": 0,
            "duplicates_skipped": 0,
            "duplicate_rows": [],
            "error_count": 0,
            "errors": ["File contains no data rows."]
        }

    fields = {"date", "amount", "type", "description", "category",
              "payment_method", "department", "vendor_customer"}
    if not isinstance(mapping, dict) or any(
        field not in fields or not isinstance(column, str)
        for field, column in mapping.items()
    ):
        raise HTTPException(status_code=400, detail="Invalid column mapping.")
    mapping = {field: column for field, column in mapping.items() if column}
    if not {"date", "amount", "type"} <= mapping.keys():
        raise HTTPException(status_code=400, detail="Map date, amount, and type before importing.")
    if len(set(mapping.values())) != len(mapping) or not set(mapping.values()) <= set(df.columns):
        raise HTTPException(status_code=400, detail="Map each field to a distinct column in the file.")

    df = df[list(mapping.values())].rename(columns={column: field for field, column in mapping.items()})
    with import_lock:
        if db.get_bind().dialect.name == "sqlite":
            # Reserve the write transaction before reading existing rows.
            db.execute(text("BEGIN IMMEDIATE"))
        business = db.get(Business, business_id) if business_id else db.query(Business).first()
        if business is None:
            raise HTTPException(status_code=404, detail="Business not found.")
        return import_rows(db, business.id, df)


def transaction_key(date, amount, description, kind, category, payment, department, counterparty):
    return (
        date, amount, *(str(value or "").strip().casefold()
                        for value in (description, kind, category, payment, department, counterparty))
    )


def import_rows(db, business_id, df):
    errors = []
    valid_records = []
    duplicate_rows = []
    columns = (Transaction.date, Transaction.amount, Transaction.description, Transaction.type,
               Transaction.category, Transaction.payment_method, Transaction.department,
               Transaction.vendor_customer)
    seen = {
        transaction_key(*record)
        for record in db.query(*columns).filter(Transaction.business_id == business_id)
    }

    for row_num, (_, row) in enumerate(df.iterrows(), start=2):
        raw_date = row["date"]
        try:
            if isinstance(raw_date, pd.Timestamp) and not pd.isna(raw_date):
                parsed_date = raw_date.date()
            elif isinstance(raw_date, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_date.strip()):
                parsed_date = date.fromisoformat(raw_date.strip())
            else:
                raise ValueError
        except (ValueError, TypeError, OverflowError):
            errors.append(f"Row {row_num}: Provide a valid date (prefer YYYY-MM-DD).")
            continue

        try:
            amount = float(str(row["amount"]).replace("₹", "").replace(",", "").strip())
            if not isfinite(amount) or amount <= 0:
                raise ValueError
        except (ValueError, OverflowError):
            errors.append(f"Row {row_num}: Amount must be a finite positive number.")
            continue

        kind = optional_text(row, "type", "").capitalize()
        if kind not in ("Income", "Expense"):
            errors.append(f"Row {row_num}: Type must be Income or Expense.")
            continue

        description = optional_text(row, "description", "Imported Transaction")
        category = optional_text(row, "category", "Other")
        payment = optional_text(row, "payment_method", "Bank Transfer")
        department = optional_text(row, "department", "General")
        counterparty = optional_text(row, "vendor_customer", "")
        key = transaction_key(parsed_date, amount, description, kind, category, payment, department, counterparty)
        if key in seen:
            duplicate_rows.append(row_num)
            continue
        seen.add(key)
        valid_records.append(Transaction(
            business_id=business_id, date=parsed_date, description=description,
            type=kind, category=category, amount=amount, payment_method=payment,
            department=department, vendor_customer=counterparty, status="Completed",
        ))

    db.add_all(valid_records)
    db.commit()

    return {
        "status": "Success" if valid_records or duplicate_rows else "Failed",
        "total_rows": len(df),
        "imported_count": len(valid_records),
        "duplicates_skipped": len(duplicate_rows),
        "duplicate_rows": duplicate_rows[:20],
        "error_count": len(errors),
        "errors": errors[:20],
    }
