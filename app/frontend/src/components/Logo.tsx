export function Logo() {
  return (
    <div className="group flex items-center gap-3 select-none">
      <div className="relative h-9 w-9 rounded-lg bg-slate-900 border border-cyan-500/40 flex items-center justify-center transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(6,182,212,0.45)] group-hover:border-cyan-400">
        <svg
          width="24"
          height="24"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="text-cyan-400"
        >
          <path
            d="M14 2.5L24.5 8.5V19.5L14 25.5L3.5 19.5V8.5L14 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="rgba(6,182,212,0.12)"
          />
          <path
            d="M17.5 11.2C16.6 10.1 15.3 9.5 13.8 9.5C11.1 9.5 9 11.5 9 14C9 16.5 11.1 18.5 13.8 18.5C15.3 18.5 16.6 17.9 17.5 16.8"
            stroke="#22d3ee"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="19" cy="14" r="1.9" fill="#10b981" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="flex items-center gap-2">
          <span className="font-bold tracking-tight text-slate-100 text-[15px]">
            cloude<span className="text-cyan-400">-ops</span>
          </span>
          <span className="relative flex h-2 w-2" title="System healthy">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
        </div>
        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-medium">
          Multi-Cloud Command
        </div>
      </div>
    </div>
  );
}
