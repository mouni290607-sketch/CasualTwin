import {
  CausalEvaluation,
  CausalFactorContribution,
  CausalInputs,
  DeterministicRecommendation,
  InterventionComparisonItem,
  MachineCondition,
} from '../types/telemetry';

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const DEFAULT_AMBIENT_TEMP = 24.0;

export const PARAMETER_BOUNDS: Record<
  keyof Omit<CausalInputs, 'ambientTemperature'>,
  { min: number; max: number; step: number; label: string; unit: string }
> = {
  coolingEfficiency: {
    min: 50,
    max: 100,
    step: 0.5,
    label: 'Cooling Efficiency',
    unit: '%',
  },
  motorLoad: {
    min: 40,
    max: 100,
    step: 0.5,
    label: 'Motor Load',
    unit: '%',
  },
  lubrication: {
    min: 50,
    max: 100,
    step: 0.5,
    label: 'Lubrication Condition',
    unit: '%',
  },
  operatingSpeed: {
    min: 1300,
    max: 1580,
    step: 5,
    label: 'Operating Speed',
    unit: 'RPM',
  },
  pressure: {
    min: 11.0,
    max: 20.0,
    step: 0.1,
    label: 'Discharge Pressure',
    unit: 'bar',
  },
};

export const MODEL_DETAILS_DOCS = [
  {
    title: 'Normalized Stress Indices',
    formula:
      'loadStress = clamp((motorLoad − 60) / 35, 0, 1.4) | coolingDeficit = clamp((95 − coolingEff) / 30, 0, 1.5) | speedStress = clamp((speed − 1420) / 100, 0, 1.4) | lubeDeficit = clamp((92 − lubrication) / 30, 0, 1.5)',
    note: 'Maps heterogeneous physical sensors onto dimensionless [0, 1.5] stress ratios relative to healthy operating baselines.',
  },
  {
    title: 'Machine Temperature Equation (°C)',
    formula:
      'T = clamp(34.0 + ambientTemp + 15.5·loadStress + 20.0·coolingDeficit + 5.5·speedStress, 50, 110)',
    note: 'Models housing thermal accumulation from resistive motor load, ambient floor, cooling deficit, and shaft speed.',
  },
  {
    title: 'Vibration RMS Equation (mm/s)',
    formula:
      'V = clamp(1.35 + 2.35·loadStress + 1.85·speedStress + 2.85·lubeDeficit, 0.8, 10.5)',
    note: 'Models radial RMS vibration from torque load, rotational speed harmonics, and bearing lubrication film loss.',
  },
  {
    title: 'Failure Risk & Machine Health (%)',
    formula:
      'Risk = clamp(5.0 + 30·tempStress + 32·vibStress + 15·pressureStress + 15·loadRiskStress, 4, 96) | Health = clamp(100 − 0.85·Risk, 12, 98)',
    note: 'Illustrative structural causal aggregation — calibrated for hackathon demonstration, not a validated field engineering predictor.',
  },
];

export function getConditionFromRisk(failureRisk: number): MachineCondition {
  if (failureRisk >= 50) return 'Critical';
  if (failureRisk >= 28) return 'Warning';
  return 'Healthy';
}

/**
 * Transparent, deterministic structural causal model shared across the
 * Overview dashboard, Digital Twin, Causal Explorer, What-If Simulator,
 * AI Recommendations, Data Monitor, and Reports.
 */
export function evaluateCausalModel(rawInputs: CausalInputs): CausalEvaluation {
  const ambientTemperature = roundTo(clamp(rawInputs.ambientTemperature ?? DEFAULT_AMBIENT_TEMP, 10, 45), 1);

  const inputs: Required<CausalInputs> = {
    coolingEfficiency: roundTo(
      clamp(
        rawInputs.coolingEfficiency,
        PARAMETER_BOUNDS.coolingEfficiency.min,
        PARAMETER_BOUNDS.coolingEfficiency.max
      ),
      1
    ),
    motorLoad: roundTo(
      clamp(rawInputs.motorLoad, PARAMETER_BOUNDS.motorLoad.min, PARAMETER_BOUNDS.motorLoad.max),
      1
    ),
    lubrication: roundTo(
      clamp(
        rawInputs.lubrication,
        PARAMETER_BOUNDS.lubrication.min,
        PARAMETER_BOUNDS.lubrication.max
      ),
      1
    ),
    operatingSpeed: roundTo(
      clamp(
        rawInputs.operatingSpeed,
        PARAMETER_BOUNDS.operatingSpeed.min,
        PARAMETER_BOUNDS.operatingSpeed.max
      ),
      0
    ),
    pressure: roundTo(
      clamp(rawInputs.pressure, PARAMETER_BOUNDS.pressure.min, PARAMETER_BOUNDS.pressure.max),
      2
    ),
    ambientTemperature,
  };

  // 1. Normalized stress ratios
  const loadStress = clamp((inputs.motorLoad - 60) / 35, 0, 1.4);
  const coolingDeficit = clamp((95 - inputs.coolingEfficiency) / 30, 0, 1.5);
  const speedStress = clamp((inputs.operatingSpeed - 1420) / 100, 0, 1.4);
  const lubeDeficit = clamp((92 - inputs.lubrication) / 30, 0, 1.5);
  const overPressure = (inputs.pressure - 15.2) / 3.2;
  const underPressure = (13.4 - inputs.pressure) / 2.2;
  const pressureStress = clamp(Math.max(overPressure, underPressure), 0, 1.4);

  // 2. Machine Temperature (°C): influenced by motor load, cooling efficiency, ambient temp, operating speed
  const temperature = roundTo(
    clamp(
      34.0 + ambientTemperature + 15.5 * loadStress + 20.0 * coolingDeficit + 5.5 * speedStress,
      50.0,
      110.0
    ),
    1
  );

  // 3. Vibration (mm/s RMS): influenced by motor load, operating speed, lubrication
  const vibration = roundTo(
    clamp(1.35 + 2.35 * loadStress + 1.85 * speedStress + 2.85 * lubeDeficit, 0.8, 10.5),
    2
  );

  // 4. Failure Risk (%) & Machine Health (%)
  const tempStress = clamp((temperature - 64.0) / 26.0, 0, 1.4);
  const vibrationStress = clamp((vibration - 1.8) / 5.5, 0, 1.4);
  const directLoadRiskStress = clamp((inputs.motorLoad - 64.0) / 30.0, 0, 1.4);

  const baseFloorRisk = 5.0;
  const tempPoints = roundTo(tempStress * 30.0, 2);
  const vibPoints = roundTo(vibrationStress * 32.0, 2);
  const pressurePoints = roundTo(pressureStress * 15.0, 2);
  const loadPoints = roundTo(directLoadRiskStress * 15.0, 2);

  const failureRisk = roundTo(
    clamp(baseFloorRisk + tempPoints + vibPoints + pressurePoints + loadPoints, 4.0, 96.0),
    1
  );
  const machineHealth = roundTo(clamp(100 - failureRisk * 0.85, 12.0, 98.0), 1);

  const totalVariablePoints = Math.max(
    0.01,
    tempPoints + vibPoints + pressurePoints + loadPoints
  );

  const rawContributions: CausalFactorContribution[] = [
    {
      key: 'vibration',
      label: 'Bearing Vibration',
      riskPoints: vibPoints,
      sharePercent: roundTo((vibPoints / totalVariablePoints) * 100, 1),
      causalPath: 'Motor Load / Speed / Lubrication → Vibration → Failure Risk',
      explanation: `Vibration at ${vibration.toFixed(2)} mm/s adds +${vibPoints.toFixed(
        1
      )} risk pts driven by ${inputs.motorLoad.toFixed(1)}% load, ${inputs.operatingSpeed.toFixed(
        0
      )} RPM speed, and ${inputs.lubrication.toFixed(1)}% lubrication.`,
    },
    {
      key: 'temperature',
      label: 'Machine Temperature',
      riskPoints: tempPoints,
      sharePercent: roundTo((tempPoints / totalVariablePoints) * 100, 1),
      causalPath: 'Cooling Efficiency / Motor Load → Machine Temperature → Failure Risk',
      explanation: `Housing temperature at ${temperature.toFixed(1)} °C adds +${tempPoints.toFixed(
        1
      )} risk pts due to ${inputs.coolingEfficiency.toFixed(
        1
      )}% cooling efficiency and ${inputs.motorLoad.toFixed(1)}% motor load.`,
    },
    {
      key: 'motorLoad',
      label: 'Direct Motor Load Stress',
      riskPoints: loadPoints,
      sharePercent: roundTo((loadPoints / totalVariablePoints) * 100, 1),
      causalPath: 'Motor Load → Failure Risk',
      explanation: `Sustained torque demand at ${inputs.motorLoad.toFixed(
        1
      )}% contributes +${loadPoints.toFixed(1)} direct electromagnetic/shaft stress pts.`,
    },
    {
      key: 'pressure',
      label: 'Discharge Pressure Deviation',
      riskPoints: pressurePoints,
      sharePercent: roundTo((pressurePoints / totalVariablePoints) * 100, 1),
      causalPath: 'Pressure → Failure Risk',
      explanation: `Line pressure at ${inputs.pressure.toFixed(
        2
      )} bar contributes +${pressurePoints.toFixed(1)} hydraulic seal stress pts.`,
    },
  ];

  const contributions = rawContributions.sort((a, b) => b.riskPoints - a.riskPoints);

  return {
    inputs,
    temperature,
    vibration,
    failureRisk,
    machineHealth,
    condition: getConditionFromRisk(failureRisk),
    normalized: {
      loadStress: roundTo(loadStress, 3),
      coolingDeficit: roundTo(coolingDeficit, 3),
      speedStress: roundTo(speedStress, 3),
      lubeDeficit: roundTo(lubeDeficit, 3),
      pressureStress: roundTo(pressureStress, 3),
      tempStress: roundTo(tempStress, 3),
      vibrationStress: roundTo(vibrationStress, 3),
    },
    contributions,
    topDriver: contributions[0],
  };
}

export function buildInterventionComparisons(
  currentInputs: CausalInputs
): InterventionComparisonItem[] {
  const baseline = evaluateCausalModel(currentInputs);

  const candidates: Array<{
    id: string;
    name: string;
    targetParam: keyof Omit<CausalInputs, 'ambientTemperature'>;
    delta: number;
    magnitudeLabel: string;
    effortLevel: 'Low' | 'Medium' | 'High';
    baseConfidence: number;
    affectedPaths: string[];
  }> = [
    {
      id: 'int-cooling',
      name: 'Improve Cooling Efficiency',
      targetParam: 'coolingEfficiency',
      delta: 10,
      magnitudeLabel: '+10.0% Cooling Eff.',
      effortLevel: 'Low',
      baseConfidence: 84,
      affectedPaths: ['Cooling Efficiency → Machine Temperature → Failure Risk'],
    },
    {
      id: 'int-load',
      name: 'Reduce Motor Load',
      targetParam: 'motorLoad',
      delta: -12,
      magnitudeLabel: '-12.0% Motor Load',
      effortLevel: 'High',
      baseConfidence: 87,
      affectedPaths: [
        'Motor Load → Machine Temperature → Failure Risk',
        'Motor Load → Vibration → Failure Risk',
        'Motor Load → Failure Risk',
      ],
    },
    {
      id: 'int-lube',
      name: 'Improve Lubrication',
      targetParam: 'lubrication',
      delta: 10,
      magnitudeLabel: '+10.0% Lubrication',
      effortLevel: 'Medium',
      baseConfidence: 81,
      affectedPaths: ['Lubrication → Vibration → Failure Risk'],
    },
  ];

  return candidates.map((c) => {
    const targetInputs: CausalInputs = {
      ...currentInputs,
      [c.targetParam]: currentInputs[c.targetParam] + c.delta,
    };
    const evaluated = evaluateCausalModel(targetInputs);
    const riskReductionPts = roundTo(Math.max(0, baseline.failureRisk - evaluated.failureRisk), 1);
    const improvementPercent =
      baseline.failureRisk > 0
        ? roundTo((riskReductionPts / baseline.failureRisk) * 100, 1)
        : 0;

    return {
      id: c.id,
      name: c.name,
      targetParam: c.targetParam,
      magnitudeLabel: c.magnitudeLabel,
      effortLevel: c.effortLevel,
      confidencePercent: c.baseConfidence,
      initialRisk: baseline.failureRisk,
      predictedRisk: evaluated.failureRisk,
      riskReductionPts,
      improvementPercent,
      resultingTemperature: evaluated.temperature,
      resultingVibration: evaluated.vibration,
      resultingHealth: evaluated.machineHealth,
      targetInputs: evaluated.inputs,
      affectedPaths: c.affectedPaths,
    };
  });
}

export function generateDeterministicRecommendations(
  currentInputs: CausalInputs
): DeterministicRecommendation[] {
  const baseline = evaluateCausalModel(currentInputs);

  const catalog: Array<{
    id: string;
    title: string;
    targetParam: keyof Omit<CausalInputs, 'ambientTemperature'>;
    targetParamLabel: string;
    delta: number;
    magnitudeLabel: string;
    effortLevel: 'Low' | 'Medium' | 'High';
    effortScore: number;
    affectedPaths: string[];
    domainCoverage: number;
  }> = [
    {
      id: 'rec-load-major',
      title: 'Reduce Motor Load Demand',
      targetParam: 'motorLoad',
      targetParamLabel: 'Motor Load',
      delta: -12,
      magnitudeLabel: '-12.0% Motor Load',
      effortLevel: 'High',
      effortScore: 3,
      affectedPaths: [
        'Motor Load → Machine Temperature → Failure Risk',
        'Motor Load → Vibration → Failure Risk',
        'Motor Load → Failure Risk',
      ],
      domainCoverage: 0.91,
    },
    {
      id: 'rec-cooling-boost',
      title: 'Increase Cooling Efficiency',
      targetParam: 'coolingEfficiency',
      targetParamLabel: 'Cooling Efficiency',
      delta: 10,
      magnitudeLabel: '+10.0% Cooling Efficiency',
      effortLevel: 'Low',
      effortScore: 1,
      affectedPaths: ['Cooling Efficiency → Machine Temperature → Failure Risk'],
      domainCoverage: 0.89,
    },
    {
      id: 'rec-lube-topup',
      title: 'Improve Bearing Lubrication Condition',
      targetParam: 'lubrication',
      targetParamLabel: 'Lubrication Condition',
      delta: 10,
      magnitudeLabel: '+10.0% Lubrication',
      effortLevel: 'Medium',
      effortScore: 2,
      affectedPaths: ['Lubrication → Vibration → Failure Risk'],
      domainCoverage: 0.86,
    },
    {
      id: 'rec-speed-trim',
      title: 'Trim Operating Speed',
      targetParam: 'operatingSpeed',
      targetParamLabel: 'Operating Speed',
      delta: -40,
      magnitudeLabel: '-40 RPM Speed',
      effortLevel: 'Medium',
      effortScore: 2,
      affectedPaths: [
        'Operating Speed → Vibration → Failure Risk',
        'Operating Speed → Machine Temperature → Failure Risk',
      ],
      domainCoverage: 0.84,
    },
    {
      id: 'rec-pressure-balance',
      title: 'Stabilize Discharge Pressure',
      targetParam: 'pressure',
      targetParamLabel: 'Discharge Pressure',
      delta: currentInputs.pressure > 15.2 ? -1.8 : 1.2,
      magnitudeLabel: currentInputs.pressure > 15.2 ? '-1.8 bar Pressure' : '+1.2 bar Pressure',
      effortLevel: 'Low',
      effortScore: 1,
      affectedPaths: ['Pressure → Failure Risk'],
      domainCoverage: 0.81,
    },
  ];

  const evaluatedList = catalog.map((item) => {
    const nextInputs: CausalInputs = {
      ...currentInputs,
      [item.targetParam]: currentInputs[item.targetParam] + item.delta,
    };
    const simulated = evaluateCausalModel(nextInputs);
    const riskReductionPts = roundTo(Math.max(0, baseline.failureRisk - simulated.failureRisk), 1);
    const improvementPercent =
      baseline.failureRisk > 0
        ? roundTo((riskReductionPts / baseline.failureRisk) * 100, 1)
        : 0;

    const bounds = PARAMETER_BOUNDS[item.targetParam];
    const headroomRatio =
      item.delta > 0
        ? clamp((bounds.max - currentInputs[item.targetParam]) / Math.abs(item.delta), 0.2, 1)
        : clamp((currentInputs[item.targetParam] - bounds.min) / Math.abs(item.delta), 0.2, 1);

    const confidencePercent = roundTo(
      clamp(item.domainCoverage * 86 + headroomRatio * 10, 62, 94),
      0
    );
    const confidenceLabel: 'High' | 'Moderate' | 'Calibrated' =
      confidencePercent >= 84 ? 'High' : confidencePercent >= 74 ? 'Moderate' : 'Calibrated';

    let rationale = '';
    if (item.targetParam === 'motorLoad') {
      rationale = `Motor load (${currentInputs.motorLoad.toFixed(
        1
      )}%) drives thermal heat, bearing vibration, and direct shaft stress simultaneously. Lowering load reduces Temperature (${baseline.temperature.toFixed(
        1
      )} °C → ${simulated.temperature.toFixed(1)} °C) and Vibration (${baseline.vibration.toFixed(
        2
      )} → ${simulated.vibration.toFixed(2)} mm/s).`;
    } else if (item.targetParam === 'coolingEfficiency') {
      rationale = `Improving cooling efficiency (${currentInputs.coolingEfficiency.toFixed(
        1
      )}% → ${simulated.inputs.coolingEfficiency.toFixed(
        1
      )}%) directly lowers Machine Temperature (${baseline.temperature.toFixed(
        1
      )} °C → ${simulated.temperature.toFixed(
        1
      )} °C). Because Temperature is causally linked to Failure Risk in the model, this reduces risk without throttling throughput.`;
    } else if (item.targetParam === 'lubrication') {
      rationale = `Restoring lubrication film (${currentInputs.lubrication.toFixed(
        1
      )}% → ${simulated.inputs.lubrication.toFixed(
        1
      )}%) dampens bearing friction and cuts Vibration (${baseline.vibration.toFixed(
        2
      )} → ${simulated.vibration.toFixed(2)} mm/s).`;
    } else if (item.targetParam === 'operatingSpeed') {
      rationale = `Trimming rotational speed from ${currentInputs.operatingSpeed.toFixed(
        0
      )} RPM lowers centrifugal vibration excitation and frictional heating.`;
    } else {
      rationale = `Bringing discharge pressure (${currentInputs.pressure.toFixed(
        2
      )} bar) closer to the 14.5–15.2 bar nominal envelope relieves hydraulic seal strain.`;
    }

    return {
      ...item,
      simulated,
      riskReductionPts,
      improvementPercent,
      confidencePercent,
      confidenceLabel,
      confidenceBasis: `Illustrative model estimate from causal path sensitivity (${item.affectedPaths.length} active path${
        item.affectedPaths.length > 1 ? 's' : ''
      }) and ${Math.round(headroomRatio * 100)}% control headroom.`,
      rationale,
    };
  });

  const sorted = [...evaluatedList].sort((a, b) => {
    if (b.riskReductionPts !== a.riskReductionPts) {
      return b.riskReductionPts - a.riskReductionPts;
    }
    return a.effortScore - b.effortScore;
  });

  // Identify smallest effective intervention: lowest effortScore among candidates achieving meaningful reduction (>= 3.0 pts)
  const effectiveCandidates = sorted.filter((c) => c.riskReductionPts >= 3.0);
  const pool = effectiveCandidates.length > 0 ? effectiveCandidates : sorted;
  const smallestEffectiveId = [...pool].sort((a, b) => {
    if (a.effortScore !== b.effortScore) return a.effortScore - b.effortScore;
    return b.riskReductionPts - a.riskReductionPts;
  })[0]?.id;

  return sorted.map((item, idx) => ({
    id: item.id,
    rank: idx + 1,
    title: item.title,
    targetParamLabel: item.targetParamLabel,
    magnitudeLabel: item.magnitudeLabel,
    effortLevel: item.effortLevel,
    isSmallestEffective: item.id === smallestEffectiveId,
    initialRisk: baseline.failureRisk,
    predictedRisk: item.simulated.failureRisk,
    riskReductionPts: item.riskReductionPts,
    improvementPercent: item.improvementPercent,
    confidencePercent: item.confidencePercent,
    confidenceLabel: item.confidenceLabel,
    confidenceBasis: item.confidenceBasis,
    rationale: item.rationale,
    affectedPaths: item.affectedPaths,
    targetInputs: item.simulated.inputs,
  }));
}
