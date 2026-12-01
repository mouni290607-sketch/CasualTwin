import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { SensorStatus, SeverityLevel } from '../types/telemetry';

interface SensorStatusTagProps {
  status: SensorStatus;
}

export function SensorStatusIndicator({ status }: SensorStatusTagProps) {
  if (status === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap shrink-0">
        <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }

  if (status === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        <span>Warning</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
      <span>Nominal</span>
    </span>
  );
}

interface SeverityTagProps {
  severity: SeverityLevel;
}

export function SeverityIndicator({ severity }: SeverityTagProps) {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-500/12 border border-rose-500/30 text-xs font-medium text-rose-300 whitespace-nowrap shrink-0">
        <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }

  if (severity === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/12 border border-amber-500/30 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        <span>Warning</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-cyan-500/12 border border-cyan-500/30 text-xs font-medium text-cyan-300 whitespace-nowrap shrink-0">
      <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
      <span>Info</span>
    </span>
  );
}
