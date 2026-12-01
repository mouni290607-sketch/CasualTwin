export type NavSectionId =
  | 'overview'
  | 'digital-twin'
  | 'causal-explorer'
  | 'what-if'
  | 'recommendations'
  | 'data-monitor'
  | 'reports'
  | 'settings';

export type SeverityLevel = 'Critical' | 'Warning' | 'Info';

export type SensorStatus = 'Nominal' | 'Warning' | 'Critical';

export type MachineCondition = 'Healthy' | 'Warning' | 'Critical';

export type SensorKey =
  | 'temperature'
  | 'vibration'
  | 'motorLoad'
  | 'pressure'
  | 'lubrication'
  | 'coolingEfficiency'
  | 'operatingSpeed';

export type ScenarioId =
  | 'overheating'
  | 'excessive-vibration'
  | 'motor-overload'
  | 'pressure-instability'
  | 'healthy';

export interface CausalInputs {
  coolingEfficiency: number; // %
  motorLoad: number; // %
  lubrication: number; // %
  operatingSpeed: number; // RPM
  pressure: number; // bar
  ambientTemperature?: number; // °C (defaults to 24.0)
}

export interface CausalFactorContribution {
  key: 'temperature' | 'vibration' | 'pressure' | 'motorLoad';
  label: string;
  riskPoints: number;
  sharePercent: number;
  causalPath: string;
  explanation: string;
}

export interface CausalEvaluation {
  inputs: Required<CausalInputs>;
  temperature: number;
  vibration: number;
  failureRisk: number;
  machineHealth: number;
  condition: MachineCondition;
  normalized: {
    loadStress: number;
    coolingDeficit: number;
    speedStress: number;
    lubeDeficit: number;
    pressureStress: number;
    tempStress: number;
    vibrationStress: number;
  };
  contributions: CausalFactorContribution[];
  topDriver: CausalFactorContribution;
}

export interface InterventionComparisonItem {
  id: string;
  name: string;
  targetParam: keyof Omit<CausalInputs, 'ambientTemperature'>;
  magnitudeLabel: string;
  effortLevel: 'Low' | 'Medium' | 'High';
  confidencePercent: number;
  initialRisk: number;
  predictedRisk: number;
  riskReductionPts: number;
  improvementPercent: number;
  resultingTemperature: number;
  resultingVibration: number;
  resultingHealth: number;
  targetInputs: Required<CausalInputs>;
  affectedPaths: string[];
}

export interface DeterministicRecommendation {
  id: string;
  rank: number;
  title: string;
  targetParamLabel: string;
  magnitudeLabel: string;
  effortLevel: 'Low' | 'Medium' | 'High';
  isSmallestEffective: boolean;
  initialRisk: number;
  predictedRisk: number;
  riskReductionPts: number;
  improvementPercent: number;
  confidencePercent: number;
  confidenceLabel: 'High' | 'Moderate' | 'Calibrated';
  confidenceBasis: string;
  rationale: string;
  affectedPaths: string[];
  targetInputs: Required<CausalInputs>;
}

export interface ActiveIntervention {
  id: string;
  label: string;
  deltas: Partial<CausalInputs>;
  baseTarget?: Partial<CausalInputs>;
}

export interface PresetScenario {
  id: ScenarioId;
  name: string;
  shortLabel: string;
  description: string;
  primaryPath: string;
  baseInputs: Required<CausalInputs>;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  scenario: string;
  action: string;
  parameterChanges: string;
  beforeRisk: number;
  afterRisk: number;
  explanation: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  provider: 'email' | 'google' | 'supabase';
}

export interface TelemetryPoint {
  tick: number;
  timeLabel: string;
  temperature: number; // °C
  vibration: number; // mm/s RMS
  motorLoad: number; // %
  pressure: number; // bar
  lubrication: number; // %
  coolingEfficiency: number; // %
  operatingSpeed: number; // RPM
  ambientTemperature: number; // °C
  machineHealth: number; // %
  failureRisk: number; // %
  condition: MachineCondition;
}

export interface SimulatedAlert {
  id: string;
  title: string;
  description: string;
  severity: SeverityLevel;
  sensorName: string;
  currentReading: string;
  threshold: string;
  timestampLabel: string;
}

export interface SensorMeta {
  key: SensorKey;
  label: string;
  unit: string;
  nominalRange: string;
  decimals: number;
  accentColor: string;
}
