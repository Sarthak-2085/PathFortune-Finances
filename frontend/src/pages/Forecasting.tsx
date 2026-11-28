import { useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorState } from '../components/common/ErrorState';
import { fetchForecast, fetchForecastCompare, fetchForecastModels } from '../services/api';
import type { ForecastCompareResponse, ForecastModelsResponse, ForecastResponse } from '../types';

const labels = { revenue: 'Revenue', expenses: 'Expenses', net_profit: 'Net profit', cash_flow: 'Cash-flow proxy' };
const colors = { revenue: '#245b55', expenses: '#9a5832', net_profit: '#495a79', cash_flow: '#6b5280' };
const panel = 'min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact' });
type Metric = keyof typeof labels;
type Result =
  | { kind: 'single'; forecast: ForecastResponse; comparison: ForecastModelsResponse }
  | { kind: 'all'; comparison: ForecastCompareResponse }
  | { kind: 'loading' }
  | { kind: 'error' | 'unavailable'; message: string };

export function Forecasting() {
  const [metric, setMetric] = useState<Metric | 'all'>('revenue');
  const [horizon, setHorizon] = useState(3);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    setResult({ kind: 'loading' });
    const request: Promise<Result> = metric === 'all'
      ? fetchForecastCompare(horizon).then(comparison => ({ kind: 'all', comparison }))
      : Promise.all([fetchForecast(metric, horizon), fetchForecastModels(metric, horizon)])
          .then(([forecast, comparison]) => ({ kind: 'single', forecast, comparison }));
    request.then(data => {
      if (active) setResult(data);
    }).catch(error => {
      if (!active) return;
      if (error instanceof AxiosError && error.response?.status === 422) {
        setResult({ kind: 'unavailable', message: 'A forecast needs at least six consecutive months with recorded transactions.' });
      } else {
        setResult({ kind: 'error', message: 'The forecast could not be loaded.' });
      }
    });
    return () => { active = false; };
  }, [metric, horizon, attempt]);

  const singleSeries = result.kind === 'single' ? [
    ...result.forecast.historical_data.map(point => ({ month: point.month, actual: point.actual_value })),
    ...result.forecast.forecast_data.map(point => ({ month: point.month, forecast: point.predicted_value })),
  ] : [];
  const selected = result.kind === 'single' ? result.comparison.models.find(model => model.is_selected) : undefined;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6 lg:p-8">
      <div className={panel + ' flex flex-wrap gap-4'}>
        <label className="flex items-center gap-2 text-sm">Metric
          <select className="rounded-md border border-slate-200 bg-white p-2" value={metric} onChange={event => setMetric(event.target.value as Metric | 'all')}>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            <option value="all">All metrics</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">Horizon
          <select className="rounded-md border border-slate-200 bg-white p-2" value={horizon} onChange={event => setHorizon(Number(event.target.value))}>
            {[1, 3, 6].map(months => <option key={months} value={months}>{months} {months === 1 ? 'month' : 'months'}</option>)}
          </select>
        </label>
      </div>
      {(metric === 'cash_flow' || metric === 'all') && <p className="text-sm text-slate-600">The cash-flow proxy uses the same recorded income-minus-expenses calculation as net profit.</p>}
      {result.kind === 'loading' && <p role="status" className="text-sm text-slate-600">Loading forecasts…</p>}
      {result.kind === 'unavailable' && <p role="status" className={panel}>{result.message}</p>}
      {result.kind === 'error' && <ErrorState title="Forecast unavailable" message={result.message} onRetry={() => setAttempt(value => value + 1)} />}
      {(result.kind === 'all' || result.kind === 'single') && <section className={panel}>
        <h2 className="text-lg font-semibold">Recorded history and projections</h2>
        {result.kind === 'single' && <p className="mt-1 text-sm text-slate-600">{result.forecast.insights}</p>}
        <div className="mt-5 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={result.kind === 'all' ? result.comparison.combined_chart_data : singleSeries}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="month" minTickGap={24} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={value => compact.format(value)} />
              <Tooltip formatter={value => currency.format(Number(value))} />
              <Legend />
              {result.kind === 'single' ? [
                <Line key="actual" dataKey="actual" name="Recorded" stroke="#475569" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />,
                <Line key="forecast" dataKey="forecast" name="Projection" stroke="#245b55" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} isAnimationActive={false} />,
              ] : (Object.keys(labels) as Metric[]).filter(key => key !== 'cash_flow').flatMap(key => [
                <Line key={key} dataKey={key} name={labels[key]} stroke={colors[key]} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />,
                <Line key={key + '_forecast'} dataKey={key + '_forecast'} name={labels[key] + ' projection'} stroke={colors[key]} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} isAnimationActive={false} />,
              ])}
            </LineChart>
          </ResponsiveContainer>
        </div>
        {result.kind === 'all' && <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {result.comparison.metrics.map(item => <div key={item.metric} className="rounded-md bg-slate-50 p-3 text-sm">
            <dt className="font-medium">{labels[item.metric as Metric]}</dt>
            <dd className="mt-1">{item.formatted_current} recorded</dd>
            <dd className="mt-1 text-brand-800">{item.formatted_prediction} projected · {item.forecast_month}</dd>
          </div>)}
        </dl>}
      </section>}
      {result.kind === 'single' && <section className={panel}>
        <h2 className="text-lg font-semibold">Historical model comparison</h2>
        <p className="mt-1 text-sm text-slate-600">{result.comparison.evaluation_note}</p>
        {selected && <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50"><tr><th className="p-2">Model</th><th className="p-2">Mean absolute error</th><th className="p-2">Root mean squared error</th></tr></thead>
              <tbody>{result.comparison.models.map(model => <tr className="border-b border-slate-100" key={model.model_name}>
                <th scope="row" className="p-2 font-medium">{model.model_name}{model.is_selected && ' · Selected'}</th>
                <td className="p-2 tabular-nums">{currency.format(model.metrics.MAE)}</td>
                <td className="p-2 tabular-nums">{currency.format(model.metrics.RMSE)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium">See recorded and predicted values for {selected.model_name}</summary>
            <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
              <thead className="bg-slate-50"><tr><th className="p-2">Month</th><th className="p-2">Recorded</th><th className="p-2">Predicted at this horizon</th></tr></thead>
              <tbody>{selected.backtest_predictions.map(point => <tr className="border-b border-slate-100" key={point.month}>
                <th scope="row" className="p-2 font-medium">{point.month}</th>
                <td className="p-2 tabular-nums">{currency.format(point.actual)}</td>
                <td className="p-2 tabular-nums">{currency.format(point.predicted)}</td>
              </tr>)}</tbody>
            </table></div>
          </details>
        </>}
      </section>}
    </div>
  );
}
