import { Outlet } from "react-router-dom";
import { Flame } from "lucide-react";
import { Brand } from "./AppLayout";

const SAMPLE = [0, 1, 3, 2, 4, 0, 2, 3, 4, 4, 1, 0, 2, 3, 1, 4, 3, 2, 0, 1, 2, 4, 4, 3, 2, 1, 3, 4];

export default function AuthLayout() {
  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-lavender p-12 lg:flex">
        <Brand />
        <div>
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Small days, added up, become a streak.</h2>
          <p className="mt-4 max-w-md text-muted-strong">Track the habits that matter, protect your streak with planned rest days, and watch consistency build square by square.</p>
          <div className="mt-8 inline-block rounded-2xl border border-line bg-card p-4 shadow-card" aria-hidden>
            <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "repeat(4, 14px)", gridAutoColumns: "14px" }}>
              {SAMPLE.map((level, i) => (<span key={i} className={`heat-${level} rounded-[3px]`} />))}
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-deep"><Flame size={16} /> Your year, at a glance</p>
          </div>
        </div>
        <p className="text-sm text-muted-strong">Free, private, and built to stay lightweight.</p>
      </div>
      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
