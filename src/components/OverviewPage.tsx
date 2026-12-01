import {
  Activity,
  ArrowRight,
  Clock,
  Cpu,
  Droplets,
  Gauge,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Thermometer,
  Wind,
  Wrench,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  evaluateCausalModel,
  generateDeterministicRecommendations,
} from '../simulation/causalEngine';
import {
  LAST_MAINTENANCE_DATE,
  MACHINE_NAME,
  getOperatingHours,
  getSensorStatus,
} from '../simulation/pumpEngine';
import { PRESET_SCENARIOS, getScenarioById } from '../simulation/scenarios';
import {
  AuditEntry,
  NavSectionId,
  ScenarioId,
  SensorStatus,
  SimulatedAlert,
  TelemetryPoint,
} from '../types/telemetry';
import { SimulationControls } from './SimulationControls';
import { SensorStatusIndicator, SeverityIndicator } from './StatusBadge';

interface OverviewPageProps {
  history: TelemetryPoint[];
  latest: TelemetryPoint;
  alerts: SimulatedAlert[];
  isRunning: boolean;
  activeScenarioId: ScenarioId;
  auditHistory: AuditEntry[];
  onSelectScenario: (id: ScenarioId) => void;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onNavigate: (section: NavSectionId) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; name: string }>;
  label?: string;
  unit: string;
}

function TelemetryTooltip({ active, payload, label, unit }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="rounded-lg bg-[#080F22]/95 border border-slate-700/90 px-3 py-2 shadow-xl text-xs">
      <div className="font-mono text-slate-400">{label}</div>
      <div className="mt-1 font-mono font-semibold text-cyan-300 tabular-nums">
        {item.value} {unit}
      </div>
    </div>
  );
}

function getHealthStatus(health: number): SensorStatus {
  if (health < 65) return 'Critical';
  if (health < 80) return 'Warning';
  return 'Nominal';
}

function getRiskStatus(risk: number): SensorStatus {
  if (risk >= 50) return 'Critical';
  if (risk >= 28) return 'Warning';
  return 'Nominal';
}

export function OverviewPage({
  history,
  latest,
  alerts,
  isRunning,
  activeScenarioId,
  auditHistory,
  onSelectScenario,
  onStart,
  onPause,
  onReset,
  onNavigate,
}: OverviewPageProps) {
  const prev = history.length > 1 ? history[history.length - 2] : latest;
  const operatingHours = getOperatingHours(latest.tick);
  const activeScenario = getScenarioById(activeScenarioId);

  const causalEval = useMemo(
    () =>
      evaluateCausalModel({
        coolingEfficiency: latest.coolingEfficiency,
        motorLoad: latest.motorLoad,
        lubrication: latest.lubrication,
        operatingSpeed: latest.operatingSpeed,
        pressure: latest.pressure,
        ambientTemperature: latest.ambientTemperature,
      }),
    [latest]
  );

  const topRec = useMemo(
    () => generateDeterministicRecommendations(causalEval.inputs)[0],
    [causalEval.inputs]
  );

  const conditionBadge =
    latest.condition === 'Critical'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : latest.condition === 'Warning'
        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';

  const metricCards = [
    {
      label: 'Machine Health Score',
      value: latest.machineHealth.toFixed(1),
      unit: '%',
      delta: `${latest.machineHealth - prev.machineHealth >= 0 ? '+' : ''}${(
        latest.machineHealth - prev.machineHealth
      ).toFixed(1)}%`,
      status: getHealthStatus(latest.machineHealth),
      icon: Activity,
    },
    {
      label: 'Failure Probability',
      value: latest.failureRisk.toFixed(1),
      unit: '%',
      delta: `${latest.failureRisk - prev.failureRisk >= 0 ? '+' : ''}${(
        latest.failureRisk - prev.failureRisk
      ).toFixed(1)}%`,
      status: getRiskStatus(latest.failureRisk),
      icon: ShieldAlert,
    },
    {
      label: 'Temperature',
      value: latest.temperature.toFixed(1),
      unit: '°C',
      delta: `${latest.temperature - prev.temperature >= 0 ? '+' : ''}${(
        latest.temperature - prev.temperature
      ).toFixed(1)} °C`,
      status: getSensorStatus('temperature', latest.temperature),
      icon: Thermometer,
    },
    {
      label: 'Vibration',
      value: latest.vibration.toFixed(2),
      unit: 'mm/s',
      delta: `${latest.vibration - prev.vibration >= 0 ? '+' : ''}${(
        latest.vibration - prev.vibration
      ).toFixed(2)} mm/s`,
      status: getSensorStatus('vibration', latest.vibration),
      icon: Gauge,
    },
    {
      label: 'Discharge Pressure',
      value: latest.pressure.toFixed(2),
      unit: 'bar',
      delta: `${latest.pressure - prev.pressure >= 0 ? '+' : ''}${(
        latest.pressure - prev.pressure
      ).toFixed(2)} bar`,
      status: getSensorStatus('pressure', latest.pressure),
      icon: Gauge,
    },
    {
      label: 'Motor Load',
      value: latest.motorLoad.toFixed(1),
      unit: '%',
      delta: `${latest.motorLoad - prev.motorLoad >= 0 ? '+' : ''}${(
        latest.motorLoad - prev.motorLoad
      ).toFixed(1)}%`,
      status: getSensorStatus('motorLoad', latest.motorLoad),
      icon: Cpu,
    },
    {
      label: 'Cooling Efficiency',
      value: latest.coolingEfficiency.toFixed(1),
      unit: '%',
      delta: `${latest.coolingEfficiency - prev.coolingEfficiency >= 0 ? '+' : ''}${(
        latest.coolingEfficiency - prev.coolingEfficiency
      ).toFixed(1)}%`,
      status: getSensorStatus('coolingEfficiency', latest.coolingEfficiency),
      icon: Wind,
    },
    {
      label: 'Lubrication Condition',
      value: latest.lubrication.toFixed(1),
      unit: '%',
      delta: `${latest.lubrication - prev.lubrication >= 0 ? '+' : ''}${(
        latest.lubrication - prev.lubrication
      ).toFixed(1)}%`,
      status: getSensorStatus('lubrication', latest.lubrication),
      icon: Droplets,
    },
    {
      label: 'Operating Speed',
      value: latest.operatingSpeed.toFixed(0),
      unit: 'RPM',
      delta: `${latest.operatingSpeed - prev.operatingSpeed >= 0 ? '+' : ''}${(
        latest.operatingSpeed - prev.operatingSpeed
      ).toFixed(0)} RPM`,
      status: getSensorStatus('operatingSpeed', latest.operatingSpeed),
      icon: RotateCw,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title + Demo Notice + Scenario Selector */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                System Overview
              </h1>
              <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${conditionBadge}`}>
                Machine Status: {latest.condition}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Simulated digital twin telemetry for {MACHINE_NAME} · DEMO MODE / SIMULATED DATA
              (not connected to physical sensors).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('causal-explorer')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900/90 border border-slate-700/90 text-cyan-300 hover:border-cyan-500/50 hover:bg-slate-800/90 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Explore Causal Graph</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Preset Failure Scenario Switcher */}
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Preset Failure Scenarios (Instant Simulation Load)
            </span>
            <span className="text-xs text-slate-400">{activeScenario.description}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESET_SCENARIOS.map((scenario) => {
              const selected = scenario.id === activeScenarioId;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => onSelectScenario(scenario.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-cyan-500 text-[#060B18] border-cyan-400 font-semibold'
                      : 'bg-slate-900/75 text-slate-300 border-slate-800 hover:border-cyan-500/40 hover:text-white'
                  }`}
                >
                  {scenario.name}
                </button>
              );
            })}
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

      {/* 9 Live Metric Cards */}
      <section aria-label="Key Machine Metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {metricCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 hover:border-cyan-500/30 transition-colors p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">{card.label}</span>
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <span className="text-2xl font-semibold font-mono tabular-nums text-white">
                      {card.value}
                    </span>
                    <span className="ml-1.5 text-xs font-mono uppercase text-slate-400">
                      {card.unit}
                    </span>
                  </div>

                  <div className="flex flex-col items-end gap-0.5">
                    <SensorStatusIndicator status={card.status} />
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      Δ {card.delta}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Content Split: 4 Trend Charts + Insights / Status / Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 columns: 4 Recharts Trend Charts */}
        <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Temperature Trend */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Temperature Trend</h2>
                <p className="text-xs text-slate-400">Stator &amp; housing (°C)</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-cyan-300 font-semibold">
                {latest.temperature.toFixed(1)} °C
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewTempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="timeLabel" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                  <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} domain={[50, 105]} />
                  <Tooltip content={<TelemetryTooltip unit="°C" />} />
                  <ReferenceLine y={82} stroke="#F43F5E" strokeDasharray="4 4" strokeOpacity={0.65} />
                  <Area type="monotone" dataKey="temperature" stroke="#22D3EE" strokeWidth={2} fill="url(#overviewTempGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Vibration Trend */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Vibration Trend</h2>
                <p className="text-xs text-slate-400">Radial RMS velocity (mm/s)</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-sky-300 font-semibold">
                {latest.vibration.toFixed(2)} mm/s
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewVibGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="timeLabel" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                  <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} domain={[0.5, 9.5]} />
                  <Tooltip content={<TelemetryTooltip unit="mm/s" />} />
                  <ReferenceLine y={5.0} stroke="#F43F5E" strokeDasharray="4 4" strokeOpacity={0.65} />
                  <Area type="monotone" dataKey="vibration" stroke="#38BDF8" strokeWidth={2} fill="url(#overviewVibGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Pressure Trend */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Pressure Trend</h2>
                <p className="text-xs text-slate-400">Discharge manifold (bar)</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-indigo-300 font-semibold">
                {latest.pressure.toFixed(2)} bar
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewPressGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818CF8" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#818CF8" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="timeLabel" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                  <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} domain={[11, 20]} />
                  <Tooltip content={<TelemetryTooltip unit="bar" />} />
                  <ReferenceLine y={17.8} stroke="#F59E0B" strokeDasharray="4 4" strokeOpacity={0.65} />
                  <Area type="monotone" dataKey="pressure" stroke="#818CF8" strokeWidth={2} fill="url(#overviewPressGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Failure Risk Trend */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Failure Risk Trend</h2>
                <p className="text-xs text-slate-400">Composite causal probability (%)</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-amber-300 font-semibold">
                {latest.failureRisk.toFixed(1)}%
              </span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewRiskGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="timeLabel" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} minTickGap={30} />
                  <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} domain={[0, 100]} />
                  <Tooltip content={<TelemetryTooltip unit="%" />} />
                  <ReferenceLine y={50} stroke="#F43F5E" strokeDasharray="4 4" strokeOpacity={0.7} />
                  <Area type="monotone" dataKey="failureRisk" stroke="#F59E0B" strokeWidth={2} fill="url(#overviewRiskGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right 4 columns: Status, AI Insights, Causal Risk Summary, Alerts, Recent Interventions */}
        <aside className="xl:col-span-4 space-y-5">
          {/* Asset Uptime & Status */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800/80">
              <div>
                <div className="text-xs font-medium text-cyan-400">Monitored Asset</div>
                <h2 className="text-base font-semibold text-white mt-0.5">{MACHINE_NAME}</h2>
              </div>
              <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${conditionBadge}`}>
                {latest.condition}
              </span>
            </div>

            <dl className="divide-y divide-slate-800/70 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>System Uptime</span>
                </dt>
                <dd className="font-mono tabular-nums text-emerald-300 font-semibold">
                  99.4% · {operatingHours.toLocaleString('en-US', { minimumFractionDigits: 2 })} hrs
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-slate-400">
                  <Wrench className="w-3.5 h-3.5 text-slate-500" />
                  <span>Last Maintenance</span>
                </dt>
                <dd className="font-mono text-slate-200">{LAST_MAINTENANCE_DATE}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Active Scenario</dt>
                <dd className="font-medium text-cyan-300">{activeScenario.name}</dd>
              </div>
            </dl>
          </div>

          {/* AI Insights & Causal Risk Summary */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">
                  AI Insights &amp; Causal Risk Summary
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('recommendations')}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Action
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Primary driver: <strong className="text-white">{causalEval.topDriver.label}</strong>{' '}
              (+{causalEval.topDriver.riskPoints.toFixed(1)} pts via{' '}
              <span className="font-mono text-cyan-300">{causalEval.topDriver.causalPath}</span>).
            </p>
            {topRec && (
              <div className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 text-xs space-y-1">
                <div className="font-medium text-emerald-300">
                  Top Simulated Fix: {topRec.title}
                </div>
                <div className="text-slate-400 font-mono">
                  {topRec.magnitudeLabel} · Est. -{topRec.riskReductionPts.toFixed(1)} risk pts (
                  {topRec.confidencePercent}% model est.)
                </div>
              </div>
            )}
          </div>

          {/* Recent Alerts */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Recent Alerts ({alerts.length})</h3>
              <button
                type="button"
                onClick={() => onNavigate('data-monitor')}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Monitor
              </button>
            </div>
            <div className="space-y-2">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg bg-slate-900/70 border border-slate-800/90 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SeverityIndicator severity={alert.severity} />
                    <span className="font-mono text-[11px] text-slate-400">
                      {alert.currentReading}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-100">{alert.title}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Interventions & System Activity */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Recent Interventions &amp; Activity
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Audit Log
              </button>
            </div>
            {auditHistory.length === 0 ? (
              <p className="text-xs text-slate-400">
                No interventions applied in this session yet. Test an intervention in What-If
                Simulator or AI Recommendations.
              </p>
            ) : (
              <div className="space-y-2">
                {auditHistory.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg bg-slate-900/70 border border-slate-800/90 p-2.5 text-xs space-y-0.5"
                  >
                    <div className="font-medium text-slate-100">{entry.action}</div>
                    <div className="text-[11px] font-mono text-emerald-300">
                      Risk: {entry.beforeRisk.toFixed(1)}% → {entry.afterRisk.toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
