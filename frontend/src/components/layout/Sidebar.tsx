interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const groups = [
  { label: 'Performance', tabs: [['overview', 'Overview'], ['revenue', 'Revenue'], ['expenses', 'Expenses'], ['health', 'Financial health'], ['insights', 'Alerts & insights'], ['reports', 'Reports']] },
  { label: 'Records', tabs: [['transactions', 'Transactions'], ['import', 'Import data']] },
  { label: 'Planning', tabs: [['budgets', 'Budgets'], ['forecasting', 'Forecasts'], ['simulator', 'Scenarios']] },
];

export function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  return (
    <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center gap-3 px-4 py-3 lg:px-6 lg:py-5">
        <img src="/logo.png" alt="" className="h-8 w-8 object-contain" />
        <span className="text-sm font-semibold tracking-tight">PathFortune Finances</span>
      </div>
      <nav aria-label="Main navigation" className="px-4 pb-3">
        <label className="flex items-center gap-3 text-sm lg:hidden">
          <span>Page</span>
          <select aria-label="Page" className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white p-2" value={activeTab} onChange={event => setActiveTab(event.target.value)}>
            {groups.map(group => <optgroup key={group.label} label={group.label}>
              {group.tabs.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            </optgroup>)}
          </select>
        </label>
        <div className="hidden space-y-5 lg:block">
          {groups.map(group => <section key={group.label}>
            <h2 className="px-2 pb-2 text-xs font-semibold text-slate-500">{group.label}</h2>
            {group.tabs.map(([id, label]) => <button
              key={id}
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`block w-full rounded-md px-2 py-2 text-left text-sm ${activeTab === id ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700 hover:bg-slate-50'}`}
            >{label}</button>)}
          </section>)}
        </div>
      </nav>
    </aside>
  );
}
