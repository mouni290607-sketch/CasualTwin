import {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  GitBranch,
  Info,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  MODEL_DETAILS_DOCS,
  PARAMETER_BOUNDS,
  evaluateCausalModel,
} from '../simulation/causalEngine';
import { MACHINE_NAME, getSensorStatus } from '../simulation/pumpEngine';
import {
  CausalInputs,
  NavSectionId,
  SensorStatus,
  TelemetryPoint,
} from '../types/telemetry';
import { SensorStatusIndicator } from './StatusBadge';

type CausalNodeId =
  | 'coolingEfficiency'
  | 'motorLoad'
  | 'lubrication'
  | 'operatingSpeed'
  | 'pressure'
  | 'temperature'
  | 'vibration'
  | 'failureRisk';

type GraphFilterMode = 'all' | 'thermal' | 'mechanical' | 'critical';

interface CausalNodeData extends Record<string, unknown> {
  nodeId: CausalNodeId;
  label: string;
  valueText: string;
  unit: string;
  status: SensorStatus;
  tier: 'driver' | 'intermediate' | 'outcome';
  isSelected: boolean;
  isUpstream: boolean;
  isDownstream: boolean;
  isDimmed: boolean;
  stressRatio: number;
}

interface NodeMeta {
  label: string;
  description: string;
  tier: 'driver' | 'intermediate' | 'outcome';
  roleNote: string;
  interventionHint: string;
}

const NODE_META: Record<CausalNodeId, NodeMeta> = {
  coolingEfficiency: {
    label: 'Cooling Efficiency',
    description:
      'Measures secondary coolant loop heat-rejection effectiveness. Lower efficiency causes thermal energy to accumulate in the pump stator and bearing housing.',
    tier: 'driver',
    roleNote: 'Primary thermal mitigation driver',
    interventionHint: 'Increase secondary coolant flow or flush heat exchanger (+10% cooling eff.).',
  },
  motorLoad: {
    label: 'Motor Load',
    description:
      'Percentage of rated electrical and shaft torque demand. High load increases resistive heating, radial bearing forces, and direct electromagnetic stress.',
    tier: 'driver',
    roleNote: 'Multi-path driver affecting temperature, vibration, and risk',
    interventionHint: 'Throttle pump throughput demand (-12% motor load) to relieve multi-path stress.',
  },
  lubrication: {
    label: 'Lubrication',
    description:
      'Oil film integrity and viscosity stability inside drive-end bearings. Degradation increases boundary friction and high-frequency mechanical vibration.',
    tier: 'driver',
    roleNote: 'Primary mechanical damping factor',
    interventionHint: 'Replenish synthetic bearing oil / inspect filter (+10% lubrication).',
  },
  operatingSpeed: {
    label: 'Operating Speed',
    description:
      'Rotational velocity of the pump shaft in RPM. Higher speeds amplify centrifugal imbalance, harmonic vibration, and frictional heat.',
    tier: 'driver',
    roleNote: 'Rotational excitation & friction driver',
    interventionHint: 'Trim VFD setpoint by -40 RPM to lower synchronous vibration harmonics.',
  },
  pressure: {
    label: 'Pressure',
    description:
      'Discharge manifold hydraulic pressure in bar. Sustained over-pressure or cavitation-induced under-pressure directly stresses seals and casing.',
    tier: 'driver',
    roleNote: 'Direct hydraulic stress driver',
    interventionHint: 'Balance discharge bypass valve toward 14.8–15.2 bar nominal pressure.',
  },
  temperature: {
    label: 'Machine Temperature',
    description:
      'Stator and bearing housing temperature (°C). Driven upward by motor load, ambient temperature, operating speed, and cooling deficits.',
    tier: 'intermediate',
    roleNote: 'Intermediate thermal state node',
    interventionHint: 'Target upstream Cooling Efficiency (+10%) or Motor Load (-12%) in What-If Simulator.',
  },
  vibration: {
    label: 'Vibration',
    description:
      'Drive-end radial RMS velocity (mm/s). Amplified by motor load, rotational speed, and lubrication film loss; major precursor to mechanical failure.',
    tier: 'intermediate',
    roleNote: 'Intermediate mechanical state node',
    interventionHint: 'Improve Lubrication (+10%) or trim Operating Speed (-40 RPM).',
  },
  failureRisk: {
    label: 'Failure Risk',
    description:
      'Composite simulated failure probability (%) aggregated from temperature, vibration, discharge pressure, and motor load stress.',
    tier: 'outcome',
    roleNote: 'Terminal risk outcome node',
    interventionHint: 'Open AI Recommendations to apply the smallest effective intervention.',
  },
};

interface CausalEdgeSpec {
  id: string;
  source: CausalNodeId;
  target: CausalNodeId;
  pathway: 'thermal' | 'mechanical' | 'direct';
  relationship: string;
}

const CAUSAL_EDGES: CausalEdgeSpec[] = [
  {
    id: 'e-cool-temp',
    source: 'coolingEfficiency',
    target: 'temperature',
    pathway: 'thermal',
    relationship: 'Reduced cooling efficiency retains excess thermal energy, raising machine temperature.',
  },
  {
    id: 'e-load-temp',
    source: 'motorLoad',
    target: 'temperature',
    pathway: 'thermal',
    relationship: 'Higher motor load increases copper and core losses, elevating housing temperature.',
  },
  {
    id: 'e-lube-vib',
    source: 'lubrication',
    target: 'vibration',
    pathway: 'mechanical',
    relationship: 'Lower lubrication film integrity increases bearing friction and RMS vibration.',
  },
  {
    id: 'e-load-vib',
    source: 'motorLoad',
    target: 'vibration',
    pathway: 'mechanical',
    relationship: 'Higher shaft torque demand amplifies radial bearing load and harmonic vibration.',
  },
  {
    id: 'e-speed-vib',
    source: 'operatingSpeed',
    target: 'vibration',
    pathway: 'mechanical',
    relationship: 'Increased rotational speed magnifies centrifugal imbalance and synchronous vibration.',
  },
  {
    id: 'e-temp-risk',
    source: 'temperature',
    target: 'failureRisk',
    pathway: 'thermal',
    relationship: 'Elevated operating temperature accelerates thermal fatigue and seal wear.',
  },
  {
    id: 'e-vib-risk',
    source: 'vibration',
    target: 'failureRisk',
    pathway: 'mechanical',
    relationship: 'High radial vibration is the leading mechanical precursor to bearing failure.',
  },
  {
    id: 'e-press-risk',
    source: 'pressure',
    target: 'failureRisk',
    pathway: 'direct',
    relationship: 'Discharge pressure outside nominal range stresses mechanical seals and impeller.',
  },
  {
    id: 'e-load-risk',
    source: 'motorLoad',
    target: 'failureRisk',
    pathway: 'direct',
    relationship: 'Sustained overload imposes direct electrical and structural fatigue risk.',
  },
];

const NODE_POSITIONS: Record<CausalNodeId, { x: number; y: number }> = {
  coolingEfficiency: { x: 40, y: 30 },
  motorLoad: { x: 40, y: 155 },
  lubrication: { x: 40, y: 280 },
  operatingSpeed: { x: 40, y: 405 },
  pressure: { x: 40, y: 530 },
  temperature: { x: 380, y: 120 },
  vibration: { x: 380, y: 335 },
  failureRisk: { x: 720, y: 255 },
};

function CausalNodeCard({ data }: NodeProps<Node<CausalNodeData>>) {
  const statusRing =
    data.status === 'Critical'
      ? 'border-rose-500/70 shadow-[0_0_24px_rgba(244,63,94,0.18)]'
      : data.status === 'Warning'
        ? 'border-amber-500/65 shadow-[0_0_20px_rgba(245,158,11,0.14)]'
        : 'border-slate-700/90';

  const highlightRing = data.isSelected
    ? 'ring-2 ring-cyan-400 border-cyan-400 shadow-[0_0_28px_rgba(34,211,238,0.28)]'
    : data.isDownstream
      ? 'ring-1 ring-amber-400/70 border-amber-400/70'
      : data.isUpstream
        ? 'ring-1 ring-cyan-400/60 border-cyan-400/60'
        : statusRing;

  const roleTag = data.isSelected
    ? 'Selected'
    : data.isDownstream
      ? 'Downstream Impact'
      : data.isUpstream
        ? 'Upstream Cause'
        : data.tier === 'outcome'
          ? 'Target Risk'
          : data.tier === 'intermediate'
            ? 'State Node'
            : 'Driver';

  const barColor =
    data.status === 'Critical'
      ? 'bg-rose-400'
      : data.status === 'Warning'
        ? 'bg-amber-400'
        : 'bg-cyan-400';

  return (
    <div
      className={`w-[224px] rounded-xl bg-[#0B1428]/95 backdrop-blur-md border px-3.5 py-3 transition-all duration-150 ${highlightRing} ${
        data.isDimmed ? 'opacity-30' : 'opacity-100'
      }`}
    >
      {data.tier !== 'driver' && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-2.5 !h-2.5 !bg-cyan-400 !border-2 !border-[#060B18]"
        />
      )}

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span
          className={`font-mono ${
            data.isSelected
              ? 'text-cyan-300'
              : data.isDownstream
                ? 'text-amber-300'
                : data.isUpstream
                  ? 'text-cyan-300'
                  : 'text-slate-400'
          }`}
        >
          {roleTag}
        </span>
        <SensorStatusIndicator status={data.status} />
      </div>

      <div className="mt-1.5 text-sm font-semibold text-white truncate">{data.label}</div>

      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <div className="font-mono tabular-nums">
          <span className="text-lg font-semibold text-slate-100">{data.valueText}</span>
          <span className="ml-1 text-[11px] text-slate-400">{data.unit}</span>
        </div>
      </div>

      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-200 ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(8, Math.round(data.stressRatio * 100)))}%` }}
        />
      </div>

      {data.tier !== 'outcome' && (
        <Handle
          type="source"
          position={Position.Right}
          className="!w-2.5 !h-2.5 !bg-cyan-400 !border-2 !border-[#060B18]"
        />
      )}
    </div>
  );
}

const NODE_TYPES = {
  causalNode: CausalNodeCard,
};

function getDownstreamNodes(startId: CausalNodeId): Set<CausalNodeId> {
  const visited = new Set<CausalNodeId>();
  const queue: CausalNodeId[] = [startId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of CAUSAL_EDGES) {
      if (edge.source === current && !visited.has(edge.target)) {
        visited.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return visited;
}

function getUpstreamNodes(startId: CausalNodeId): Set<CausalNodeId> {
  const visited = new Set<CausalNodeId>();
  const queue: CausalNodeId[] = [startId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of CAUSAL_EDGES) {
      if (edge.target === current && !visited.has(edge.source)) {
        visited.add(edge.source);
        queue.push(edge.source);
      }
    }
  }
  return visited;
}

function getPathsToFailure(startId: CausalNodeId): string[] {
  if (startId === 'failureRisk') {
    return [
      'Machine Temperature → Failure Risk',
      'Vibration → Failure Risk',
      'Pressure → Failure Risk',
      'Motor Load → Failure Risk',
    ];
  }
  const paths: string[] = [];
  function dfs(current: CausalNodeId, trail: string[]) {
    if (current === 'failureRisk') {
      paths.push(trail.join(' → '));
      return;
    }
    for (const edge of CAUSAL_EDGES) {
      if (edge.source === current) {
        dfs(edge.target, [...trail, NODE_META[edge.target].label]);
      }
    }
  }
  dfs(startId, [NODE_META[startId].label]);
  return paths;
}

interface CausalExplorerPageProps {
  latest: TelemetryPoint;
  onNavigate?: (section: NavSectionId) => void;
}

export function CausalExplorerPage({ latest, onNavigate }: CausalExplorerPageProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<CausalNodeId>('motorLoad');
  const [filterMode, setFilterMode] = useState<GraphFilterMode>('all');
  const [showModelDetails, setShowModelDetails] = useState(false);
  const [probeMode, setProbeMode] = useState(false);
  const [probeInputs, setProbeInputs] = useState<CausalInputs>({
    coolingEfficiency: latest.coolingEfficiency,
    motorLoad: latest.motorLoad,
    lubrication: latest.lubrication,
    operatingSpeed: latest.operatingSpeed,
    pressure: latest.pressure,
    ambientTemperature: latest.ambientTemperature,
  });

  const flowInstanceRef = useRef<ReactFlowInstance<Node<CausalNodeData>, Edge> | null>(null);

  const activeInputs: CausalInputs = probeMode
    ? probeInputs
    : {
        coolingEfficiency: latest.coolingEfficiency,
        motorLoad: latest.motorLoad,
        lubrication: latest.lubrication,
        operatingSpeed: latest.operatingSpeed,
        pressure: latest.pressure,
        ambientTemperature: latest.ambientTemperature,
      };

  const evaluation = useMemo(() => evaluateCausalModel(activeInputs), [activeInputs]);

  const upstreamSet = useMemo(() => getUpstreamNodes(selectedNodeId), [selectedNodeId]);
  const downstreamSet = useMemo(() => getDownstreamNodes(selectedNodeId), [selectedNodeId]);
  const causalPaths = useMemo(() => getPathsToFailure(selectedNodeId), [selectedNodeId]);

  const handleEnterProbeAndChange = (
    key: keyof Omit<CausalInputs, 'ambientTemperature'>,
    value: number
  ) => {
    const base = probeMode ? probeInputs : activeInputs;
    setProbeMode(true);
    setProbeInputs({ ...base, [key]: value });
    setSelectedNodeId(key);
  };

  const handleSyncLive = () => {
    setProbeMode(false);
    setProbeInputs({
      coolingEfficiency: latest.coolingEfficiency,
      motorLoad: latest.motorLoad,
      lubrication: latest.lubrication,
      operatingSpeed: latest.operatingSpeed,
      pressure: latest.pressure,
      ambientTemperature: latest.ambientTemperature,
    });
  };

  const handleResetGraph = () => {
    setFilterMode('all');
    setSelectedNodeId('motorLoad');
    handleSyncLive();
    flowInstanceRef.current?.fitView({ padding: 0.16, duration: 250 });
  };

  const nodeValueMap: Record<
    CausalNodeId,
    { valueText: string; unit: string; status: SensorStatus; stressRatio: number }
  > = {
    coolingEfficiency: {
      valueText: evaluation.inputs.coolingEfficiency.toFixed(1),
      unit: '%',
      status: getSensorStatus('coolingEfficiency', evaluation.inputs.coolingEfficiency),
      stressRatio: evaluation.normalized.coolingDeficit,
    },
    motorLoad: {
      valueText: evaluation.inputs.motorLoad.toFixed(1),
      unit: '%',
      status: getSensorStatus('motorLoad', evaluation.inputs.motorLoad),
      stressRatio: evaluation.normalized.loadStress,
    },
    lubrication: {
      valueText: evaluation.inputs.lubrication.toFixed(1),
      unit: '%',
      status: getSensorStatus('lubrication', evaluation.inputs.lubrication),
      stressRatio: evaluation.normalized.lubeDeficit,
    },
    operatingSpeed: {
      valueText: evaluation.inputs.operatingSpeed.toFixed(0),
      unit: 'RPM',
      status: getSensorStatus('operatingSpeed', evaluation.inputs.operatingSpeed),
      stressRatio: evaluation.normalized.speedStress,
    },
    pressure: {
      valueText: evaluation.inputs.pressure.toFixed(2),
      unit: 'bar',
      status: getSensorStatus('pressure', evaluation.inputs.pressure),
      stressRatio: evaluation.normalized.pressureStress,
    },
    temperature: {
      valueText: evaluation.temperature.toFixed(1),
      unit: '°C',
      status: getSensorStatus('temperature', evaluation.temperature),
      stressRatio: evaluation.normalized.tempStress,
    },
    vibration: {
      valueText: evaluation.vibration.toFixed(2),
      unit: 'mm/s',
      status: getSensorStatus('vibration', evaluation.vibration),
      stressRatio: evaluation.normalized.vibrationStress,
    },
    failureRisk: {
      valueText: evaluation.failureRisk.toFixed(1),
      unit: '%',
      status:
        evaluation.failureRisk >= 50
          ? 'Critical'
          : evaluation.failureRisk >= 28
            ? 'Warning'
            : 'Nominal',
      stressRatio: evaluation.failureRisk / 100,
    },
  };

  const thermalFilterSet = new Set<CausalNodeId>([
    'coolingEfficiency',
    'motorLoad',
    'temperature',
    'failureRisk',
  ]);
  const mechanicalFilterSet = new Set<CausalNodeId>([
    'lubrication',
    'motorLoad',
    'operatingSpeed',
    'vibration',
    'failureRisk',
  ]);

  const nodes: Node<CausalNodeData>[] = (Object.keys(NODE_META) as CausalNodeId[]).map(
    (nodeId) => {
      const meta = NODE_META[nodeId];
      const val = nodeValueMap[nodeId];
      const isSelected = selectedNodeId === nodeId;
      const isUpstream = upstreamSet.has(nodeId);
      const isDownstream = downstreamSet.has(nodeId);
      const isConnected = isSelected || isUpstream || isDownstream;

      let passesFilter = true;
      if (filterMode === 'thermal') passesFilter = thermalFilterSet.has(nodeId);
      if (filterMode === 'mechanical') passesFilter = mechanicalFilterSet.has(nodeId);
      if (filterMode === 'critical')
        passesFilter = val.status !== 'Nominal' || nodeId === 'failureRisk';

      return {
        id: nodeId,
        type: 'causalNode',
        position: NODE_POSITIONS[nodeId],
        data: {
          nodeId,
          label: meta.label,
          valueText: val.valueText,
          unit: val.unit,
          status: val.status,
          tier: meta.tier,
          isSelected,
          isUpstream,
          isDownstream,
          isDimmed: !isConnected || !passesFilter,
          stressRatio: val.stressRatio,
        },
      };
    }
  );

  const edges: Edge[] = CAUSAL_EDGES.map((spec) => {
    const isDirectlyConnected =
      spec.source === selectedNodeId || spec.target === selectedNodeId;
    const isOnDownstreamChain =
      (spec.source === selectedNodeId || downstreamSet.has(spec.source)) &&
      downstreamSet.has(spec.target);
    const isOnUpstreamChain =
      upstreamSet.has(spec.source) &&
      (spec.target === selectedNodeId || upstreamSet.has(spec.target));

    let passesFilter = true;
    if (filterMode === 'thermal') passesFilter = spec.pathway === 'thermal';
    if (filterMode === 'mechanical') passesFilter = spec.pathway === 'mechanical';
    if (filterMode === 'critical') {
      passesFilter =
        nodeValueMap[spec.source].status !== 'Nominal' ||
        nodeValueMap[spec.target].status !== 'Nominal';
    }

    const highlighted =
      passesFilter && (isDirectlyConnected || isOnDownstreamChain || isOnUpstreamChain);
    const strokeColor = isOnDownstreamChain
      ? '#F59E0B'
      : highlighted
        ? '#22D3EE'
        : '#334155';

    return {
      id: spec.id,
      source: spec.source,
      target: spec.target,
      type: 'smoothstep',
      animated: highlighted,
      style: {
        stroke: strokeColor,
        strokeWidth: highlighted ? 2.4 : 1.4,
        opacity: highlighted ? 1 : 0.25,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: 18,
        height: 18,
      },
    };
  });

  const selectedMeta = NODE_META[selectedNodeId];
  const selectedVal = nodeValueMap[selectedNodeId];
  const relatedEdges = CAUSAL_EDGES.filter(
    (e) => e.source === selectedNodeId || e.target === selectedNodeId
  );

  return (
    <div className="space-y-6">
      {/* Header + Hypothesis Disclaimer */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Causal Explorer
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Interactive causal hypothesis graph and transparent risk attribution for{' '}
              {MACHINE_NAME}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModelDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-500/40 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span>{showModelDetails ? 'Hide Model Details' : 'Model Details'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetGraph}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900/90 text-slate-200 border border-slate-700 hover:border-cyan-500/40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Graph</span>
            </button>

            {probeMode && (
              <button
                type="button"
                onClick={handleSyncLive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync to Live Stream</span>
              </button>
            )}
          </div>
        </div>

        {/* Simulated Causal Hypothesis Disclaimer */}
        <div className="flex items-start gap-3 rounded-xl bg-amber-500/8 border border-amber-500/25 px-4 py-3 text-xs text-amber-200/90">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong className="font-semibold text-amber-200">
              Simulated Causal Hypothesis Model:
            </strong>{' '}
            Directed links and risk weights illustrate structural hypotheses for demonstration, not
            scientifically validated causal relationships.
          </div>
        </div>

        {/* Collapsible Model Details Section */}
        {showModelDetails && (
          <div className="rounded-xl bg-[#0B1428]/90 border border-cyan-500/30 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="text-sm font-semibold text-white">
                Model Details — Deterministic Causal Equations &amp; Assumptions
              </h2>
              <span className="text-[11px] font-mono text-cyan-300">
                Illustrative Structural Model
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {MODEL_DETAILS_DOCS.map((doc) => (
                <div
                  key={doc.title}
                  className="rounded-lg bg-slate-900/75 border border-slate-800 p-3.5 space-y-1.5"
                >
                  <div className="font-semibold text-cyan-300">{doc.title}</div>
                  <div className="font-mono text-[11px] text-slate-200 bg-slate-950/80 rounded p-2 overflow-x-auto">
                    {doc.formula}
                  </div>
                  <p className="text-slate-400 leading-relaxed">{doc.note}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="rounded-xl bg-[#0B1326]/90 backdrop-blur-md border border-slate-800/90 overflow-hidden">
            {/* Toolbar: Filter + Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/80 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <GitBranch className="w-4 h-4 text-cyan-400 mr-1" />
                {(
                  [
                    { id: 'all', label: 'All Paths' },
                    { id: 'thermal', label: 'Thermal Path' },
                    { id: 'mechanical', label: 'Mechanical Path' },
                    { id: 'critical', label: 'Active Alerts' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      filterMode === f.id
                        ? 'bg-cyan-500 text-[#060B18] font-semibold'
                        : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Graph Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Upstream Cause
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Downstream Impact
                </span>
              </div>
            </div>

            <div className="h-[560px] w-full bg-[#060B18]">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={NODE_TYPES}
                onInit={(instance) => {
                  flowInstanceRef.current = instance;
                }}
                onNodeClick={(_, node) => setSelectedNodeId(node.id as CausalNodeId)}
                fitView
                fitViewOptions={{ padding: 0.16 }}
                minZoom={0.45}
                maxZoom={1.7}
                nodesDraggable={false}
                nodesConnectable={false}
                proOptions={{ hideAttribution: true }}
              >
                <Background color="#1E293B" gap={28} size={1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          </div>

          {/* Interactive Sensor Probe Controls */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Interactive Sensor Probe (Test Downstream Propagation)
                </h2>
              </div>
              <span className="text-xs text-slate-400">
                {probeMode ? 'Probe Mode Active' : 'Synced to Live Telemetry'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(Object.keys(PARAMETER_BOUNDS) as Array<keyof Omit<CausalInputs, 'ambientTemperature'>>).map(
                (key) => {
                  const bound = PARAMETER_BOUNDS[key];
                  const val = activeInputs[key];
                  return (
                    <label
                      key={key}
                      className={`block rounded-lg border p-3 transition-colors cursor-pointer ${
                        selectedNodeId === key
                          ? 'bg-cyan-500/10 border-cyan-500/40'
                          : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-medium text-slate-200">{bound.label}</span>
                        <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                          {key === 'pressure'
                            ? val.toFixed(2)
                            : key === 'operatingSpeed'
                              ? val.toFixed(0)
                              : val.toFixed(1)}{' '}
                          {bound.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={bound.min}
                        max={bound.max}
                        step={bound.step}
                        value={val}
                        onChange={(e) => handleEnterProbeAndChange(key, Number(e.target.value))}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </label>
                  );
                }
              )}
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Node Inspector + Risk Attribution */}
        <aside className="xl:col-span-4 space-y-5">
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
              <div>
                <div className="text-xs font-mono text-cyan-400">Selected Causal Node</div>
                <h2 className="text-lg font-semibold text-white mt-0.5">{selectedMeta.label}</h2>
                <div className="text-xs text-slate-400 mt-0.5">{selectedMeta.roleNote}</div>
              </div>
              <SensorStatusIndicator status={selectedVal.status} />
            </div>

            <div className="flex items-baseline justify-between rounded-lg bg-slate-900/70 border border-slate-800/80 px-3.5 py-2.5">
              <span className="text-xs text-slate-400">Current Value</span>
              <span className="text-xl font-mono font-semibold tabular-nums text-white">
                {selectedVal.valueText}{' '}
                <span className="text-xs text-slate-400 font-normal">{selectedVal.unit}</span>
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedMeta.description}</p>

            {/* Hypothesized Downstream Impact */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Hypothesized Downstream Impact
              </h3>
              {downstreamSet.size === 0 ? (
                <p className="text-xs text-slate-400">
                  Terminal outcome node — aggregates upstream thermal, mechanical, and pressure
                  stress.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {Array.from(downstreamSet).map((dn) => (
                    <button
                      key={dn}
                      type="button"
                      onClick={() => setSelectedNodeId(dn)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/30 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors"
                    >
                      <ArrowRight className="w-3 h-3 text-amber-400" />
                      <span>{NODE_META[dn].label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Related Intervention Options */}
            <div className="rounded-lg bg-cyan-500/8 border border-cyan-500/25 p-3 space-y-2 text-xs">
              <div className="font-semibold text-cyan-200">Related Intervention Option</div>
              <p className="text-slate-300 leading-relaxed">{selectedMeta.interventionHint}</p>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('what-if')}
                  className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  Open in What-If Simulator →
                </button>
              )}
            </div>

            {/* Cause-and-Effect Paths */}
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Cause-and-Effect Paths
              </h3>
              <ul className="space-y-1.5">
                {causalPaths.map((p) => (
                  <li
                    key={p}
                    className="text-xs font-mono text-cyan-200/90 bg-slate-900/65 border border-slate-800/80 rounded-md px-2.5 py-1.5"
                  >
                    {p}
                  </li>
                ))}
              </ul>
            </div>

            {/* Direct Causal Links */}
            <div className="space-y-2 pt-2 border-t border-slate-800/80">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Connected Variables
              </h3>
              <div className="space-y-2">
                {relatedEdges.map((edge) => (
                  <div
                    key={edge.id}
                    className="rounded-lg bg-slate-900/60 border border-slate-800/80 p-2.5 text-xs space-y-1"
                  >
                    <div className="font-mono text-[11px] text-cyan-300">
                      {NODE_META[edge.source].label} → {NODE_META[edge.target].label}
                    </div>
                    <p className="text-slate-400 leading-relaxed">{edge.relationship}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Model Risk Explanation Panel */}
          <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800/80">
              <div>
                <h2 className="text-base font-semibold text-white">Risk Attribution Summary</h2>
                <p className="text-xs text-slate-400 mt-0.5">Deterministic causal decomposition</p>
              </div>
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  evaluation.failureRisk >= 50
                    ? 'text-rose-400'
                    : evaluation.failureRisk >= 28
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400">Current Estimated Risk</div>
                <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-white">
                  {evaluation.failureRisk.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-3">
                <div className="text-[11px] text-slate-400">Derived Machine Health</div>
                <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-cyan-300">
                  {evaluation.machineHealth.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Most Influential Factors
              </h3>
              <div className="space-y-2.5">
                {evaluation.contributions.map((factor) => (
                  <div key={factor.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{factor.label}</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        +{factor.riskPoints.toFixed(1)} pts ({factor.sharePercent.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-cyan-400 transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, factor.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-slate-100">Why the Model Estimated This Risk</div>
              <p className="text-slate-300 leading-relaxed">
                {evaluation.topDriver.explanation} Primary causal path:{' '}
                <span className="font-mono text-cyan-300">{evaluation.topDriver.causalPath}</span>.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
