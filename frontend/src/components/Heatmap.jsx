import { useEffect, useMemo, useRef, useState } from "react";
import { formatDate, plural, toISO } from "../utils/format";

const CELL = 13;
const GAP = 3;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function describe(cell, habitMode) {
  const date = formatDate(cell.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  if (cell.skipped) return `${date}: planned rest day`;
  if (cell.future) return `${date}: upcoming`;
  if (habitMode) return `${date}: ${cell.count ? "completed" : "not completed"}`;
  if (!cell.count) return `${date}: no habits completed`;
  return `${date}: ${plural(cell.count, "habit")} completed`;
}

/** GitHub/LeetCode-style yearly grid: one square per day, weeks as columns (Monday first). */
export default function Heatmap({ year, days, today, habitMode = false }) {
  const [tip, setTip] = useState(null);
  const scroller = useRef(null);

  const { weeks, monthLabels } = useMemo(() => {
    const byDate = new Map(days.map((d) => [d.date, d]));
    const cursor = new Date(year, 0, 1);
    const cells = Array((cursor.getDay() + 6) % 7).fill(null); // pad so Jan 1 lands on its weekday row
    while (cursor.getFullYear() === year) {
      const iso = toISO(cursor);
      const entry = byDate.get(iso);
      cells.push({ date: iso, count: entry?.count ?? 0, level: entry?.level ?? 0, skipped: Boolean(entry?.skipped), future: iso > today });
      cursor.setDate(cursor.getDate() + 1);
    }
    const columns = [];
    for (let i = 0; i < cells.length; i += 7) columns.push(cells.slice(i, i + 7));
    const labels = columns.map((col, i) => {
      const first = col.find((c) => c && c.date.endsWith("-01")); // a column holding the 1st starts a month label
      return first ? { index: i, text: MONTHS[Number(first.date.slice(5, 7)) - 1] } : null;
    });
    return { weeks: columns, monthLabels: labels };
  }, [days, year, today]);

  useEffect(() => {
    // Open on the most recent weeks for the current year.
    if (scroller.current && String(today).startsWith(String(year))) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [year, today, weeks]);

  const show = (cell, el) => {
    const rect = el.getBoundingClientRect();
    setTip({ text: describe(cell, habitMode), x: rect.left + rect.width / 2, y: rect.top });
  };

  return (
    <div>
      <div ref={scroller} className="overflow-x-auto pb-2" onScroll={() => setTip(null)}>
        <div style={{ width: weeks.length * (CELL + GAP) + 30 }} className="pl-[30px]">
          <div className="relative mb-1 h-4 text-xs text-muted-strong" aria-hidden>
            {monthLabels.map((m) => m && (
              <span key={m.index} className="absolute" style={{ left: m.index * (CELL + GAP) }}>
                {m.text}
              </span>
            ))}
          </div>
          <div className="relative">
            <div className="absolute -left-[30px] top-0 grid text-[11px] leading-none text-muted-strong" style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP }} aria-hidden>
              {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => (
                <span key={i} className="flex items-center">{d}</span>
              ))}
            </div>
            <div role="img" aria-label={`Activity calendar for ${year}`} className="grid grid-flow-col" style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, gridAutoColumns: `${CELL}px`, gap: GAP }}>
              {weeks.flat().map((cell, i) =>
                cell ? (
                  <div
                    key={cell.date}
                    title={describe(cell, habitMode)}
                    onMouseEnter={(e) => show(cell, e.currentTarget)}
                    onMouseLeave={() => setTip(null)}
                    onClick={(e) => show(cell, e.currentTarget)}
                    className={`rounded-[3px] ${cell.skipped ? "heat-skip" : `heat-${cell.level}`} ${cell.future && !cell.skipped ? "opacity-40" : ""} ${cell.date === today ? "ring-2 ring-primary ring-offset-1 ring-offset-card" : ""}`}
                  />
                ) : (
                  <div key={`pad-${i}`} />
                ),
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-xs text-muted-strong">
        <span className="flex items-center gap-1.5">
          <span className="heat-skip h-3 w-3 rounded-[3px]" /> Rest day
        </span>
        <span className="flex items-center gap-1.5">
          Less
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className={`heat-${l} h-3 w-3 rounded-[3px]`} />
          ))}
          More
        </span>
      </div>

      {tip && (
        <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-page shadow-pop" style={{ left: tip.x, top: tip.y - 8 }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
