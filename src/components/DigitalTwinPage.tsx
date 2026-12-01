import { Cpu, RotateCcw, Sliders } from 'lucide-react';
import {
  PARAMETER_BOUNDS,
  evaluateCausalModel,
  roundTo,
} from '../simulation/causalEngine';
import { MACHINE_NAME, getSensorStatus } from '../simulation/pumpEngine';
import {
  ActiveIntervention,
  CausalInputs,
  TelemetryPoint,
} from '../types/telemetry';
import { SensorStatusIndicator } from './StatusBadge';

interface DigitalTwinPageProps {
  latest: TelemetryPoint;
  onApplyLiveOverride: (intervention: ActiveIntervention) => void;
  onResetOverride: () => void;
}

export function DigitalTwinPage({
  latest,
  onApplyLiveOverride,
  onResetOverride,
}: DigitalTwinPageProps) {
  const currentInputs: CausalInputs = {
    coolingEfficiency: latest.coolingEfficiency,
    motorLoad: latest.motorLoad,
    lubrication: latest.lubrication,
    operatingSpeed: latest.operatingSpeed,
    pressure: latest.pressure,
    ambientTemperature: latest.ambientTemperature,
  };

  const evalResult = evaluateCausalModel(currentInputs);

  const handleParamChange = (
    key: keyof Omit<CausalInputs, 'ambientTemperature'>,
    nextValue: number
  ) => {
    const bound = PARAMETER_BOUNDS[key];
    const clamped = Math.min(bound.max, Math.max(bound.min, nextValue));
    const nextTargets: Partial<CausalInputs> = {
      coolingEfficiency: latest.coolingEfficiency,
      motorLoad: latest.motorLoad,
      lubrication: latest.lubrication,
      operatingSpeed: latest.operatingSpeed,
      pressure: latest.pressure,
      ambientTemperature: latest.ambientTemperature,
      [key]: roundTo(clamped, key === 'pressure' ? 2 : key === 'operatingSpeed' ? 0 : 1),
    };

    onApplyLiveOverride({
      id: 'digital-twin-tune',
      label: `Digital Twin Tune (${bound.label})`,
      deltas: {},
      baseTarget: nextTargets,
    });
  };

  // Visual telemetry mappings for SVG animation
  const thermalColor =
    latest.temperature >= 82
      ? '#F43F5E'
      : latest.temperature >= 75
        ? '#F59E0B'
        : '#22D3EE';
  const coolingFlowColor =
    latest.coolingEfficiency <= 75
      ? '#F59E0B'
      : latest.coolingEfficiency <= 84
        ? '#38BDF8'
        : '#2DD4BF';
  const vibrationGlow =
    latest.vibration >= 5.0
      ? '#F43F5E'
      : latest.vibration >= 3.5
        ? '#F59E0B'
        : '#34D399';
  const spinDurationSec = Math.max(0.35, 1.8 - (latest.operatingSpeed - 1300) / 220);
  const vibOffsetPx = Math.min(4.5, Math.max(0.4, latest.vibration * 0.55));

  const conditionBadgeStyle =
    latest.condition === 'Critical'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : latest.condition === 'Warning'
        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Digital Twin — {MACHINE_NAME}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Interactive live machine schematic synchronized with CausalTwin&apos;s causal engine.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetOverride}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Twin Parameters</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Animated Industrial Pump Digital Twin SVG */}
        <div className="xl:col-span-7 rounded-2xl bg-[#0B1428]/90 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span className="text-sm font-semibold text-white">
                Real-Time Structural Twin Schematic
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${conditionBadgeStyle}`}
            >
              Operating Condition: {latest.condition}
            </span>
          </div>

          <div className="relative rounded-xl bg-[#060B18] border border-slate-800/80 p-4 overflow-hidden">
            <style>{`
              @keyframes twinSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
              @keyframes twinVibrate {
                0%, 100% { transform: translate(0px, 0px); }
                25% { transform: translate(${vibOffsetPx}px, -${vibOffsetPx * 0.6}px); }
                50% { transform: translate(-${vibOffsetPx}px, ${vibOffsetPx * 0.6}px); }
                75% { transform: translate(${vibOffsetPx * 0.7}px, ${vibOffsetPx * 0.7}px); }
              }
              @keyframes flowDash {
                to { stroke-dashoffset: -32; }
              }
            `}</style>

            <svg
              viewBox="0 0 760 390"
              className="w-full h-auto"
              role="img"
              aria-label={`Animated digital twin of ${MACHINE_NAME} operating at ${latest.temperature.toFixed(
                1
              )} degrees Celsius and ${latest.vibration.toFixed(2)} millimeters per second vibration`}
            >
              <defs>
                <radialGradient id="thermalZone" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={thermalColor} stopOpacity="0.42" />
                  <stop offset="100%" stopColor={thermalColor} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Base Mounting Skid */}
              <rect
                x="55"
                y="318"
                width="650"
                height="22"
                rx="5"
                fill="#0F172A"
                stroke="#334155"
                strokeWidth="1.5"
              />

              {/* Cooling Jacket Loop */}
              <path
                d="M110 86 H330 V135"
                fill="none"
                stroke={coolingFlowColor}
                strokeWidth="4"
                strokeDasharray="8 8"
                style={{ animation: 'flowDash 1.4s linear infinite' }}
              />
              <path
                d="M330 285 V330 H110 V86"
                fill="none"
                stroke={coolingFlowColor}
                strokeWidth="3"
                strokeOpacity="0.45"
                strokeDasharray="8 8"
                style={{ animation: 'flowDash 1.8s linear infinite' }}
              />
              <text x="115" y="74" fill={coolingFlowColor} fontSize="11" fontFamily="monospace">
                COOLING LOOP · {latest.coolingEfficiency.toFixed(1)}% EFF
              </text>

              {/* Thermal Glow Aura behind Motor */}
              <ellipse cx="220" cy="215" rx="135" ry="105" fill="url(#thermalZone)" />

              {/* Electric Drive Motor Housing */}
              <g style={{ animation: 'twinVibrate 0.28s linear infinite' }}>
                <rect
                  x="105"
                  y="135"
                  width="225"
                  height="160"
                  rx="14"
                  fill="#111C35"
                  stroke={thermalColor}
                  strokeWidth="2.2"
                />
                {/* Cooling Fins */}
                {[156, 178, 200, 222, 244, 266].map((yPos) => (
                  <line
                    key={yPos}
                    x1="125"
                    y1={yPos}
                    x2="310"
                    y2={yPos}
                    stroke="#1E293B"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                ))}
                {/* Motor Fan Assembly */}
                <g transform="translate(155, 215)">
                  <circle r="36" fill="#091022" stroke="#334155" strokeWidth="1.5" />
                  <g
                    style={{
                      transformOrigin: '0px 0px',
                      animation: `twinSpin ${spinDurationSec}s linear infinite`,
                    }}
                  >
                    <path d="M-28 -5 L28 -5 L28 5 L-28 5 Z" fill="#22D3EE" fillOpacity="0.7" />
                    <path d="M-5 -28 L5 -28 L5 28 L-5 28 Z" fill="#38BDF8" fillOpacity="0.7" />
                  </g>
                  <circle r="7" fill="#E2E8F0" />
                </g>

                <text x="206" y="160" fill="#E2E8F0" fontSize="12" fontWeight="600">
                  DRIVE MOTOR
                </text>
                <text x="206" y="180" fill={thermalColor} fontSize="12" fontFamily="monospace">
                  {latest.temperature.toFixed(1)} °C · {latest.motorLoad.toFixed(1)}% LOAD
                </text>
                <text x="206" y="278" fill="#94A3B8" fontSize="11" fontFamily="monospace">
                  {latest.operatingSpeed.toFixed(0)} RPM
                </text>
              </g>

              {/* Shaft & Bearing Coupling */}
              <g style={{ animation: 'twinVibrate 0.24s linear infinite' }}>
                <rect
                  x="330"
                  y="203"
                  width="115"
                  height="24"
                  rx="4"
                  fill="#1E293B"
                  stroke={vibrationGlow}
                  strokeWidth="2"
                />
                <rect
                  x="372"
                  y="190"
                  width="30"
                  height="50"
                  rx="4"
                  fill="#0F172A"
                  stroke={vibrationGlow}
                  strokeWidth="2"
                />
                <text x="342" y="176" fill={vibrationGlow} fontSize="11" fontFamily="monospace">
                  VIB: {latest.vibration.toFixed(2)} mm/s
                </text>
                <text x="342" y="262" fill="#34D399" fontSize="11" fontFamily="monospace">
                  LUBE: {latest.lubrication.toFixed(1)}%
                </text>
              </g>

              {/* Centrifugal Pump Volute */}
              <g transform="translate(530, 215)">
                <circle
                  r="82"
                  fill="#111C35"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                />
                <circle r="62" fill="#070D1D" stroke="#1E293B" strokeWidth="1.5" />
                <g
                  style={{
                    transformOrigin: '0px 0px',
                    animation: `twinSpin ${spinDurationSec * 0.85}s linear infinite`,
                  }}
                >
                  {[0, 60, 120, 180, 240, 300].map((angle) => (
                    <path
                      key={angle}
                      d="M0 0 Q22 -14 48 -8"
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="4"
                      strokeLinecap="round"
                      transform={`rotate(${angle})`}
                    />
                  ))}
                </g>
                <circle r="13" fill="#0B162C" stroke="#22D3EE" strokeWidth="2" />
              </g>

              {/* Discharge Pipe & Flow */}
              <path
                d="M530 133 V58 H715"
                fill="none"
                stroke="#1E293B"
                strokeWidth="22"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M530 133 V58 H715"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="4"
                strokeDasharray="10 10"
                style={{ animation: 'flowDash 1s linear infinite' }}
              />
              <text x="560" y="40" fill="#818CF8" fontSize="12" fontFamily="monospace">
                DISCHARGE · {latest.pressure.toFixed(2)} bar
              </text>
            </svg>
          </div>

          {/* Derived Health & Risk Readout Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
              <div className="text-slate-400">Machine Health</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-emerald-300">
                {evalResult.machineHealth.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
              <div className="text-slate-400">Failure Probability</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-amber-300">
                {evalResult.failureRisk.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
              <div className="text-slate-400">Resulting Temp</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-cyan-300">
                {evalResult.temperature.toFixed(1)} °C
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
              <div className="text-slate-400">Resulting Vibration</div>
              <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-sky-300">
                {evalResult.vibration.toFixed(2)} mm/s
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Columns: Interactive Sliders + Numeric Inputs */}
        <div className="xl:col-span-5 rounded-2xl bg-[#0B1428]/90 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Live Twin Controls</h2>
            </div>
            <span className="text-xs text-slate-400">Sliders + Direct Input</span>
          </div>

          {/* Calculated Outputs Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Temperature</div>
                <div className="font-mono text-sm font-semibold text-white tabular-nums">
                  {latest.temperature.toFixed(1)} °C
                </div>
              </div>
              <SensorStatusIndicator status={getSensorStatus('temperature', latest.temperature)} />
            </div>
            <div className="rounded-lg bg-slate-900/75 border border-slate-800 p-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Vibration</div>
                <div className="font-mono text-sm font-semibold text-white tabular-nums">
                  {latest.vibration.toFixed(2)} mm/s
                </div>
              </div>
              <SensorStatusIndicator status={getSensorStatus('vibration', latest.vibration)} />
            </div>
          </div>

          <div className="space-y-3.5">
            {(Object.keys(PARAMETER_BOUNDS) as Array<keyof Omit<CausalInputs, 'ambientTemperature'>>).map(
              (key) => {
                const bound = PARAMETER_BOUNDS[key];
                const val = currentInputs[key];
                const sensorStatus = getSensorStatus(key, val);

                return (
                  <div
                    key={key}
                    className="rounded-lg bg-slate-900/65 border border-slate-800/80 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-200">{bound.label}</span>
                        <SensorStatusIndicator status={sensorStatus} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          aria-label={`${bound.label} numeric input`}
                          min={bound.min}
                          max={bound.max}
                          step={bound.step}
                          value={val}
                          onChange={(e) => handleParamChange(key, Number(e.target.value))}
                          className="w-20 h-7 px-2 rounded bg-slate-950 border border-slate-700 text-right font-mono text-xs text-cyan-300 tabular-nums focus:outline-none focus:border-cyan-400"
                        />
                        <span className="text-[11px] font-mono text-slate-400 w-8">
                          {bound.unit}
                        </span>
                      </div>
                    </div>

                    <input
                      type="range"
                      aria-label={`${bound.label} slider`}
                      min={bound.min}
                      max={bound.max}
                      step={bound.step}
                      value={val}
                      onChange={(e) => handleParamChange(key, Number(e.target.value))}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>
                );
              }
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
