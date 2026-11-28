const titles: Record<string, string> = {
  overview: 'Financial overview',
  transactions: 'Transactions',
  revenue: 'Revenue',
  expenses: 'Expenses',
  budgets: 'Budgets',
  forecasting: 'Forecasts',
  health: 'Experimental financial health score',
  insights: 'Alerts & insights',
  simulator: 'Scenario simulator',
  reports: 'Reports',
  import: 'Import data',
};

interface HeaderProps {
  activeTab: string;
  onOpenAIChat: () => void;
  onRefresh: () => void;
}

export function Header({ activeTab, onOpenAIChat, onRefresh }: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1376px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">{titles[activeTab]}</h1>
          <div className="flex gap-2">
            <button onClick={onRefresh} className="rounded-md border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">Refresh</button>
            <button onClick={onOpenAIChat} className="rounded-md bg-brand-800 px-3 py-2 text-sm font-medium text-white hover:bg-brand-900">Ask assistant</button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600">Demo workspace · Seeded figures are synthetic. Use sample data only. Anyone with API access can change records.</p>
      </div>
    </header>
  );
}
