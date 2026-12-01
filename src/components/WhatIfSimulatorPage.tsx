import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Info,
  Play,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  MODEL_DETAILS_DOCS,
  PARAMETER_BOUNDS,
  buildInterventionComparisons,
  evaluateCausalModel,
  roundTo,
} from '../simulation/causalEngine';
import { MACHINE_NAME } from '../simulation/pumpEngine';
import {
  ActiveIntervention,
  CausalInputs,
  TelemetryPoint,
} from '../types/telemetry';

interface WhatIfSimulatorPageProps {
  latest: TelemetryPoint;
  activeIntervention: ActiveIntervention | null;
  onApplyIntervention: (intervention: ActiveIntervention) => void;
  onResetScenario: () => void;
}

interface ComparisonTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

function ComparisonTooltip({ active, payload, label }: ComparisonTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg bg-[#080F22]/95 border border-slate-700/90 px-3 py-2 shadow-xl text-xs space-y-1">
      <div className="font-medium text-slate-200 border-b border-slate-800 pb-1">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 font-mono">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span className="text-white font-semibold tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export function WhatIfSimulatorPage({
  latest,
  activeIntervention,
  onApplyIntervention,
  onResetScenario,
}: WhatIfSimulatorPageProps) {
  const comparisonRef = useRef<HTMLElement>(null);
  const [showModelDetails, setShowModelDetails] = useState(false);
  const [simulationFlash, setSimulationFlash] = useState(false);

  const currentInputs: Required<CausalInputs> = useMemo(
    () => ({
      coolingEfficiency: latest.coolingEfficiency,
      motorLoad: latest.motorLoad,
      lubrication: latest.lubrication,
      operatingSpeed: latest.operatingSpeed,
      pressure: latest.pressure,
      ambientTemperature: latest.ambientTemperature,
    }),
    [
      latest.coolingEfficiency,
      latest.motorLoad,
      latest.lubrication,
      latest.operatingSpeed,
      latest.pressure,
      latest.ambientTemperature,
    ]
  );

  const [sliderDeltas, setSliderDeltas] = useState<Omit<CausalInputs, 'ambientTemperature'>>({
    coolingEfficiency: 10,
    motorLoad: -8,
    lubrication: 6,
    operatingSpeed: -15,
    pressure: 0,
  });

  useEffect(() => {
    if (!activeIntervention) return;
    setSliderDeltas({
      coolingEfficiency: activeIntervention.deltas.coolingEfficiency ?? 0,
      motorLoad: activeIntervention.deltas.motorLoad ?? 0,
      lubrication: activeIntervention.deltas.lubrication ?? 0,
      operatingSpeed: activeIntervention.deltas.operatingSpeed ?? 0,
      pressure: activeIntervention.deltas.pressure ?? 0,
    });
  }, [activeIntervention]);

  const simulatedInputs: CausalInputs = useMemo(
    () => ({
      coolingEfficiency: roundTo(
        Math.min(
          PARAMETER_BOUNDS.coolingEfficiency.max,
          Math.max(
            PARAMETER_BOUNDS.coolingEfficiency.min,
            currentInputs.coolingEfficiency + sliderDeltas.coolingEfficiency
          )
        ),
        1
      ),
      motorLoad: roundTo(
        Math.min(
          PARAMETER_BOUNDS.motorLoad.max,
          Math.max(
            PARAMETER_BOUNDS.motorLoad.min,
            currentInputs.motorLoad + sliderDeltas.motorLoad
          )
        ),
        1
      ),
      lubrication: roundTo(
        Math.min(
          PARAMETER_BOUNDS.lubrication.max,
          Math.max(
            PARAMETER_BOUNDS.lubrication.min,
            currentInputs.lubrication + sliderDeltas.lubrication
          )
        ),
        1
      ),
      operatingSpeed: roundTo(
        Math.min(
          PARAMETER_BOUNDS.operatingSpeed.max,
          Math.max(
            PARAMETER_BOUNDS.operatingSpeed.min,
            currentInputs.operatingSpeed + sliderDeltas.operatingSpeed
          )
        ),
        0
      ),
      pressure: roundTo(
        Math.min(
          PARAMETER_BOUNDS.pressure.max,
          Math.max(
            PARAMETER_BOUNDS.pressure.min,
            currentInputs.pressure + sliderDeltas.pressure
          )
        ),
        2
      ),
      ambientTemperature: currentInputs.ambientTemperature,
    }),
    [currentInputs, sliderDeltas]
  );

  const currentEval = useMemo(() => evaluateCausalModel(currentInputs), [currentInputs]);
  const simulatedEval = useMemo(() => evaluateCausalModel(simulatedInputs), [simulatedInputs]);
  const interventionComparisons = useMemo(
    () => buildInterventionComparisons(currentInputs),
    [currentInputs]
  );

  const riskReductionPts = roundTo(currentEval.failureRisk - simulatedEval.failureRisk, 1);
  const riskReductionPct =
    currentEval.failureRisk > 0
      ? roundTo((riskReductionPts / currentEval.failureRisk) * 100, 1)
      : 0;
  const tempDelta = roundTo(simulatedEval.temperature - currentEval.temperature, 1);
  const vibDelta = roundTo(simulatedEval.vibration - currentEval.vibration, 2);
  const healthDelta = roundTo(simulatedEval.machineHealth - currentEval.machineHealth, 1);

  const beforeAfterTelemetryData = [
    {
      metric: 'Temp (°C)',
      Before: currentEval.temperature,
      After: simulatedEval.temperature,
    },
    {
      metric: 'Vib (×10 mm/s)',
      Before: roundTo(currentEval.vibration * 10, 1),
      After: roundTo(simulatedEval.vibration * 10, 1),
    },
    {
      metric: 'Failure Risk (%)',
      Before: currentEval.failureRisk,
      After: simulatedEval.failureRisk,
    },
    {
      metric: 'Health (%)',
      Before: currentEval.machineHealth,
      After: simulatedEval.machineHealth,
    },
  ];

  const riskBreakdownData = currentEval.contributions.map((curr) => {
    const afterFactor = simulatedEval.contributions.find((c) => c.key === curr.key);
    return {
      factor: curr.label.replace(' Discharge', '').replace(' Direct', ''),
      Before: curr.riskPoints,
      After: afterFactor?.riskPoints ?? 0,
    };
  });

  const handleSliderAbsoluteChange = (
    key: keyof Omit<CausalInputs, 'ambientTemperature'>,
    targetValue: number
  ) => {
    const bound = PARAMETER_BOUNDS[key];
    const clamped = Math.min(bound.max, Math.max(bound.min, targetValue));
    setSliderDeltas((prev) => ({
      ...prev,
      [key]: roundTo(clamped - currentInputs[key], key === 'pressure' ? 2 : 1),
    }));
  };

  const handleRunSimulation = () => {
    setSimulationFlash(true);
    window.setTimeout(() => setSimulationFlash(false), 1200);
  };

  const handleApplyToDemoState = () => {
    onApplyIntervention({
      id: 'what-if-custom',
      label: 'Custom What-If Intervention',
      deltas: { ...sliderDeltas },
    });
  };

  const handleReset = () => {
    setSliderDeltas({
      coolingEfficiency: 0,
      motorLoad: 0,
      lubrication: 0,
      operatingSpeed: 0,
      pressure: 0,
    });
    onResetScenario();
  };

  return (
    <div className="space-y-6">
      {/* Header + Action Buttons */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              What-If Simulator
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Test counterfactual interventions, inspect downstream effects, and apply changes to{' '}
              {MACHINE_NAME}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunSimulation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 border border-cyan-500/40 text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run Simulation</span>
            </button>

            <button
              type="button"
              onClick={() => comparisonRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
            >
              <span>Compare</span>
            </button>

            <button
              type="button"
              onClick={handleApplyToDemoState}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)] transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Apply to Demo State</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setShowModelDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-300 border border-slate-800 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span>Model Details</span>
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-cyan-500/8 border border-cyan-500/25 px-4 py-3 text-xs text-cyan-100/90">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-semibold text-cyan-200">Simulated Estimates Only:</strong>{' '}
            Calculated downstream effects are illustrative counterfactual estimates from CausalTwin&apos;s
            deterministic model, not validated real-world engineering actions.
            {simulationFlash && (
              <span className="ml-2 font-mono text-emerald-300">
                Simulation recalculated ({simulatedEval.failureRisk.toFixed(1)}% predicted risk).
              </span>
            )}
          </div>
        </div>

        {showModelDetails && (
          <div className="rounded-xl bg-[#0B1428]/90 border border-cyan-500/30 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {MODEL_DETAILS_DOCS.map((doc) => (
              <div key={doc.title} className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 space-y-1">
                <div className="font-semibold text-cyan-300">{doc.title}</div>
                <div className="font-mono text-[11px] text-slate-200">{doc.formula}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sliders + Inputs + Before/After Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 5 Columns: Sliders + Numeric Inputs */}
        <div className="xl:col-span-5 rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Baseline vs. Proposed Values</h2>
            </div>
            <span className="text-xs font-mono text-slate-400">Sliders + Inputs</span>
          </div>

          <div className="space-y-3.5">
            {(Object.keys(PARAMETER_BOUNDS) as Array<keyof Omit<CausalInputs, 'ambientTemperature'>>).map(
              (key) => {
                const bound = PARAMETER_BOUNDS[key];
                const currVal = currentInputs[key];
                const simVal = simulatedInputs[key]!;
                const diff = roundTo(simVal - currVal, key === 'pressure' ? 2 : 1);

                return (
                  <div
                    key={key}
                    className="rounded-lg bg-slate-900/65 border border-slate-800/80 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-200">{bound.label}</span>
                      <div className="font-mono tabular-nums flex items-center gap-1.5">
                        <span className="text-slate-400">
                          {key === 'pressure'
                            ? currVal.toFixed(2)
                            : key === 'operatingSpeed'
                              ? currVal.toFixed(0)
                              : currVal.toFixed(1)}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-600" />
                        <input
                          type="number"
                          aria-label={`${bound.label} proposed value`}
                          min={bound.min}
                          max={bound.max}
                          step={bound.step}
                          value={simVal}
                          onChange={(e) => handleSliderAbsoluteChange(key, Number(e.target.value))}
                          className="w-20 h-7 px-2 rounded bg-slate-950 border border-slate-700 text-right text-cyan-300 font-semibold focus:outline-none focus:border-cyan-400"
                        />
                        <span className="text-[11px] text-slate-400">{bound.unit}</span>
                      </div>
                    </div>

                    <input
                      type="range"
                      aria-label={`${bound.label} slider`}
                      min={bound.min}
                      max={bound.max}
                      step={bound.step}
                      value={simVal}
                      onChange={(e) => handleSliderAbsoluteChange(key, Number(e.target.value))}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />

                    <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        Min {bound.min} {bound.unit}
                      </span>
                      {diff !== 0 && (
                        <span className={diff > 0 ? 'text-emerald-400' : 'text-amber-300'}>
                          Delta: {diff > 0 ? '+' : ''}
                          {diff} {bound.unit}
                        </span>
                      )}
                      <span>
                        Max {bound.max} {bound.unit}
                      </span>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>

        {/* Right 7 Columns: Downstream Effects + Charts */}
        <div className="xl:col-span-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Temperature Impact</div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500 line-through">
                  {currentEval.temperature.toFixed(1)}
                </span>
                <span className="text-xl font-semibold text-white">
                  {simulatedEval.temperature.toFixed(1)} °C
                </span>
              </div>
              <div
                className={`text-xs font-mono tabular-nums ${
                  tempDelta <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {tempDelta > 0 ? '+' : ''}
                {tempDelta.toFixed(1)} °C
              </div>
            </div>

            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Vibration Impact</div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500 line-through">
                  {currentEval.vibration.toFixed(2)}
                </span>
                <span className="text-xl font-semibold text-white">
                  {simulatedEval.vibration.toFixed(2)} mm/s
                </span>
              </div>
              <div
                className={`text-xs font-mono tabular-nums ${
                  vibDelta <= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {vibDelta > 0 ? '+' : ''}
                {vibDelta.toFixed(2)} mm/s
              </div>
            </div>

            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Simulated Failure Risk</div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500 line-through">
                  {currentEval.failureRisk.toFixed(1)}%
                </span>
                <span className="text-xl font-semibold text-cyan-300">
                  {simulatedEval.failureRisk.toFixed(1)}%
                </span>
              </div>
              <div
                className={`text-xs font-mono tabular-nums ${
                  riskReductionPts >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {riskReductionPts >= 0
                  ? `-${riskReductionPts.toFixed(1)} pts (${riskReductionPct.toFixed(1)}% drop)`
                  : `+${Math.abs(riskReductionPts).toFixed(1)} pts`}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-4 space-y-1.5">
              <div className="text-xs text-slate-400">Machine Health</div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-sm text-slate-500 line-through">
                  {currentEval.machineHealth.toFixed(1)}%
                </span>
                <span className="text-xl font-semibold text-emerald-300">
                  {simulatedEval.machineHealth.toFixed(1)}%
                </span>
              </div>
              <div
                className={`text-xs font-mono tabular-nums ${
                  healthDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {healthDelta >= 0 ? '+' : ''}
                {healthDelta.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
              <h3 className="text-sm font-semibold text-white">Before vs. After System State</h3>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Original baseline compared with simulated intervention
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={beforeAfterTelemetryData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="metric" stroke="#64748B" fontSize={10} tickLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip content={<ComparisonTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Before" fill="#475569" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="After" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
              <h3 className="text-sm font-semibold text-white">Downstream Risk Reduction</h3>
              <p className="text-xs text-slate-400 mt-0.5 mb-4">
                Causal risk contribution before vs. after (pts)
              </p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={riskBreakdownData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="factor" stroke="#64748B" fontSize={10} tickLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip content={<ComparisonTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Before" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="After" fill="#34D399" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Intervention Comparison Panel */}
      <section
        ref={comparisonRef}
        className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-white">
              Intervention Comparison Panel (3 Candidate Interventions)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare parameter changes, risk reduction, magnitude, effort, confidence, and
              downstream impacts
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            Original Risk: {currentEval.failureRisk.toFixed(1)}%
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 pr-4 font-medium">Intervention</th>
                <th className="py-3 px-3 font-medium">Magnitude</th>
                <th className="py-3 px-3 font-medium">Effort</th>
                <th className="py-3 px-3 font-medium">Confidence</th>
                <th className="py-3 px-3 font-medium text-right">Simulated Risk</th>
                <th className="py-3 px-3 font-medium text-right">Risk Reduction</th>
                <th className="py-3 px-3 font-medium">Downstream Impact</th>
                <th className="py-3 pl-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {interventionComparisons.map((item) => {
                const effortColor =
                  item.effortLevel === 'Low'
                    ? 'text-emerald-300'
                    : item.effortLevel === 'Medium'
                      ? 'text-amber-300'
                      : 'text-rose-300';

                return (
                  <tr key={item.id} className="hover:bg-slate-900/40 transition-colors text-xs">
                    <td className="py-3.5 pr-4">
                      <div className="font-semibold text-slate-100">{item.name}</div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {item.affectedPaths[0]}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-cyan-300 whitespace-nowrap">
                      {item.magnitudeLabel}
                    </td>
                    <td className={`py-3.5 px-3 font-medium whitespace-nowrap ${effortColor}`}>
                      {item.effortLevel}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {item.confidencePercent}% est.
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-right font-semibold text-white">
                      {item.predictedRisk.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-right text-emerald-400 font-semibold whitespace-nowrap">
                      -{item.riskReductionPts.toFixed(1)} pts ({item.improvementPercent.toFixed(1)}%)
                    </td>
                    <td className="py-3.5 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {item.resultingTemperature.toFixed(1)} °C · {item.resultingVibration.toFixed(2)} mm/s
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSliderDeltas({
                            coolingEfficiency:
                              item.targetParam === 'coolingEfficiency'
                                ? roundTo(
                                    item.targetInputs.coolingEfficiency -
                                      currentInputs.coolingEfficiency,
                                    1
                                  )
                                : 0,
                            motorLoad:
                              item.targetParam === 'motorLoad'
                                ? roundTo(item.targetInputs.motorLoad - currentInputs.motorLoad, 1)
                                : 0,
                            lubrication:
                              item.targetParam === 'lubrication'
                                ? roundTo(
                                    item.targetInputs.lubrication - currentInputs.lubrication,
                                    1
                                  )
                                : 0,
                            operatingSpeed: 0,
                            pressure: 0,
                          });
                        }}
                        className="px-3 py-1.5 rounded-md font-medium bg-slate-800/80 text-cyan-300 border border-slate-700 hover:border-cyan-500/40 transition-colors"
                      >
                        Load Sliders
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
