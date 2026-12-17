import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CheckCheck, Percent, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardTitle, PageHeader, StatCard } from "../components/Card";
import CategoryBadge from "../components/CategoryBadge";
import { EmptyState, ErrorState, PageLoader, Spinner } from "../components/Feedback";
import Heatmap from "../components/Heatmap";
import ProgressBar from "../components/ProgressBar";
import { useAsync } from "../hooks/useAsync";
import { useThemeColors } from "../hooks/useThemeColors";
import { statsApi } from "../services/endpoints";
import { categoryMeta, formatDate } from "../utils/format";

const RANGES = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]];

function ChartFrame({ label, children, height = "h-60" }) {
  return <div className={height} role="img" aria-label={label}><ResponsiveContainer>{children}</ResponsiveContainer></div>;
}

function ConsistencyList({ items, empty }) {
  if (!items.length) return <p className="text-sm text-muted-strong">{empty}</p>;
  return (
    <ul className="space-y-3">
      {items.map((h) => (
        <li key={h.id}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2"><CategoryBadge category={h.category} iconOnly /><span className="truncate font-semibold">{h.name}</span></span>
            <span className="shrink-0 tabular-nums text-muted-strong">{h.completed}/{h.scheduled} · <span className="font-semibold text-ink">{h.percent}%</span></span>
          </div>
          <ProgressBar value={h.percent} label={`${h.name} consistency`} />
        </li>
      ))}
    </ul>
  );
}

export default function Analytics() {
  const [range, setRange] = useState(30);
  const { data, loading, error, reload } = useAsync(() => statsApi.analytics(range), [range]);
  const year = useAsync(() => statsApi.calendar());
  const c = useThemeColors();

  if (loading && !data) return <PageLoader label="Crunching your numbers…" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  const axis = { tick: { fill: c.muted, fontSize: 12 }, axisLine: false, tickLine: false };
  const tooltip = { contentStyle: { background: c.card, border: `1px solid ${c.line}`, borderRadius: 12, color: c.ink }, cursor: { fill: c.soft } };
  const pct = (v) => [`${v}%`, "Completion"];
  const empty = data.overall.scheduled === 0;
  const best = data.most_consistent[0];

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Calculated from your real check-ins. Skipped days are left out." actions={
        <div className="flex rounded-xl border border-line bg-card p-1" role="group" aria-label="Time range">
          {RANGES.map(([value, label]) => (
            <button key={value} aria-pressed={range === value} onClick={() => setRange(value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${range === value ? "bg-btn text-white" : "text-muted-strong hover:bg-lavender"}`}>{label}</button>
          ))}
        </div>
      } />

      {empty ? (
        <EmptyState icon={BarChart3} title="Nothing to analyse yet">Create a habit and check it off for a few days. Your charts will appear here.</EmptyState>
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard icon={Percent} label="Overall completion" value={`${data.overall.percent ?? 0}%`} sub={`last ${data.range} days`} />
            <StatCard icon={CheckCheck} label="Check-ins" value={data.overall.completed} sub={`of ${data.overall.scheduled} scheduled`} />
            <StatCard icon={TrendingUp} label="Most consistent" value={best ? `${best.percent}%` : "–"} sub={best?.name} />
          </div>

          <Card>
            <CardTitle hint={`Share of scheduled habits completed each day (last ${Math.min(range, 90)} days)`}>Daily completion</CardTitle>
            <ChartFrame label="Daily completion chart">
              <AreaChart data={data.daily.map((d) => ({ name: formatDate(d.date, { month: "short", day: "numeric" }), percent: d.percent, scheduled: d.scheduled }))}>
                <defs><linearGradient id="fillDaily" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c.primary} stopOpacity={0.3} /><stop offset="100%" stopColor={c.primary} stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke={c.line} />
                <XAxis dataKey="name" {...axis} minTickGap={28} />
                <YAxis domain={[0, 100]} unit="%" width={42} {...axis} />
                <Tooltip {...tooltip} formatter={pct} />
                <Area type="monotone" dataKey="percent" stroke={c.primary} strokeWidth={2.5} fill="url(#fillDaily)" connectNulls />
              </AreaChart>
            </ChartFrame>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardTitle hint="Last 12 weeks">Weekly completion</CardTitle>
              <ChartFrame label="Weekly completion chart" height="h-56">
                <BarChart data={data.weekly.map((w) => ({ name: formatDate(w.week_start, { month: "short", day: "numeric" }), percent: w.percent ?? 0 }))}>
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="name" {...axis} minTickGap={20} />
                  <YAxis domain={[0, 100]} unit="%" width={42} {...axis} />
                  <Tooltip {...tooltip} formatter={pct} />
                  <Bar dataKey="percent" fill={c.primary} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ChartFrame>
            </Card>
            <Card>
              <CardTitle hint="Last 6 months">Monthly performance</CardTitle>
              <ChartFrame label="Monthly performance chart" height="h-56">
                <BarChart data={data.monthly.map((m) => ({ name: formatDate(`${m.month}-01`, { month: "short" }), percent: m.percent ?? 0 }))}>
                  <CartesianGrid vertical={false} stroke={c.line} />
                  <XAxis dataKey="name" {...axis} />
                  <YAxis domain={[0, 100]} unit="%" width={42} {...axis} />
                  <Tooltip {...tooltip} formatter={pct} />
                  <Bar dataKey="percent" fill={c.deep} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ChartFrame>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardTitle hint="Completion rate by category">Category performance</CardTitle>
              <ChartFrame label="Category performance chart" height={`h-[${Math.max(data.categories.length, 2) * 52}px]`}>
                <BarChart layout="vertical" data={data.categories.map((x) => ({ name: categoryMeta(x.category).label, percent: x.percent ?? 0 }))} margin={{ left: 8 }}>
                  <CartesianGrid horizontal={false} stroke={c.line} />
                  <XAxis type="number" domain={[0, 100]} unit="%" {...axis} />
                  <YAxis type="category" dataKey="name" width={70} {...axis} />
                  <Tooltip {...tooltip} formatter={pct} />
                  <Bar dataKey="percent" fill={c.primary} radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ChartFrame>
            </Card>
            <Card>
              <CardTitle hint={`Every habit, last ${data.range} days`}>Habit consistency</CardTitle>
              <ConsistencyList items={data.habits} empty="No scheduled habits in this period." />
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardTitle action={<TrendingUp className="text-success" size={20} aria-hidden />}>Most consistent</CardTitle>
              <ConsistencyList items={data.most_consistent} empty="Not enough data yet." />
            </Card>
            <Card>
              <CardTitle action={<TrendingDown className="text-warn" size={20} aria-hidden />} hint="Where a little attention would help most">Needs attention</CardTitle>
              <ConsistencyList items={data.least_consistent} empty="Add a second habit to compare consistency." />
            </Card>
          </div>
        </div>
      )}

      <Card className="mt-5">
        <CardTitle hint={year.data ? `${year.data.year} · all habits` : undefined}>Activity heatmap</CardTitle>
        {year.data ? <Heatmap year={year.data.year} days={year.data.days} today={year.data.today} /> : year.error ? <p className="text-sm text-danger">{year.error}</p> : <Spinner />}
      </Card>
    </div>
  );
}
