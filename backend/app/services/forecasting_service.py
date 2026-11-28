import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression, Ridge

from app.services.analytics_service import format_inr, get_monthly_aggregates

METRICS = ("revenue", "expenses", "net_profit", "cash_flow")
MIN_HISTORY = 6
MIN_BACKTESTS = 3


class InsufficientHistoryError(ValueError):
    pass


def last_value(history):
    return history[-1]


def moving_average(history):
    return float(np.mean(history[-3:]))


def features(history, index):
    return [*history[index - 3:index], index]


def fit_regression(history, model):
    indices = range(3, len(history))
    model.fit([features(history, index) for index in indices], history[3:])

    def predict(values):
        return float(model.predict([features(values, len(values))])[0])

    return predict


def predict_months(predict, history, horizon, metric):
    values = list(history)
    for _ in range(horizon):
        prediction = predict(values)
        values.append(max(0.0, prediction) if metric in ("revenue", "expenses") else prediction)
    return values[-horizon:]


def evaluate(df, metric, horizon):
    if df.empty:
        raise InsufficientHistoryError("Forecasts need at least six consecutive months with recorded transactions.")
    periods = pd.PeriodIndex(df["month"], freq="M")
    gaps = np.flatnonzero(np.diff(periods.asi8) != 1)
    if len(gaps):
        df = df.iloc[gaps[-1] + 1:]
    if len(df) < MIN_HISTORY:
        raise InsufficientHistoryError("Forecasts need at least six consecutive months with recorded transactions.")

    months = df["month"].tolist()
    history = df[metric].astype(float).tolist()
    factories = {
        "Last observed value": lambda _: last_value,
        "Three-month moving average": lambda _: moving_average,
        "Linear regression": lambda values: fit_regression(values, LinearRegression()),
        "Ridge regression": lambda values: fit_regression(values, Ridge(alpha=1.0)),
    }
    origins = range(MIN_HISTORY, len(history) - horizon + 1)
    if len(origins) < MIN_BACKTESTS:
        note = f"At least {MIN_HISTORY + horizon + MIN_BACKTESTS - 1} consecutive months are needed to compare models at this horizon. Using the last recorded value."
        return months, history, factories, [], "Last observed value", note

    models = []
    for name, fit in factories.items():
        predictions = []
        for origin in origins:
            training = history[:origin]
            predicted = predict_months(fit(training), training, horizon, metric)[-1]
            target = origin + horizon - 1
            predictions.append({"month": months[target], "actual": history[target], "predicted": predicted})
        errors = np.array([row["predicted"] - row["actual"] for row in predictions])
        models.append({
            "model_name": name,
            "metrics": {"MAE": float(np.mean(np.abs(errors))), "RMSE": float(np.sqrt(np.mean(errors ** 2)))},
            "backtest_predictions": predictions,
        })

    selected = min(models, key=lambda model: model["metrics"]["MAE"])["model_name"]
    for model in models:
        model["is_selected"] = model["model_name"] == selected
    note = (
        f"Compared {len(origins)} historical predictions at a {horizon}-month horizon. "
        "Each model used only data available before its prediction. These results were used for model selection."
    )
    return months, history, factories, models, selected, note


def forecast_metric(df, metric, horizon):
    months, values, factories, models, selected, note = evaluate(df, metric, horizon)
    predictions = predict_months(factories[selected](values), values, horizon, metric)
    latest = pd.Period(months[-1], freq="M")
    forecast_data = [
        {"month": str(latest + step), "predicted_value": round(value, 2),
         "formatted_value": format_inr(value), "is_forecast": True}
        for step, value in enumerate(predictions, 1)
    ]
    comparisons = {model["model_name"]: model["metrics"] for model in models}
    return {
        "horizon_months": horizon,
        "target_metric": metric,
        "selected_model": selected,
        "evaluation_metrics": comparisons.get(selected),
        "all_model_evaluations": comparisons,
        "evaluation_note": note,
        "historical_data": [
            {"month": month, "actual_value": round(value, 2),
             "formatted_value": format_inr(value), "is_forecast": False}
            for month, value in zip(months, values)
        ],
        "forecast_data": forecast_data,
        "insights": f"Projection for {forecast_data[0]['month']}: {forecast_data[0]['formatted_value']} using {selected}.",
    }


def generate_forecasts(db, business_id, horizon_months=3, target_metric="revenue"):
    metric = target_metric if target_metric in METRICS else "revenue"
    return forecast_metric(get_monthly_aggregates(db, business_id), metric, horizon_months)


def forecast_all_metrics(db, business_id, horizon_months=3):
    df = get_monthly_aggregates(db, business_id)
    metrics = []
    chart = {}
    for metric in METRICS:
        result = forecast_metric(df, metric, horizon_months)
        latest = result["historical_data"][-1]
        future = result["forecast_data"][0]
        current = latest["actual_value"]
        prediction = future["predicted_value"]
        metrics.append({
            "metric": metric,
            "current_value": current,
            "formatted_current": latest["formatted_value"],
            "next_month_prediction": prediction,
            "formatted_prediction": future["formatted_value"],
            "forecast_month": future["month"],
            "change_pct": round((prediction - current) / abs(current) * 100, 2) if current else None,
            "trend_direction": "rising" if prediction > current else "falling" if prediction < current else "flat",
            "selected_model": result["selected_model"],
        })
        for point in result["historical_data"]:
            month = point["month"]
            chart.setdefault(month, {"month": month})[metric] = point["actual_value"]
        for point in result["forecast_data"]:
            month = point["month"]
            chart.setdefault(month, {"month": month})[f"{metric}_forecast"] = point["predicted_value"]
    return {
        "horizon_months": horizon_months, "metrics": metrics,
        "combined_chart_data": [chart[month] for month in sorted(chart)],
    }


def get_model_comparison_detail(db, business_id, horizon_months=3, target_metric="revenue"):
    metric = target_metric if target_metric in METRICS else "revenue"
    _, _, _, models, selected, note = evaluate(get_monthly_aggregates(db, business_id), metric, horizon_months)
    return {
        "target_metric": metric, "horizon_months": horizon_months,
        "selected_model": selected, "models": models, "evaluation_note": note,
    }
