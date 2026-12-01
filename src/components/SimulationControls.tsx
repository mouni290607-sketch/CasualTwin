import { Pause, Play, RotateCcw } from 'lucide-react';

interface SimulationControlsProps {
  isRunning: boolean;
  tick: number;
  timeLabel: string;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
}

export function SimulationControls({
  isRunning,
  tick,
  timeLabel,
  onStart,
  onPause,
  onReset,
}: SimulationControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 px-4 py-3">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isRunning ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]' : 'bg-slate-500'
            }`}
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
            {isRunning ? 'Simulation Running' : 'Simulation Paused'}
          </span>
        </div>

        <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
          ·
        </span>

        <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
          <span>
            Cycle <strong className="text-slate-200 font-medium">#{tick}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Sim Clock <strong className="text-cyan-300 font-medium">{timeLabel}</strong>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={onStart}
          disabled={isRunning}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            isRunning
              ? 'bg-cyan-500/15 text-cyan-300/60 border border-cyan-500/20 cursor-not-allowed'
              : 'bg-cyan-500 text-[#060B18] hover:bg-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)]'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Start Simulation</span>
        </button>

        <button
          type="button"
          onClick={onPause}
          disabled={!isRunning}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            !isRunning
              ? 'bg-slate-900/40 text-slate-500 border-slate-800/80 cursor-not-allowed'
              : 'bg-slate-800/80 text-slate-100 border-slate-700 hover:bg-slate-700/80 hover:border-slate-600'
          }`}
        >
          <Pause className="w-3.5 h-3.5" />
          <span>Pause Simulation</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900/80 text-slate-200 border border-slate-700/90 hover:bg-slate-800 hover:border-cyan-500/40 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Simulation</span>
        </button>
      </div>
    </div>
  );
}
