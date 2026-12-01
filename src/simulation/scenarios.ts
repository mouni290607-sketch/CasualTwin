import { PresetScenario, ScenarioId } from '../types/telemetry';

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'overheating',
    name: 'Machine Overheating',
    shortLabel: 'Overheating',
    description:
      'Cooling loop fouling reduces heat rejection to 65% under 85% motor load, driving stator housing temperatures into the critical zone.',
    primaryPath: 'Cooling Efficiency → Machine Temperature → Failure Risk',
    baseInputs: {
      coolingEfficiency: 65.0,
      motorLoad: 85.0,
      lubrication: 79.0,
      operatingSpeed: 1505,
      pressure: 15.8,
      ambientTemperature: 26.0,
    },
  },
  {
    id: 'excessive-vibration',
    name: 'Excessive Vibration',
    shortLabel: 'Vibration',
    description:
      'Degraded bearing lubrication (60%) combined with high rotational speed (1,545 RPM) produces severe radial RMS vibration.',
    primaryPath: 'Lubrication / Operating Speed → Vibration → Failure Risk',
    baseInputs: {
      coolingEfficiency: 86.0,
      motorLoad: 80.0,
      lubrication: 60.0,
      operatingSpeed: 1545,
      pressure: 15.1,
      ambientTemperature: 24.0,
    },
  },
  {
    id: 'motor-overload',
    name: 'Motor Overload',
    shortLabel: 'Overload',
    description:
      'Sustained 95% torque demand overstresses stator windings, shaft bearings, and thermal dissipation across multiple causal pathways.',
    primaryPath: 'Motor Load → Temperature / Vibration / Failure Risk',
    baseInputs: {
      coolingEfficiency: 76.0,
      motorLoad: 95.0,
      lubrication: 77.0,
      operatingSpeed: 1525,
      pressure: 16.9,
      ambientTemperature: 25.0,
    },
  },
  {
    id: 'pressure-instability',
    name: 'Pressure Instability',
    shortLabel: 'Pressure',
    description:
      'Manifold surge pushes discharge pressure to 18.9 bar, placing direct hydraulic stress on impeller seals and pump casing.',
    primaryPath: 'Pressure → Failure Risk',
    baseInputs: {
      coolingEfficiency: 87.0,
      motorLoad: 78.0,
      lubrication: 85.0,
      operatingSpeed: 1495,
      pressure: 18.9,
      ambientTemperature: 24.0,
    },
  },
  {
    id: 'healthy',
    name: 'Healthy Machine',
    shortLabel: 'Healthy',
    description:
      'Balanced nominal operating envelope with optimal cooling (93%), clean lubrication (92%), and steady motor load (68%).',
    primaryPath: 'All Pathways Nominal',
    baseInputs: {
      coolingEfficiency: 93.0,
      motorLoad: 68.0,
      lubrication: 92.0,
      operatingSpeed: 1465,
      pressure: 14.8,
      ambientTemperature: 22.5,
    },
  },
];

export function getScenarioById(id: ScenarioId): PresetScenario {
  return PRESET_SCENARIOS.find((s) => s.id === id) ?? PRESET_SCENARIOS[0];
}
