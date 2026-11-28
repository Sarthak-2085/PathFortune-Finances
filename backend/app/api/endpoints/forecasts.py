from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.domain import Business
from app.schemas.financial import ForecastResponse, ForecastCompareResponse, ForecastModelsResponse
from app.services.forecasting_service import InsufficientHistoryError, generate_forecasts, forecast_all_metrics, get_model_comparison_detail

router = APIRouter()

@router.get("", response_model=ForecastResponse)
def get_forecasting_data(
    metric: str = Query("revenue", enum=["revenue", "expenses", "net_profit", "cash_flow"]),
    horizon: int = Query(3, ge=1, le=6),
    business_id: str = None,
    db: Session = Depends(get_db)
):
    if not business_id:
        biz = db.query(Business).first()
        business_id = biz.id if biz else None

    try:
        return generate_forecasts(db, business_id, horizon_months=horizon, target_metric=metric)
    except InsufficientHistoryError as e:
        raise HTTPException(status_code=422, detail=str(e))

@router.get("/compare", response_model=ForecastCompareResponse)
def get_forecast_comparison(
    horizon: int = Query(3, ge=1, le=6),
    business_id: str = None,
    db: Session = Depends(get_db)
):
    if not business_id:
        biz = db.query(Business).first()
        business_id = biz.id if biz else None

    try:
        return forecast_all_metrics(db, business_id, horizon_months=horizon)
    except InsufficientHistoryError as e:
        raise HTTPException(status_code=422, detail=str(e))

@router.get("/models", response_model=ForecastModelsResponse)
def get_model_details(
    metric: str = Query("revenue", enum=["revenue", "expenses", "net_profit", "cash_flow"]),
    horizon: int = Query(3, ge=1, le=6),
    business_id: str = None,
    db: Session = Depends(get_db)
):
    if not business_id:
        biz = db.query(Business).first()
        business_id = biz.id if biz else None

    try:
        return get_model_comparison_detail(db, business_id, horizon_months=horizon, target_metric=metric)
    except InsufficientHistoryError as e:
        raise HTTPException(status_code=422, detail=str(e))
