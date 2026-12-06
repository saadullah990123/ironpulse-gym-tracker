import React from 'react';

interface MonthlyPoint {
  month: string;
  total_revenue: number;
  verified_revenue: number;
}

export function MonthlyRevenueChart({ data, currency }: { data: MonthlyPoint[]; currency: string }) {
  const maxVal = Math.max(...data.map((d) => d.total_revenue), 1000);
  const chartHeight = 200;

  return (
    <div className="w-full overflow-x-auto">
      <div className="revenue-chart-inner">
        <div className="flex items-end justify-between gap-2 h-[220px] pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
          {data.map((item) => {
            const totalPct = Math.round((item.total_revenue / maxVal) * chartHeight);
            const verifiedPct = Math.round((item.verified_revenue / maxVal) * chartHeight);
            return (
              <div key={item.month} className="flex-1 flex flex-col items-center gap-1 group">
                <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  {item.total_revenue > 0 ? `${currency} ${item.total_revenue.toLocaleString()}` : ''}
                </div>
                <div className="w-full max-w-[30px] flex items-end justify-center gap-0.5 h-[190px]">
                  <div
                    className="w-3.5 rounded-t bg-blue-600 dark:bg-blue-500 transition-all"
                    style={{ height: `${Math.max(totalPct, item.total_revenue > 0 ? 6 : 2)}px` }}
                    title={`${item.month} Total: ${currency} ${item.total_revenue.toLocaleString()}`}
                  />
                  <div
                    className="w-3.5 rounded-t bg-emerald-600 dark:bg-emerald-500 transition-all"
                    style={{ height: `${Math.max(verifiedPct, item.verified_revenue > 0 ? 6 : 2)}px` }}
                    title={`${item.month} Verified: ${currency} ${item.verified_revenue.toLocaleString()}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between gap-2 pt-2">
          {data.map((item) => (
            <div key={item.month} className="flex-1 text-center text-xs text-slate-500 dark:text-slate-400">
              {item.month}
            </div>
          ))}
        </div>
        <div className="revenue-chart-legend flex items-center gap-5 mt-3 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-blue-600 dark:bg-blue-500 inline-block" /> Total Collected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-600 dark:bg-emerald-500 inline-block" /> Admin Verified
          </span>
        </div>
      </div>
    </div>
  );
}

interface WeightPoint {
  logged_date: string;
  weight_kg: number;
}

export function WeightProgressChart({ logs }: { logs: WeightPoint[] }) {
  if (!logs.length) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No weight logs recorded yet.</p>;
  }

  const width = 520;
  const height = 210;
  const padX = 38;
  const padY = 24;

  const weights = logs.map((l) => l.weight_kg);
  const minW = Math.floor(Math.min(...weights) - 2);
  const maxW = Math.ceil(Math.max(...weights) + 2);
  const spanW = Math.max(maxW - minW, 1);

  const coords = logs.map((l, idx) => {
    const x = logs.length === 1 ? width / 2 : padX + (idx / (logs.length - 1)) * (width - padX * 2);
    const y = height - padY - ((l.weight_kg - minW) / spanW) * (height - padY * 2);
    return { x, y, ...l };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x},${height - padY} L ${coords.map((c) => `${c.x},${c.y}`).join(' L ')} L ${coords[coords.length - 1].x},${height - padY} Z`
      : '';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full min-w-[360px] h-auto">
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
        <line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />

        <text x={4} y={padY + 4} className="fill-slate-400 text-[10px] tabular-nums">{maxW}kg</text>
        <text x={4} y={height - padY + 4} className="fill-slate-400 text-[10px] tabular-nums">{minW}kg</text>

        {areaPath && <path d={areaPath} fill="rgba(37, 99, 235, 0.12)" />}
        {coords.length > 1 && (
          <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={polyline} />
        )}

        {coords.map((c, idx) => (
          <g key={`${c.logged_date}-${idx}`}>
            <circle cx={c.x} cy={c.y} r="4.5" className="fill-blue-600 stroke-white dark:stroke-slate-900" strokeWidth="2" />
            <text x={c.x} y={c.y - 9} textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[10px] font-semibold tabular-nums">
              {c.weight_kg}
            </text>
            <text x={c.x} y={height + 12} textAnchor="middle" className="fill-slate-400 text-[9.5px] tabular-nums">
              {c.logged_date.slice(5)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
