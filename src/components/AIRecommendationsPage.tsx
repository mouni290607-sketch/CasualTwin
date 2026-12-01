import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Info,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluateCausalModel,
  generateDeterministicRecommendations,
  roundTo,
} from '../simulation/causalEngine';
import { MACHINE_NAME, getSensorStatus } from '../simulation/pumpEngine';
import {
  ActiveIntervention,
  CausalInputs,
  DeterministicRecommendation,
  TelemetryPoint,
} from '../types/telemetry';

interface AIRecommendationsPageProps {
  latest: TelemetryPoint;
  activeIntervention: ActiveIntervention | null;
  onApplyIntervention: (intervention: ActiveIntervention) => void;
  onResetScenario: () => void;
}

export function AIRecommendationsPage({
  latest,
  activeIntervention,
  onApplyIntervention,
  onResetScenario,
}: AIRecommendationsPageProps) {
  const [focusedRecId, setFocusedRecId] = useState<string | null>(null);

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

  const baselineEval = useMemo(() => evaluateCausalModel(currentInputs), [currentInputs]);
  const recommendations = useMemo(
    () => generateDeterministicRecommendations(currentInputs),
    [currentInputs]
  );

  const smallestEffective = recommendations.find((r) => r.isSmallestEffective) ?? recommendations[0];
  const topRecommendation = recommendations[0];

  const detectedFactors: string[] = [];
  if (getSensorStatus('temperature', latest.temperature) !== 'Nominal') {
    detectedFactors.push(`Elevated machine temperature (${latest.temperature.toFixed(1)} °C)`);
  }
  if (getSensorStatus('coolingEfficiency', latest.coolingEfficiency) !== 'Nominal') {
    detectedFactors.push(`Reduced cooling efficiency (${latest.coolingEfficiency.toFixed(1)}%)`);
  }
  if (getSensorStatus('motorLoad', latest.motorLoad) !== 'Nominal') {
    detectedFactors.push(`High motor load (${latest.motorLoad.toFixed(1)}%)`);
  }
  if (getSensorStatus('vibration', latest.vibration) !== 'Nominal') {
    detectedFactors.push(`Elevated radial vibration (${latest.vibration.toFixed(2)} mm/s)`);
  }
  if (getSensorStatus('lubrication', latest.lubrication) !== 'Nominal') {
    detectedFactors.push(`Degraded lubrication condition (${latest.lubrication.toFixed(1)}%)`);
  }
  if (getSensorStatus('pressure', latest.pressure) !== 'Nominal') {
    detectedFactors.push(`Discharge pressure deviation (${latest.pressure.toFixed(2)} bar)`);
  }

  const handleApplyRecommendation = (rec: DeterministicRecommendation) => {
    const deltas: Partial<CausalInputs> = {
      coolingEfficiency: roundTo(
        rec.targetInputs.coolingEfficiency - currentInputs.coolingEfficiency,
        1
      ),
      motorLoad: roundTo(rec.targetInputs.motorLoad - currentInputs.motorLoad, 1),
      lubrication: roundTo(rec.targetInputs.lubrication - currentInputs.lubrication, 1),
      operatingSpeed: roundTo(
        rec.targetInputs.operatingSpeed - currentInputs.operatingSpeed,
        0
      ),
      pressure: roundTo(rec.targetInputs.pressure - currentInputs.pressure, 2),
    };

    onApplyIntervention({
      id: rec.id,
      label: rec.title,
      deltas,
    });
  };

  const handleRecommendBest = () => {
    if (!smallestEffective) return;
    setFocusedRecId(smallestEffective.id);
    const el = document.getElementById(`rec-card-${smallestEffective.id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const alertHeadline =
    latest.condition === 'Critical'
      ? 'ALERT: HIGH FAILURE RISK'
      : latest.condition === 'Warning'
        ? 'ADVISORY: ELEVATED FAILURE RISK'
        : 'STATUS: NOMINAL OPERATION';

  const alertBannerStyle =
    latest.condition === 'Critical'
      ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
      : latest.condition === 'Warning'
        ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
        : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200';

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              AI Recommendations
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Calculation-grounded minimal intervention selection for {MACHINE_NAME}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRecommendBest}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 border border-cyan-500/40 text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Recommend Best Intervention</span>
            </button>

            {smallestEffective && (
              <button
                type="button"
                onClick={() => handleApplyRecommendation(smallestEffective)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)] transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Apply Simulated Intervention</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetScenario}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Scenario</span>
            </button>
          </div>
        </div>

        {/* Diagnostic Alert + Smallest Effective Callout */}
        {smallestEffective && (
          <div className={`rounded-xl border p-5 space-y-3 ${alertBannerStyle}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-sm font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{alertHeadline}</span>
              </div>
              <span className="font-mono text-xs">
                Illustrative Model Confidence: {smallestEffective.confidencePercent}%
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs text-slate-200">
              <div>
                <div className="font-semibold text-white mb-1">Detected Risk Factors:</div>
                {detectedFactors.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                    {detectedFactors.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-300">All monitored parameters within nominal limits.</p>
                )}
              </div>

              <div>
                <div className="font-semibold text-white mb-1">
                  Recommended Smallest Effective Intervention:
                </div>
                <p className="text-cyan-200 font-medium">
                  {smallestEffective.title} ({smallestEffective.magnitudeLabel})
                </p>
                <p className="mt-1 text-slate-300 leading-relaxed">
                  {smallestEffective.rationale}
                </p>
              </div>

              <div>
                <div className="font-semibold text-white mb-1">Estimated Simulated Impact:</div>
                <div className="font-mono space-y-0.5 text-slate-200">
                  <div>
                    Failure probability: {smallestEffective.initialRisk.toFixed(1)}% →{' '}
                    <span className="text-emerald-300 font-semibold">
                      {smallestEffective.predictedRisk.toFixed(1)}%
                    </span>
                  </div>
                  <div>
                    Risk reduction: -{smallestEffective.riskReductionPts.toFixed(1)} percentage
                    points ({smallestEffective.improvementPercent.toFixed(1)}%)
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start gap-3 rounded-xl bg-amber-500/8 border border-amber-500/25 px-4 py-3 text-xs text-amber-200/90">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-semibold text-amber-200">Illustrative Model Confidence:</strong>{' '}
            Confidence percentages and risk reductions are deterministic estimates from the
            simulated causal model, not scientifically validated real-world industrial forecasts.
          </div>
        </div>
      </div>

      {/* Top Executive Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Current Simulated Failure Risk</div>
          <div className="text-3xl font-mono font-semibold tabular-nums text-white">
            {baselineEval.failureRisk.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400">
            Top causal driver:{' '}
            <span className="text-cyan-300 font-medium">{baselineEval.topDriver.label}</span>
          </div>
        </div>

        {topRecommendation && (
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-cyan-500/30 p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-cyan-300">
              <span className="font-medium">Highest Impact Candidate (#1)</span>
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div className="text-base font-semibold text-white">{topRecommendation.title}</div>
            <div className="text-xs font-mono tabular-nums text-emerald-400">
              -{topRecommendation.riskReductionPts.toFixed(1)} risk pts (
              {topRecommendation.improvementPercent.toFixed(1)}% reduction)
            </div>
          </div>
        )}

        {smallestEffective && (
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-emerald-500/30 p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span className="font-medium">Smallest Effective Intervention</span>
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
            <div className="text-base font-semibold text-white">{smallestEffective.title}</div>
            <div className="text-xs font-mono tabular-nums text-slate-300">
              {smallestEffective.effortLevel} effort · -{smallestEffective.riskReductionPts.toFixed(1)}{' '}
              pts
            </div>
          </div>
        )}
      </div>

      {/* Ranked Recommendations List */}
      <section aria-label="Ranked Deterministic Interventions" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            Evaluated Interventions Ranked by Effectiveness
          </h2>
          <span className="text-xs font-mono text-slate-400">
            {recommendations.length} deterministic candidates
          </span>
        </div>

        <div className="space-y-4">
          {recommendations.map((rec) => {
            const isApplied = activeIntervention?.id === rec.id;
            const isFocused = focusedRecId === rec.id;

            return (
              <div
                id={`rec-card-${rec.id}`}
                key={rec.id}
                className={`rounded-xl bg-[#0D162B]/80 backdrop-blur-md border p-5 transition-all ${
                  isApplied
                    ? 'border-emerald-500/60 shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                    : isFocused
                      ? 'border-cyan-400 ring-2 ring-cyan-400/40'
                      : rec.isSmallestEffective
                        ? 'border-cyan-500/35'
                        : 'border-slate-800/90'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="font-mono font-semibold text-cyan-300">
                        Rank #{rec.rank}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-300">{rec.magnitudeLabel}</span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-300">Effort: {rec.effortLevel}</span>
                      {rec.isSmallestEffective && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-emerald-300 font-semibold">
                            Smallest Effective Intervention
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-lg font-semibold text-white">{rec.title}</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{rec.rationale}</p>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                        <GitBranch className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Affected Causal Paths</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {rec.affectedPaths.map((path) => (
                          <span
                            key={path}
                            className="text-xs font-mono text-cyan-200 bg-slate-900/75 border border-slate-800 rounded-md px-2.5 py-1"
                          >
                            {path}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="text-xs text-slate-400">
                      <span className="font-medium text-slate-200">
                        Illustrative Model Confidence: {rec.confidencePercent}% ({rec.confidenceLabel})
                      </span>{' '}
                      — {rec.confidenceBasis}
                    </div>
                  </div>

                  <div className="lg:w-64 shrink-0 rounded-lg bg-slate-900/70 border border-slate-800/90 p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Initial Risk</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {rec.initialRisk.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Predicted Risk</span>
                        <span className="font-mono tabular-nums font-semibold text-white">
                          {rec.predictedRisk.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <span className="text-slate-400">Risk Reduction</span>
                        <span className="font-mono tabular-nums font-semibold text-emerald-400">
                          -{rec.riskReductionPts.toFixed(1)} pts ({rec.improvementPercent.toFixed(1)}
                          %)
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleApplyRecommendation(rec)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        isApplied
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-cyan-500 text-[#060B18] hover:bg-cyan-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isApplied ? 'Simulated Intervention Active' : 'Apply Simulated Intervention'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
