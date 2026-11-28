import pandas as pd
import pytest

from app.services.forecasting_service import evaluate, forecast_metric


def monthly(values):
    return pd.DataFrame({
        "month": pd.period_range("2024-01", periods=len(values), freq="M").astype(str),
        "net_profit": values,
    })


def test_backtest_uses_only_data_available_at_each_horizon_cutoff():
    series = monthly([5, 5, 5, 5, 10, 20, 999, 0, -15, 12])
    _, _, _, models, selected, _ = evaluate(series, "net_profit", 2)
    last, average = models[:2]
    assert last["model_name"] == "Last observed value"
    assert average["model_name"] == "Three-month moving average"
    assert last["backtest_predictions"] == [
        {"month": "2024-08", "actual": 0, "predicted": 20},
        {"month": "2024-09", "actual": -15, "predicted": 999},
        {"month": "2024-10", "actual": 12, "predicted": 0},
    ]
    assert average["backtest_predictions"][0]["predicted"] == pytest.approx(((5 + 10 + 20) / 3 + 10 + 20) / 3)
    assert last["metrics"]["MAE"] == pytest.approx((20 + 1014 + 12) / 3)
    assert next(model for model in models if model["model_name"] == selected)["metrics"]["MAE"] == min(
        model["metrics"]["MAE"] for model in models
    )


def test_short_history_falls_back_without_an_accuracy_result():
    result = forecast_metric(monthly([-3, -2, -1, 0, -1, -10]), "net_profit", 2)
    assert result["selected_model"] == "Last observed value"
    assert result["evaluation_metrics"] is None
    assert result["all_model_evaluations"] == {}
    assert "needed to compare" in result["evaluation_note"]
    assert [point["predicted_value"] for point in result["forecast_data"]] == [-10, -10]
    assert [point["month"] for point in result["forecast_data"]] == ["2024-07", "2024-08"]
    assert all(point["is_forecast"] for point in result["forecast_data"])
    assert all("confidence_lower" not in point for point in result["forecast_data"])


def test_missing_month_is_not_treated_as_zero_or_as_an_adjacent_month():
    series = monthly([0] * 9).drop(index=3)
    with pytest.raises(ValueError, match="six consecutive"):
        forecast_metric(series, "net_profit", 1)
