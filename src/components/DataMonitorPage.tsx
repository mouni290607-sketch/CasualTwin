import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  MACHINE_NAME,
  SENSOR_METADATA,
  getSensorStatus,
} from '../simulation/pumpEngine';
import {
  ActiveIntervention,
  SimulatedAlert,
  TelemetryPoint,
} from '../types/telemetry';
import { SimulationControls } from './SimulationControls';
import { SensorStatusIndicator, SeverityIndicator } from './StatusBadge';

interface DataMonitorPageProps {
  history: TelemetryPoint[];
  latest: TelemetryPoint;
  alerts: SimulatedAlert[];
  isRunning: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onSimulateAnomaly: (intervention: ActiveIntervention) => void;
  onClearAnomaly: () => void;
}

interface MultiTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

function MultiSeriesTooltip({ active, payload, label }: MultiTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg bg-[#080F22]/95 border border-slate-700/90 px-3 py-2.5 shadow-xl text-xs space-y-1">
      <div className="font-mono text-slate-400 border-b border-slate-800 pb-1">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 font-mono">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span className="text-slate-100 font-semibold tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export function DataMonitorPage({
  history,
  latest,
  alerts,
  isRunning,
  onStart,
  onPause,
  onReset,
  onSimulateAnomaly,
  onClearAnomaly,
}: DataMonitorPageProps) {
  const [timeWindow, setTimeWindow] = useState<8 | 16 | 24>(24);

  const visibleHistory = useMemo(() => history.slice(-timeWindow), [history, timeWindow]);
  const prev = history.length > 1 ? history[history.length - 2] : latest;

  const abnormalSensors = SENSOR_METADATA.filter(
    (s) => getSensorStatus(s.key, latest[s.key]) !== 'Nominal'
  );

  return (
    <div className="space-y-6">
      {/* Header + Simulation Controls */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Data Monitor
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Deterministic simulated sensor streams, anomaly detection, and quality indicators for{' '}
              {MACHINE_NAME}.
            </p>
          </div>

          {/* Time-Range Filter */}
          <div
            role="group"
            aria-label="Chart time-range filter"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800 text-xs"
          >
            {([8, 16, 24] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setTimeWindow(len)}
                className={`px-3 py-1.5 rounded-md font-mono transition-colors ${
                  timeWindow === len
                    ? 'bg-cyan-500 text-[#060B18] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Last {len}
              </button>
            ))}
          </div>
        </div>

        <SimulationControls
          isRunning={isRunning}
          tick={latest.tick}
          timeLabel={latest.timeLabel}
          onStart={onStart}
          onPause={onPause}
          onReset={onReset}
        />
      </div>

      {/* Anomaly Detection & Intentional Anomaly Injection Bar */}
      <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {abnormalSensors.length > 0 ? (
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <div>
            <div className="text-xs font-semibold text-white">
              Anomaly Detection:{' '}
              {abnormalSensors.length > 0
                ? `${abnormalSensors.length} Sensor Channel(s) Outside Nominal Envelope`
                : 'All 7 Channels Nominal'}
            </div>
            <div className="text-xs text-slate-400">
              {abnormalSensors.length > 0
                ? abnormalSensors.map((s) => s.label).join(', ')
                : 'No threshold violations detected across current telemetry window.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              onSimulateAnomaly({
                id: 'anomaly-thermal',
                label: 'Injected Thermal & Cooling Anomaly',
                deltas: { coolingEfficiency: -25, motorLoad: 12 },
              })
            }
            className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-200 hover:bg-rose-500/25 transition-colors whitespace-nowrap"
          >
            Simulate Thermal Spike
          </button>
          <button
            type="button"
            onClick={() =>
              onSimulateAnomaly({
                id: 'anomaly-vibration',
                label: 'Injected Bearing Vibration Anomaly',
                deltas: { lubrication: -28, operatingSpeed: 55 },
              })
            }
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
          >
            Simulate Vibration Surge
          </button>
          <button
            type="button"
            onClick={onClearAnomaly}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
          >
            Clear Anomaly
          </button>
        </div>
      </div>

      {/* 7 Simulated Sensor Cards */}
      <section aria-label="Live Sensor Channels">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-white">
            Active Sensor Channels (7 Streams)
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Showing {visibleHistory.length} samples · Simulated Quality: 99.8%
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {SENSOR_METADATA.map((sensor) => {
            const currentValue = latest[sensor.key];
            const prevValue = prev[sensor.key];
            const diff = currentValue - prevValue;
            const status = getSensorStatus(sensor.key, currentValue);
            const gradientId = `spark-${sensor.key}`;

            return (
              <div
                key={sensor.key}
                className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 hover:border-cyan-500/30 transition-colors p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-slate-200">{sensor.label}</h3>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Nominal: {sensor.nominalRange}
                    </div>
                  </div>
                  <SensorStatusIndicator status={status} />
                </div>

                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-2xl font-semibold font-mono tabular-nums text-white">
                      {currentValue.toLocaleString('en-US', {
                        minimumFractionDigits: sensor.decimals,
                        maximumFractionDigits: sensor.decimals,
                      })}
                    </span>
                    <span className="ml-1.5 text-xs font-mono uppercase text-slate-400">
                      {sensor.unit}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1 text-xs font-mono text-slate-300">
                    {Math.abs(diff) < 0.01 ? (
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    ) : diff > 0 ? (
                      <ArrowUp className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{latest.timeLabel}</span>
                  </div>
                </div>

                <div className="h-24 w-full pt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={visibleHistory} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                      <defs>
                        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={sensor.accentColor} stopOpacity={0.3} />
                          <stop offset="95%" stopColor={sensor.accentColor} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <YAxis hide domain={['auto', 'auto']} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload[0]) return null;
                          return (
                            <div className="rounded bg-[#080F22]/95 border border-slate-700 px-2 py-1 text-[11px] font-mono text-cyan-200 tabular-nums">
                              {payload[0].value} {sensor.unit}
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey={sensor.key}
                        stroke={sensor.accentColor}
                        strokeWidth={1.75}
                        fill={`url(#${gradientId})`}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>Reliability: 99.6%</span>
                  <span>Quality: Verified Sim</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Multi-Channel Synchronized Inspection Charts */}
      <section
        aria-label="Multi-Channel Sensor Correlations"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-white">
              Thermal Load vs. Cooling Efficiency
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Machine temperature (°C) compared with cooling loop efficiency (%)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={visibleHistory} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={30}
                />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[45, 105]} />
                <Tooltip content={<MultiSeriesTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Line
                  type="monotone"
                  dataKey="temperature"
                  name="Temperature (°C)"
                  stroke="#22D3EE"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="coolingEfficiency"
                  name="Cooling Eff. (%)"
                  stroke="#2DD4BF"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-white">
              Motor Load, Lubrication &amp; Pressure
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Load demand (%), lubrication condition (%), and discharge pressure (bar)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={visibleHistory} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="timeLabel"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={30}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  domain={[45, 105]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  domain={[10, 20]}
                />
                <Tooltip content={<MultiSeriesTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="motorLoad"
                  name="Motor Load (%)"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="lubrication"
                  name="Lubrication (%)"
                  stroke="#34D399"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="pressure"
                  name="Pressure (bar)"
                  stroke="#818CF8"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 3 Simulated Alerts Panel */}
      <section
        aria-label="Simulated Machine Alerts"
        className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-white">
              Simulated Diagnostic Alerts ({alerts.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Threshold events evaluated deterministically from live pump telemetry
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Asset: {MACHINE_NAME}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-lg bg-slate-900/70 border border-slate-800/90 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <SeverityIndicator severity={alert.severity} />
                  <span className="font-mono text-[11px] text-slate-500">{alert.id}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100">{alert.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{alert.description}</p>
              </div>

              <div className="pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                <div>
                  <div className="text-slate-500">Reading</div>
                  <div className="text-slate-100 font-medium mt-0.5">{alert.currentReading}</div>
                </div>
                <div>
                  <div className="text-slate-500">Threshold</div>
                  <div className="text-slate-300 mt-0.5">{alert.threshold}</div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Timestamp</div>
                  <div className="text-cyan-300 mt-0.5">{alert.timestampLabel}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
