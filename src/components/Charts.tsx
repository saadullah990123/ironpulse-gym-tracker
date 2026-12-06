import React, { memo, useMemo, useState } from 'react';

interface MonthlyPoint {
  month: string;
  total_revenue: number;
  verified_revenue: number;
}

export const MonthlyRevenueChart = memo(function MonthlyRevenueChart({
  data,
  currency,
}: {
  data: MonthlyPoint[];
  currency: string;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const maxVal = useMemo(() => Math.max(...data.map((d) => d.total_revenue), 1000), [data]);
  const chartHeight = 200;
  const chartPoints = useMemo(
    () =>
      data.map((item) => ({
        item,
        totalHeight: Math.round((item.total_revenue / maxVal) * chartHeight),
        verifiedHeight: Math.round((item.verified_revenue / maxVal) * chartHeight),
      })),
    [data, maxVal]
  );
  const hoveredPoint = hoveredIndex === null ? undefined : chartPoints[hoveredIndex];
  const tooltipPosition = hoveredIndex === null ? 0 : ((hoveredIndex + 0.5) / data.length) * 100;

  return (
    <div className="w-full overflow-x-auto">
      <div className="revenue-chart-inner">
        <div
          className="relative"
          onPointerLeave={() => setHoveredIndex(null)}
        >
          <div className="flex items-end justify-between gap-2 h-[220px] pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
            {chartPoints.map(({ item, totalHeight, verifiedHeight }, index) => {
              const totalValue = item.total_revenue.toLocaleString();
              const verifiedValue = item.verified_revenue.toLocaleString();
              return (
                <div
                  key={item.month}
                  role="img"
                  tabIndex={0}
                  aria-label={`${item.month}. Total collected: ${currency} ${totalValue}. Admin verified: ${currency} ${verifiedValue}.`}
                  className="flex-1 flex items-end justify-center cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                  onPointerEnter={() => setHoveredIndex(index)}
                  onFocus={() => setHoveredIndex(index)}
                  onBlur={() => setHoveredIndex(null)}
                >
                  <div className="w-full max-w-[30px] flex items-end justify-center gap-0.5 h-[190px]">
                    <div
                      className="chart-bar-enter w-3.5 rounded-t bg-blue-600 dark:bg-blue-500 transition-[height] duration-500 ease-out motion-reduce:transition-none"
                      style={{ height: `${Math.max(totalHeight, item.total_revenue > 0 ? 6 : 2)}px` }}
                    />
                    <div
                      className="chart-bar-enter w-3.5 rounded-t bg-emerald-600 dark:bg-emerald-500 transition-[height] duration-500 ease-out motion-reduce:transition-none"
                      style={{ height: `${Math.max(verifiedHeight, item.verified_revenue > 0 ? 6 : 2)}px` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {hoveredPoint && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-10 min-w-48 -translate-x-1/2 rounded-lg border border-slate-700 bg-[#1f242b] px-3 py-2 text-xs text-white shadow-xl transition-[left] duration-150 ease-out"
              style={{
                left: `clamp(120px, ${tooltipPosition}%, calc(100% - 120px))`,
                top: `${Math.max(8, 212 - Math.max(hoveredPoint.totalHeight, hoveredPoint.verifiedHeight) - 60)}px`,
              }}
            >
              <div className="mb-1 font-semibold">{hoveredPoint.item.month}</div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-blue-500" />
                  Total Collected
                </span>
                <span className="tabular-nums">{currency} {hoveredPoint.item.total_revenue.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                  Admin Verified
                </span>
                <span className="tabular-nums">{currency} {hoveredPoint.item.verified_revenue.toLocaleString()}</span>
              </div>
            </div>
          )}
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
});

interface WeightPoint {
  logged_date: string;
  weight_kg: number;
}

export const WeightProgressChart = memo(function WeightProgressChart({ logs }: { logs: WeightPoint[] }) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const width = 520;
  const height = 210;
  const padX = 38;
  const padY = 24;
  const chartHeight = height + 24;
  const chart = useMemo(() => {
    if (!logs.length) {
      return {
        minW: 0,
        maxW: 0,
        coords: [] as Array<WeightPoint & { x: number; y: number }>,
        polyline: '',
        areaPath: '',
        lineLength: 0,
      };
    }

    const weights = logs.map((log) => log.weight_kg);
    const minW = Math.floor(Math.min(...weights) - 2);
    const maxW = Math.ceil(Math.max(...weights) + 2);
    const spanW = Math.max(maxW - minW, 1);
    const coords = logs.map((log, idx) => {
      const x = logs.length === 1 ? width / 2 : padX + (idx / (logs.length - 1)) * (width - padX * 2);
      const y = height - padY - ((log.weight_kg - minW) / spanW) * (height - padY * 2);
      return { x, y, ...log };
    });
    const polyline = coords.map((point) => `${point.x},${point.y}`).join(' ');
    const lineLength = coords.slice(1).reduce((length, point, index) => {
      const previous = coords[index];
      return length + Math.hypot(point.x - previous.x, point.y - previous.y);
    }, 0);
    const areaPath =
      coords.length > 1
        ? `M ${coords[0].x},${height - padY} L ${coords.map((point) => `${point.x},${point.y}`).join(' L ')} L ${coords[coords.length - 1].x},${height - padY} Z`
        : '';

    return { minW, maxW, coords, polyline, areaPath, lineLength };
  }, [logs]);
  const hoveredPoint = hoveredIndex === null ? undefined : chart.coords[hoveredIndex];
  const tooltipPosition = hoveredPoint ? (hoveredPoint.x / width) * 100 : 0;
  const tooltipBelowPoint = hoveredPoint ? hoveredPoint.y < 86 : false;

  if (!logs.length) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No weight logs recorded yet.</p>;
  }

  return (
    <div className="w-full overflow-x-auto">
      <div className="relative min-w-[360px]">
        <svg
          viewBox={`0 0 ${width} ${chartHeight}`}
          className="block w-full min-w-[360px] h-auto"
          onPointerLeave={() => setHoveredIndex(null)}
        >
          <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
          <line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
          <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />

          <text x={4} y={padY + 4} className="fill-slate-400 text-[10px] tabular-nums">{chart.maxW}kg</text>
          <text x={4} y={height - padY + 4} className="fill-slate-400 text-[10px] tabular-nums">{chart.minW}kg</text>

          {chart.areaPath && <path d={chart.areaPath} fill="rgba(37, 99, 235, 0.12)" />}
          {chart.coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={chart.polyline}
              strokeDasharray={chart.lineLength}
              strokeDashoffset={chart.lineLength}
              className="chart-line-draw"
            />
          )}

          {chart.coords.map((point, index) => (
            <g key={`${point.logged_date}-${index}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r="12"
                fill="transparent"
                className="cursor-pointer"
                tabIndex={0}
                role="img"
                aria-label={`${point.logged_date}: ${point.weight_kg} kg`}
                onPointerEnter={() => setHoveredIndex(index)}
                onFocus={() => setHoveredIndex(index)}
                onBlur={() => setHoveredIndex(null)}
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={hoveredIndex === index ? 6 : 4.5}
                className="fill-blue-600 stroke-white dark:stroke-slate-900 transition-[r] duration-150"
                strokeWidth="2"
                pointerEvents="none"
              />
              <text x={point.x} y={height + 12} textAnchor="middle" className="fill-slate-400 text-[9.5px] tabular-nums">
                {point.logged_date.slice(5)}
              </text>
            </g>
          ))}
        </svg>
        {hoveredPoint && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 w-max max-w-[190px] rounded-lg border border-slate-700 bg-[#1f242b] px-3 py-2 text-xs text-white shadow-xl transition-[left,top] duration-150 ease-out"
            style={{
              left: `clamp(104px, ${tooltipPosition}%, calc(100% - 104px))`,
              top: `${(hoveredPoint.y / chartHeight) * 100}%`,
              transform: `translate(-50%, ${tooltipBelowPoint ? '8px' : 'calc(-100% - 8px)'})`,
            }}
          >
            <div className="mb-0.5 font-semibold">{hoveredPoint.logged_date}</div>
            <div className="tabular-nums">{hoveredPoint.weight_kg} kg</div>
          </div>
        )}
      </div>
    </div>
  );
});
