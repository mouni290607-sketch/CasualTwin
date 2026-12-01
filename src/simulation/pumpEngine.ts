import {
  ActiveIntervention,
  CausalInputs,
  ScenarioId,
  SensorKey,
  SensorMeta,
  SensorStatus,
  SimulatedAlert,
  TelemetryPoint,
} from '../types/telemetry';
import {
  DEFAULT_AMBIENT_TEMP,
  PARAMETER_BOUNDS,
  clamp,
  evaluateCausalModel,
  roundTo,
} from './causalEngine';
import { getScenarioById } from './scenarios';

export const HISTORY_WINDOW_SIZE = 24;
export const BASE_OPERATING_HOURS = 14826.4;
export const LAST_MAINTENANCE_DATE = 'Nov 14, 2026';
export const MACHINE_NAME = 'Industrial Pump A-101';

export const SENSOR_METADATA: SensorMeta[] = [
  {
    key: 'temperature',
    label: 'Machine Temperature',
    unit: '°C',
    nominalRange: '60.0 – 76.0 °C',
    decimals: 1,
    accentColor: '#22D3EE',
  },
  {
    key: 'vibration',
    label: 'Vibration',
    unit: 'mm/s',
    nominalRange: '1.20 – 3.50 mm/s',
    decimals: 2,
    accentColor: '#38BDF8',
  },
  {
    key: 'motorLoad',
    label: 'Motor Load',
    unit: '%',
    nominalRange: '60.0 – 85.0 %',
    decimals: 1,
    accentColor: '#06B6D4',
  },
  {
    key: 'pressure',
    label: 'Discharge Pressure',
    unit: 'bar',
    nominalRange: '13.5 – 17.5 bar',
    decimals: 2,
    accentColor: '#818CF8',
  },
  {
    key: 'lubrication',
    label: 'Lubrication Condition',
    unit: '%',
    nominalRange: '82.0 – 98.0 %',
    decimals: 1,
    accentColor: '#34D399',
  },
  {
    key: 'coolingEfficiency',
    label: 'Cooling Efficiency',
    unit: '%',
    nominalRange: '84.0 – 96.0 %',
    decimals: 1,
    accentColor: '#2DD4BF',
  },
  {
    key: 'operatingSpeed',
    label: 'Operating Speed',
    unit: 'RPM',
    nominalRange: '1,420 – 1,510 RPM',
    decimals: 0,
    accentColor: '#60A5FA',
  },
];

export function formatTickTimeLabel(tick: number): string {
  const baseSeconds = 8 * 3600 + tick * 5;
  const normalized = ((baseSeconds % 86400) + 86400) % 86400;
  const hrs = Math.floor(normalized / 3600);
  const mins = Math.floor((normalized % 3600) / 60);
  const secs = normalized % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Deterministic telemetry generator driven by discrete `tick`,
 * active `scenarioId`, optional `intervention`, and optional `ambientTemp`.
 */
export function computeTelemetryAtTick(
  tick: number,
  intervention: ActiveIntervention | null = null,
  scenarioId: ScenarioId = 'overheating',
  ambientOverride?: number
): TelemetryPoint {
  const scenario = getScenarioById(scenarioId);
  const base = scenario.baseInputs;

  const phase = tick * 0.22;
  const waveA = Math.sin(phase);
  const waveB = Math.cos(phase * 1.6 + 0.5);

  // Small realistic cyclic oscillation centered around the active scenario's operating point
  const oscLoad = base.motorLoad + 2.4 * waveA + 0.9 * waveB;
  const oscCooling = base.coolingEfficiency - 1.8 * waveA + 0.7 * waveB;
  const oscLube = base.lubrication - 1.4 * waveA + 0.5 * waveB;
  const oscSpeed = base.operatingSpeed + 8.0 * waveB + 3.0 * waveA;
  const oscPressure = base.pressure + 0.32 * waveA + 0.14 * waveB;

  const deltas = intervention?.deltas ?? {};
  const targets = intervention?.baseTarget ?? {};

  const rawMotorLoad = targets.motorLoad ?? oscLoad;
  const rawCooling = targets.coolingEfficiency ?? oscCooling;
  const rawLube = targets.lubrication ?? oscLube;
  const rawSpeed = targets.operatingSpeed ?? oscSpeed;
  const rawPressure = targets.pressure ?? oscPressure;
  const rawAmbient =
    targets.ambientTemperature ??
    ambientOverride ??
    base.ambientTemperature ??
    DEFAULT_AMBIENT_TEMP;

  const inputs: CausalInputs = {
    motorLoad: roundTo(
      clamp(
        rawMotorLoad + (deltas.motorLoad ?? 0),
        PARAMETER_BOUNDS.motorLoad.min,
        PARAMETER_BOUNDS.motorLoad.max
      ),
      1
    ),
    coolingEfficiency: roundTo(
      clamp(
        rawCooling + (deltas.coolingEfficiency ?? 0),
        PARAMETER_BOUNDS.coolingEfficiency.min,
        PARAMETER_BOUNDS.coolingEfficiency.max
      ),
      1
    ),
    lubrication: roundTo(
      clamp(
        rawLube + (deltas.lubrication ?? 0),
        PARAMETER_BOUNDS.lubrication.min,
        PARAMETER_BOUNDS.lubrication.max
      ),
      1
    ),
    operatingSpeed: roundTo(
      clamp(
        rawSpeed + (deltas.operatingSpeed ?? 0),
        PARAMETER_BOUNDS.operatingSpeed.min,
        PARAMETER_BOUNDS.operatingSpeed.max
      ),
      0
    ),
    pressure: roundTo(
      clamp(
        rawPressure + (deltas.pressure ?? 0),
        PARAMETER_BOUNDS.pressure.min,
        PARAMETER_BOUNDS.pressure.max
      ),
      2
    ),
    ambientTemperature: roundTo(clamp(rawAmbient + (deltas.ambientTemperature ?? 0), 10, 45), 1),
  };

  const causal = evaluateCausalModel(inputs);

  return {
    tick,
    timeLabel: formatTickTimeLabel(tick),
    temperature: causal.temperature,
    vibration: causal.vibration,
    motorLoad: causal.inputs.motorLoad,
    pressure: causal.inputs.pressure,
    lubrication: causal.inputs.lubrication,
    coolingEfficiency: causal.inputs.coolingEfficiency,
    operatingSpeed: causal.inputs.operatingSpeed,
    ambientTemperature: causal.inputs.ambientTemperature,
    machineHealth: causal.machineHealth,
    failureRisk: causal.failureRisk,
    condition: causal.condition,
  };
}

export function buildInitialHistory(
  endTick = 0,
  intervention: ActiveIntervention | null = null,
  scenarioId: ScenarioId = 'overheating',
  ambientOverride?: number
): TelemetryPoint[] {
  const points: TelemetryPoint[] = [];
  for (let i = endTick - (HISTORY_WINDOW_SIZE - 1); i <= endTick; i += 1) {
    points.push(computeTelemetryAtTick(i, intervention, scenarioId, ambientOverride));
  }
  return points;
}

export function getOperatingHours(tick: number): number {
  return roundTo(BASE_OPERATING_HOURS + Math.max(0, tick) * 0.02, 2);
}

export function getSensorStatus(key: SensorKey, value: number): SensorStatus {
  switch (key) {
    case 'temperature':
      if (value >= 82.0) return 'Critical';
      if (value >= 75.0) return 'Warning';
      return 'Nominal';
    case 'vibration':
      if (value >= 5.0) return 'Critical';
      if (value >= 3.5) return 'Warning';
      return 'Nominal';
    case 'motorLoad':
      if (value >= 90.0) return 'Critical';
      if (value >= 82.0) return 'Warning';
      return 'Nominal';
    case 'pressure':
      if (value >= 17.8 || value <= 12.8) return 'Critical';
      if (value >= 16.9 || value <= 13.5) return 'Warning';
      return 'Nominal';
    case 'lubrication':
      if (value <= 72.0) return 'Critical';
      if (value <= 82.0) return 'Warning';
      return 'Nominal';
    case 'coolingEfficiency':
      if (value <= 75.0) return 'Critical';
      if (value <= 84.0) return 'Warning';
      return 'Nominal';
    case 'operatingSpeed':
      if (value <= 1390 || value >= 1530) return 'Critical';
      if (value <= 1425 || value >= 1505) return 'Warning';
      return 'Nominal';
  }
}

export function getSimulatedAlerts(point: TelemetryPoint): SimulatedAlert[] {
  const tempStatus = getSensorStatus('temperature', point.temperature);
  const vibStatus = getSensorStatus('vibration', point.vibration);
  const coolStatus = getSensorStatus('coolingEfficiency', point.coolingEfficiency);
  const pressureStatus = getSensorStatus('pressure', point.pressure);

  return [
    {
      id: 'ALT-101',
      title:
        tempStatus === 'Critical'
          ? 'Critical Stator Thermal Overrun'
          : vibStatus === 'Critical'
            ? 'Critical Drive-End Bearing Vibration'
            : 'Thermal & Bearing Stress Monitor',
      description:
        tempStatus === 'Critical'
          ? `Housing temperature reached ${point.temperature.toFixed(1)} °C under ${point.motorLoad.toFixed(
              1
            )}% motor load and ${point.coolingEfficiency.toFixed(1)}% cooling efficiency.`
          : vibStatus === 'Critical'
            ? `Radial RMS vibration surged to ${point.vibration.toFixed(2)} mm/s with ${point.lubrication.toFixed(
                1
              )}% lubrication integrity.`
            : `Stator thermal & mechanical vibration envelope within monitored limits (${point.temperature.toFixed(
                1
              )} °C / ${point.vibration.toFixed(2)} mm/s).`,
      severity:
        tempStatus === 'Critical' || vibStatus === 'Critical'
          ? 'Critical'
          : tempStatus === 'Warning' || vibStatus === 'Warning'
            ? 'Warning'
            : 'Info',
      sensorName: tempStatus === 'Critical' ? 'Machine Temperature' : 'Vibration',
      currentReading:
        tempStatus === 'Critical'
          ? `${point.temperature.toFixed(1)} °C`
          : `${point.vibration.toFixed(2)} mm/s`,
      threshold: tempStatus === 'Critical' ? '82.0 °C' : '5.00 mm/s',
      timestampLabel: point.timeLabel,
    },
    {
      id: 'ALT-102',
      title: 'Cooling Loop Heat Rejection Status',
      description:
        coolStatus !== 'Nominal'
          ? `Cooling loop efficiency at ${point.coolingEfficiency.toFixed(
              1
            )}% is below the 84.0% nominal baseline, amplifying thermal retention.`
          : 'Secondary heat exchanger loop rejecting thermal load within nominal margin.',
      severity: coolStatus === 'Critical' ? 'Critical' : coolStatus === 'Warning' ? 'Warning' : 'Info',
      sensorName: 'Cooling Efficiency',
      currentReading: `${point.coolingEfficiency.toFixed(1)}%`,
      threshold: '84.0%',
      timestampLabel: point.timeLabel,
    },
    {
      id: 'ALT-103',
      title: 'Hydraulic Manifold Pressure & Lubrication Watch',
      description:
        pressureStatus !== 'Nominal'
          ? `Discharge pressure (${point.pressure.toFixed(
              2
            )} bar) is outside nominal operating envelope (13.5–17.5 bar).`
          : `Lubrication film integrity at ${point.lubrication.toFixed(
              1
            )}% and discharge pressure steady at ${point.pressure.toFixed(2)} bar.`,
      severity:
        pressureStatus === 'Critical'
          ? 'Critical'
          : pressureStatus === 'Warning'
            ? 'Warning'
            : 'Info',
      sensorName: pressureStatus !== 'Nominal' ? 'Discharge Pressure' : 'Lubrication Condition',
      currentReading:
        pressureStatus !== 'Nominal'
          ? `${point.pressure.toFixed(2)} bar`
          : `${point.lubrication.toFixed(1)}%`,
      threshold: pressureStatus !== 'Nominal' ? '13.5 – 17.5 bar' : '82.0%',
      timestampLabel: point.timeLabel,
    },
  ];
}
