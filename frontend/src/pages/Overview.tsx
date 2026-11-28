import { useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorState } from '../components/common/ErrorState';
import { fetchAnomalies, fetchDashboardSummary, fetchForecast } from '../services/api';
import type { Anomaly, DashboardSummary, ForecastResponse } from '../types';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const compactCurrency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact' });
const panel = 'min-w-0 rounded-xl border border-slate-200 bg-white p-5 sm:p-6';
const action = 'text-sm font-semibold text-brand-700 underline-offset-4 hover:underline';

export function Overview({ onNavigateTab }: { onNavigateTab: (tab: string) => void }) {
  const [data, setData] = useState<DashboardSummary>();
  const [state, setState] = useState<'loading' | 'empty' | 'error' | 'ready'>('loading');
  const [alerts, setAlerts] = useState<Anomaly[] | 'loading' | 'error'>('loading');
  const [forecast, setForecast] = useState<ForecastResponse | 'loading' | 'insufficient' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchDashboardSummary().then(summary => {
      if (!active) return;
      setData(summary);
      setState(summary.monthly_trend.length ? 'ready' : 'empty');
    }).catch(error => {
      if (active) setState(error instanceof AxiosError && error.response?.status === 404 ? 'empty' : 'error');
    });
    fetchAnomalies().then(result => {
      if (active) setAlerts(result);
    }).catch(() => { if (active) setAlerts('error'); });
    fetchForecast('revenue', 1).then(result => {
      if (active) setForecast(result);
    }).catch(error => {
      if (active) setForecast(error instanceof AxiosError && error.response?.status === 422 ? 'insufficient' : 'error');
    });
    return () => { active = false; };
  }, [attempt]);

  if (state === 'error') return <ErrorState title="Overview unavailable" message="The financial records couldn't be loaded." onRetry={() => {
    setState('loading');
    setAlerts('loading');
    setForecast('loading');
    setAttempt(value => value + 1);
  }} />;
  if (state === 'empty') return <section className={panel + ' m-6'}>
    <h2 className="text-lg font-semibold">No transactions yet</h2>
    <p className="my-3 text-sm text-slate-600">Import sample transactions to see monthly performance.</p>
    <button className={action} onClick={() => onNavigateTab('import')}>Go to import</button>
  </section>;
  if (state === 'loading' || !data) return <p className="p-6 text-sm text-slate-600" role="status">Loading financial overview…</p>;

  const metrics = [
    { label: 'Revenue', value: data.total_revenue, detail: 'Recorded income' },
    { label: 'Expenses', value: data.total_expenses, detail: 'Recorded spending' },
    { label: 'Net profit', value: data.net_profit, detail: 'Revenue less expenses' },
  ];
  const overruns = data.budget_vs_actual.filter(item => item.status === 'Over Budget');
  const flagged = Array.isArray(alerts) ? alerts.slice(0, 1) : [];
  const next = typeof forecast === 'object' ? forecast.forecast_data[0] : undefined;
  const latestMonth = data.monthly_trend.at(-1)?.month;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6 lg:p-8">
      <section aria-labelledby="snapshot">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="snapshot" className="text-lg font-semibold tracking-tight">{data.business_name}</h2>
          <p className="text-sm text-slate-600">Latest recorded month · {latestMonth}</p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-3">
          {metrics.map(({ label, value, detail }) => (
            <div key={label} className={panel}>
              <dt className="text-sm font-medium text-slate-600">{label}</dt>
              <dd className="my-2 text-2xl font-semibold tracking-tight tabular-nums xl:text-3xl">{value.formatted_value}</dd>
              <dd className="text-xs text-slate-600">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={panel} aria-labelledby="trend">
          <h2 id="trend" className="text-lg font-semibold tracking-tight">Monthly performance</h2>
          <p className="mt-1 text-sm text-slate-600">Last 12 months with recorded transactions · INR</p>
          <div className="mt-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthly_trend.slice(-12)} margin={{ right: 10 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} minTickGap={22} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => compactCurrency.format(v)} tickLine={false} />
                <Tooltip formatter={value => currency.format(Number(value))} />
                <Legend />
                <Line dataKey="revenue" name="Revenue" stroke="#245b55" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                <Line dataKey="expenses" name="Expenses" stroke="#9a5832" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                <Line dataKey="net_profit" name="Net profit" stroke="#495a79" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">The cash-flow figure elsewhere in the app uses this same income-minus-expenses calculation as a proxy for net cash movement.</p>
        </section>

        <div className="grid content-start gap-5 sm:grid-cols-2 xl:grid-cols-1">
          <section className={panel} aria-labelledby="review">
            <h2 id="review" className="text-lg font-semibold tracking-tight">Needs attention</h2>
            {alerts === 'loading' && <p role="status" className="mt-2 text-sm text-slate-600">Checking for unusual spending…</p>}
            {alerts === 'error' && <p className="mt-2 text-sm text-slate-600">Spending flags are temporarily unavailable.</p>}
            {Array.isArray(alerts) && !flagged.length && !overruns.length && <p className="mt-2 text-sm text-slate-600">No spending flags or budget overruns found in the available data.</p>}
            <ul className="divide-y divide-slate-100">
              {overruns.slice(0, 1).map(item => <li className="py-3 text-sm" key={item.category}>
                <p className="font-medium">{item.category} is over budget</p>
                <p className="text-slate-600">{item.formatted_spent} spent against {item.formatted_allocated} allocated.</p>
              </li>)}
              {flagged.map(item => <li className="py-3 text-sm" key={item.id}>
                <p className="font-medium">{item.anomaly_type}</p>
                <p className="text-slate-600">{item.explanation}</p>
              </li>)}
            </ul>
            <button className={action + ' mt-2'} onClick={() => onNavigateTab('insights')}>Open alerts</button>
          </section>

          <section className={panel} aria-labelledby="outlook">
            <h2 id="outlook" className="text-lg font-semibold tracking-tight">Revenue outlook</h2>
            {next && <div className="mt-3">
              <p className="text-xs font-medium text-slate-600">Projection · {next.month}</p>
              <p className="my-1 text-2xl font-semibold tabular-nums">{next.formatted_value}</p>
              <p className="text-sm text-slate-600">Estimated using {forecast && typeof forecast === 'object' ? forecast.selected_model.toLowerCase() : ''}.</p>
            </div>}
            {!next && <p role="status" className="mt-2 text-sm text-slate-600">{
              forecast === 'loading' ? 'Loading projection…' : forecast === 'insufficient'
                ? 'A projection needs six consecutive months with recorded transactions.' : 'A projection is temporarily unavailable.'
            }</p>}
            <button className={action + ' mt-3'} onClick={() => onNavigateTab('forecasting')}>Explore forecasts</button>
          </section>
        </div>
      </div>
    </div>
  );
}
