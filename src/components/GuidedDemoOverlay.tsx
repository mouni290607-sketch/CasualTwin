import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  X,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  evaluateCausalModel,
  generateDeterministicRecommendations,
  roundTo,
} from '../simulation/causalEngine';
import { MACHINE_NAME } from '../simulation/pumpEngine';
import {
  ActiveIntervention,
  NavSectionId,
  ScenarioId,
  TelemetryPoint,
} from '../types/telemetry';

interface DemoStep {
  id: string;
  title: string;
  section: NavSectionId;
  summary: string;
  highlightDetail: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface GuidedDemoOverlayProps {
  isOpen: boolean;
  stepIndex: number;
  latest: TelemetryPoint;
  onChangeStep: (nextIndex: number) => void;
  onNavigate: (section: NavSectionId) => void;
  onSelectScenario: (id: ScenarioId) => void;
  onApplyIntervention: (intervention: ActiveIntervention) => void;
  onClose: () => void;
}

export function GuidedDemoOverlay({
  isOpen,
  stepIndex,
  latest,
  onChangeStep,
  onNavigate,
  onSelectScenario,
  onApplyIntervention,
  onClose,
}: GuidedDemoOverlayProps) {
  const inputs = useMemo(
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

  const evalResult = useMemo(() => evaluateCausalModel(inputs), [inputs]);
  const recs = useMemo(() => generateDeterministicRecommendations(inputs), [inputs]);
  const smallestRec = recs.find((r) => r.isSmallestEffective) ?? recs[0];

  const handleApplySmallest = () => {
    if (!smallestRec) return;
    onApplyIntervention({
      id: smallestRec.id,
      label: smallestRec.title,
      deltas: {
        coolingEfficiency: roundTo(
          smallestRec.targetInputs.coolingEfficiency - inputs.coolingEfficiency,
          1
        ),
        motorLoad: roundTo(smallestRec.targetInputs.motorLoad - inputs.motorLoad, 1),
        lubrication: roundTo(smallestRec.targetInputs.lubrication - inputs.lubrication, 1),
        operatingSpeed: roundTo(
          smallestRec.targetInputs.operatingSpeed - inputs.operatingSpeed,
          0
        ),
        pressure: roundTo(smallestRec.targetInputs.pressure - inputs.pressure, 2),
      },
    });
  };

  const steps: DemoStep[] = [
    {
      id: 'welcome',
      title: '1. Welcome to CausalTwin',
      section: 'overview',
      summary: `CausalTwin demonstrates causal intelligence for ${MACHINE_NAME} — helping engineers trace why a system is failing and test interventions before acting.`,
      highlightDetail: 'All metrics run on a transparent deterministic causal model (Demo Mode).',
    },
    {
      id: 'dashboard',
      title: '2. Explore the Dashboard',
      section: 'overview',
      summary: `The Overview tracks Machine Health (${latest.machineHealth.toFixed(
        1
      )}%), Failure Probability (${latest.failureRisk.toFixed(
        1
      )}%), and live trend charts for Temperature, Vibration, Pressure, and Risk.`,
      highlightDetail: `Current Condition: ${latest.condition} · Temp ${latest.temperature.toFixed(1)} °C`,
    },
    {
      id: 'overheating',
      title: '3. Load Machine Overheating Scenario',
      section: 'overview',
      summary:
        'Load the Machine Overheating preset (65% cooling efficiency, 85% motor load) to observe thermal failure buildup.',
      highlightDetail: 'Click "Load Overheating" below or proceed to inspect the elevated risk.',
      actionLabel: 'Load Overheating',
      onAction: () => onSelectScenario('overheating'),
    },
    {
      id: 'failure-prob',
      title: '4. Observe Failure Probability',
      section: 'data-monitor',
      summary: `In the Data Monitor, all 7 simulated sensor channels and anomaly detectors highlight threshold violations in real time.`,
      highlightDetail: `Failure Risk: ${latest.failureRisk.toFixed(1)}% · Temp ${latest.temperature.toFixed(
        1
      )} °C · Cooling ${latest.coolingEfficiency.toFixed(1)}%`,
    },
    {
      id: 'causal-graph',
      title: '5. Open the Causal Graph',
      section: 'causal-explorer',
      summary:
        'The Causal Explorer visualizes the 8-node directed hypothesis graph connecting Cooling Efficiency, Motor Load, Lubrication, Speed, and Pressure to Failure Risk.',
      highlightDetail: 'Use zoom, pan, and pathway filters to focus on thermal or mechanical drivers.',
    },
    {
      id: 'causal-pathways',
      title: '6. Explore the Causal Pathways',
      section: 'causal-explorer',
      summary: `Click any node in the graph to highlight upstream causes, downstream impacts, and exact failure pathways.`,
      highlightDetail: `Primary pathway: ${evalResult.topDriver.causalPath}`,
    },
    {
      id: 'what-if',
      title: '7. Open the What-If Simulator',
      section: 'what-if',
      summary:
        'Test counterfactual interventions using interactive sliders and numeric inputs before applying changes.',
      highlightDetail: 'Adjust Cooling Efficiency, Motor Load, Lubrication, Speed, or Pressure.',
    },
    {
      id: 'test-intervention',
      title: '8. Test an Intervention',
      section: 'what-if',
      summary:
        'Watch Temperature, Vibration, Machine Health, and Failure Risk recalculate immediately in the Before vs. After charts.',
      highlightDetail: 'Every slider change runs the same deterministic causal equations.',
    },
    {
      id: 'compare-interventions',
      title: '9. Compare Interventions',
      section: 'what-if',
      summary:
        'The Intervention Comparison Matrix contrasts Cooling Efficiency (+10%), Motor Load (-12%), and Lubrication (+10%) across effort and risk reduction.',
      highlightDetail: 'Compare risk reduction, effort level, and confidence side-by-side.',
    },
    {
      id: 'ai-rec',
      title: '10. View AI Recommendation',
      section: 'recommendations',
      summary:
        'The recommendation engine evaluates all candidate interventions and identifies the smallest effective action.',
      highlightDetail: smallestRec
        ? `Smallest effective: ${smallestRec.title} (${smallestRec.magnitudeLabel})`
        : 'Evaluating candidates...',
    },
    {
      id: 'explanation',
      title: '11. Review the Explanation',
      section: 'recommendations',
      summary: smallestRec
        ? `${smallestRec.rationale} (Estimated reduction: -${smallestRec.riskReductionPts.toFixed(
            1
          )} pts, ${smallestRec.confidencePercent}% illustrative confidence).`
        : 'Inspect rationale, affected paths, and model confidence.',
      highlightDetail: 'Apply the recommended fix to see live improvement across all views.',
      actionLabel: 'Apply Recommended Fix',
      onAction: handleApplySmallest,
    },
    {
      id: 'reports',
      title: '12. Explore Reports & Audit',
      section: 'reports',
      summary:
        'Review the complete diagnostic summary, intervention audit trail, and export CSV or PDF reports.',
      highlightDetail: 'Tour complete — feel free to explore Digital Twin or the AI Assistant.',
    },
  ];

  if (!isOpen) return null;

  const currentStep = steps[stepIndex] ?? steps[0];

  const handleStepTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, nextIdx));
    onChangeStep(clamped);
    onNavigate(steps[clamped].section);
  };

  return (
    <aside
      aria-label="Guided Demo Mode"
      className="fixed bottom-5 left-5 z-40 w-[calc(100vw-2.5rem)] max-w-md rounded-2xl bg-[#0A1328]/95 backdrop-blur-xl border border-cyan-500/45 shadow-2xl shadow-black/75 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
          <Compass className="w-4 h-4 text-cyan-400" />
          <span>
            Guided Demo · Step {stepIndex + 1} of {steps.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-slate-800/80 transition-colors"
        >
          <span>Exit Demo</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 12-Step Progress Strip */}
      <div className="grid grid-cols-12 gap-1">
        {steps.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => handleStepTo(idx)}
            aria-label={`Jump to ${s.title}`}
            className={`h-1.5 rounded-full transition-colors ${
              idx <= stepIndex ? 'bg-cyan-400' : 'bg-slate-800 hover:bg-slate-700'
            }`}
          />
        ))}
      </div>

      <div className="space-y-1.5">
        <h3 className="text-sm font-semibold text-white">{currentStep.title}</h3>
        <p className="text-xs text-slate-300 leading-relaxed">{currentStep.summary}</p>
        <div className="rounded-lg bg-slate-900/80 border border-slate-800 px-3 py-2 text-[11px] font-mono text-cyan-200">
          {currentStep.highlightDetail}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStepTo(stepIndex - 1)}
            disabled={stepIndex === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
          >
            Skip
          </button>
        </div>

        <div className="flex items-center gap-2">
          {currentStep.actionLabel && currentStep.onAction && (
            <button
              type="button"
              onClick={currentStep.onAction}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 text-[#060B18] hover:bg-emerald-400 transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{currentStep.actionLabel}</span>
            </button>
          )}

          {stepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => handleStepTo(stepIndex + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Exit Demo</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
