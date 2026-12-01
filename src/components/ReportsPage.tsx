import { jsPDF } from 'jspdf';
import {
  Check,
  Download,
  FileBarChart2,
  FileText,
  Info,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluateCausalModel,
  generateDeterministicRecommendations,
} from '../simulation/causalEngine';
import {
  LAST_MAINTENANCE_DATE,
  MACHINE_NAME,
  SENSOR_METADATA,
  getOperatingHours,
  getSensorStatus,
} from '../simulation/pumpEngine';
import { getScenarioById } from '../simulation/scenarios';
import {
  ActiveIntervention,
  AuditEntry,
  ScenarioId,
  TelemetryPoint,
} from '../types/telemetry';
import { SensorStatusIndicator } from './StatusBadge';

interface ReportsPageProps {
  latest: TelemetryPoint;
  activeScenarioId: ScenarioId;
  activeIntervention: ActiveIntervention | null;
  auditHistory: AuditEntry[];
  onGenerateReportEntry: () => void;
  onClearHistory: () => void;
  onResetDemo: () => void;
}

function escapeCsvField(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ReportsPage({
  latest,
  activeScenarioId,
  activeIntervention,
  auditHistory,
  onGenerateReportEntry,
  onClearHistory,
  onResetDemo,
}: ReportsPageProps) {
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const scenario = getScenarioById(activeScenarioId);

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
  const recommendations = useMemo(() => generateDeterministicRecommendations(inputs), [inputs]);
  const topRecommendation = recommendations[0];
  const smallestRecommendation =
    recommendations.find((r) => r.isSmallestEffective) ?? topRecommendation;
  const simulatedOutcome = topRecommendation
    ? evaluateCausalModel(topRecommendation.targetInputs)
    : evalResult;

  const operatingHours = getOperatingHours(latest.tick);

  const notify = (msg: string) => {
    setStatusFeedback(msg);
    window.setTimeout(() => setStatusFeedback(null), 3500);
  };

  const handleGenerateReport = () => {
    onGenerateReportEntry();
    notify('Diagnostic snapshot logged to Audit History.');
  };

  const handleExportCsv = () => {
    try {
      const rows: Array<[string, string, string, string]> = [
        ['Section', 'Metric / Item', 'Value', 'Notes / Status'],
        ['Asset Summary', 'Machine Name', MACHINE_NAME, `Condition: ${latest.condition}`],
        ['Asset Summary', 'Scenario', scenario.name, `Cycle #${latest.tick} (${latest.timeLabel})`],
        [
          'Asset Summary',
          'Operating Hours',
          `${operatingHours.toFixed(2)} hrs`,
          `Last Maintenance: ${LAST_MAINTENANCE_DATE}`,
        ],
        ['Asset Summary', 'Machine Health', `${latest.machineHealth.toFixed(1)}%`, latest.condition],
        [
          'Asset Summary',
          'Failure Probability',
          `${latest.failureRisk.toFixed(1)}%`,
          'Illustrative simulated index',
        ],
      ];

      for (const sensor of SENSOR_METADATA) {
        const val = latest[sensor.key];
        rows.push([
          'Sensor Data',
          sensor.label,
          `${val.toFixed(sensor.decimals)} ${sensor.unit}`,
          `Status: ${getSensorStatus(sensor.key, val)} | Nominal: ${sensor.nominalRange}`,
        ]);
      }

      for (const factor of evalResult.contributions) {
        rows.push([
          'Causal Hypotheses',
          factor.label,
          `+${factor.riskPoints.toFixed(1)} risk pts (${factor.sharePercent.toFixed(1)}%)`,
          factor.causalPath,
        ]);
      }

      if (topRecommendation) {
        rows.push([
          'Recommended Intervention',
          topRecommendation.title,
          topRecommendation.magnitudeLabel,
          `Effort: ${topRecommendation.effortLevel} | Confidence: ${topRecommendation.confidencePercent}%`,
        ]);
        rows.push([
          'Simulated Outcome',
          'Before vs After Failure Risk',
          `${latest.failureRisk.toFixed(1)}% -> ${simulatedOutcome.failureRisk.toFixed(1)}%`,
          `Risk Reduction: -${topRecommendation.riskReductionPts.toFixed(1)} pts`,
        ]);
      }

      const csvContent = rows
        .map((row) => row.map((cell) => escapeCsvField(cell)).join(','))
        .join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `causaltwin-sensor-report-cycle-${latest.tick}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      notify('Sensor & causal audit CSV downloaded.');
    } catch {
      notify('Unable to trigger CSV download in this browser.');
    }
  };

  const handleDownloadPdf = () => {
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      let y = 48;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('CausalTwin — Industrial Diagnostic Audit Report', 40, y);
      y += 20;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(
        `Asset: ${MACHINE_NAME}  |  Scenario: ${scenario.name}  |  Condition: ${latest.condition}`,
        40,
        y
      );
      y += 14;
      doc.text(
        `Generated: ${new Date().toLocaleString()}  |  DEMO MODE / SIMULATED DATA (Illustrative Model)`,
        40,
        y
      );
      y += 24;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('1. Machine Health & Risk Summary', 40, y);
      y += 16;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(
        `Machine Health: ${latest.machineHealth.toFixed(1)}%   |   Failure Probability: ${latest.failureRisk.toFixed(
          1
        )}%   |   Operating Hours: ${operatingHours.toFixed(2)} hrs`,
        40,
        y
      );
      y += 22;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('2. Live Simulated Sensor Readings', 40, y);
      y += 16;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      for (const sensor of SENSOR_METADATA) {
        const val = latest[sensor.key];
        const status = getSensorStatus(sensor.key, val);
        doc.text(
          `- ${sensor.label}: ${val.toFixed(sensor.decimals)} ${sensor.unit} [${status}] (Nominal: ${sensor.nominalRange})`,
          48,
          y
        );
        y += 14;
      }
      y += 10;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('3. Identified Causal Factors (Hypotheses)', 40, y);
      y += 16;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      for (const factor of evalResult.contributions) {
        doc.text(
          `- ${factor.label}: +${factor.riskPoints.toFixed(1)} pts (${factor.sharePercent.toFixed(
            1
          )}%) | ${factor.causalPath}`,
          48,
          y
        );
        y += 14;
      }
      y += 10;

      if (topRecommendation) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('4. Recommended Intervention & Simulated Before/After', 40, y);
        y += 16;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(
          `Recommended: ${topRecommendation.title} (${topRecommendation.magnitudeLabel}, Effort: ${topRecommendation.effortLevel})`,
          48,
          y
        );
        y += 14;
        doc.text(
          `Before vs After Risk: ${latest.failureRisk.toFixed(1)}% -> ${simulatedOutcome.failureRisk.toFixed(
            1
          )}% (-${topRecommendation.riskReductionPts.toFixed(1)} pts) | Confidence: ${topRecommendation.confidencePercent}% illustrative est.`,
          48,
          y
        );
        y += 14;
        const wrapped = doc.splitTextToSize(topRecommendation.rationale, 500);
        doc.text(wrapped, 48, y);
      }

      doc.save(`causaltwin-audit-report-cycle-${latest.tick}.pdf`);
      notify('PDF diagnostic report downloaded.');
    } catch {
      notify('Unable to generate PDF in this browser environment.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Report Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Reports &amp; Audit
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate reports, export CSV/PDF artifacts, and inspect the intervention audit trail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 border border-cyan-500/40 text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Generate Report</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500/40 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearHistory();
              notify('Audit history cleared.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-rose-300 hover:border-rose-500/40 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Demo History</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetDemo();
              notify('Demo scenario and telemetry reset.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-500/40 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>

      {statusFeedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-4 py-2.5 text-xs text-emerald-200"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusFeedback}</span>
        </div>
      )}

      {/* Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl bg-cyan-500/8 border border-cyan-500/25 px-4 py-3 text-xs text-cyan-100/90">
        <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong className="font-semibold text-cyan-200">Simulated Audit Report:</strong> Active
          Scenario: <span className="font-mono text-white">{scenario.name}</span> · Cycle #
          {latest.tick} ({latest.timeLabel})
          {activeIntervention ? ` · Active Intervention: "${activeIntervention.label}"` : ''}.
        </div>
      </div>

      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="text-xs text-slate-400">Machine Status &amp; Health</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-white">
            {latest.condition} · {latest.machineHealth.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-400">{MACHINE_NAME}</div>
        </div>

        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="text-xs text-slate-400">Failure Probability</div>
          <div className="mt-1 text-3xl font-mono font-semibold tabular-nums text-amber-300">
            {latest.failureRisk.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-400">Scenario: {scenario.name}</div>
        </div>

        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="text-xs text-slate-400">Before vs. After (Top Fix)</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-emerald-400">
            {latest.failureRisk.toFixed(1)}% → {simulatedOutcome.failureRisk.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {topRecommendation ? topRecommendation.magnitudeLabel : 'No adjustment needed'}
          </div>
        </div>

        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="text-xs text-slate-400">Audit Events Logged</div>
          <div className="mt-1 text-3xl font-mono font-semibold tabular-nums text-cyan-300">
            {auditHistory.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Persisted per authenticated session</div>
        </div>
      </div>

      {/* Sensor Snapshot & Causal Hypotheses */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-6 rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h2 className="text-base font-semibold text-white">Sensor Snapshot</h2>
            <span className="text-xs font-mono text-slate-400">7 Channels</span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Sensor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Reading</th>
                  <th className="py-2.5 px-3 font-medium">Nominal Range</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {SENSOR_METADATA.map((sensor) => {
                  const val = latest[sensor.key];
                  const status = getSensorStatus(sensor.key, val);
                  return (
                    <tr key={sensor.key}>
                      <td className="py-2.5 pr-3 font-medium text-slate-200">{sensor.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white font-semibold">
                        {val.toFixed(sensor.decimals)} {sensor.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-400">
                        {sensor.nominalRange}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex justify-end">
                          <SensorStatusIndicator status={status} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h2 className="text-base font-semibold text-white">Causal Hypotheses &amp; Explanation</h2>
            <span className="text-xs font-mono text-cyan-300">
              Primary: {evalResult.topDriver.label}
            </span>
          </div>

          <div className="space-y-3">
            {evalResult.contributions.map((factor) => (
              <div
                key={factor.key}
                className="rounded-lg bg-slate-900/65 border border-slate-800/80 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-100">{factor.label}</span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    +{factor.riskPoints.toFixed(1)} pts ({factor.sharePercent.toFixed(1)}%)
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400">{factor.causalPath}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{factor.explanation}</p>
              </div>
            ))}
          </div>

          {smallestRecommendation && (
            <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/25 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">
                Smallest Effective Recommended Action: {smallestRecommendation.title}
              </div>
              <div className="text-slate-300">{smallestRecommendation.rationale}</div>
            </div>
          )}
        </section>
      </div>

      {/* Intervention Audit Trail Table */}
      <section className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <FileBarChart2 className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Intervention History &amp; Audit Trail
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400">{auditHistory.length} records</span>
        </div>

        {auditHistory.length === 0 ? (
          <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-6 text-center text-xs text-slate-400">
            No interventions or report snapshots recorded yet. Click{' '}
            <strong className="text-slate-200">Generate Report</strong> above or apply an
            intervention in the What-If Simulator / AI Recommendations to record an audit entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Timestamp</th>
                  <th className="py-2.5 px-3 font-medium">Scenario</th>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Parameter Changes</th>
                  <th className="py-2.5 px-3 font-medium text-right">Before → After Risk</th>
                  <th className="py-2.5 pl-3 font-medium">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-3 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-3 text-cyan-300 whitespace-nowrap">{item.scenario}</td>
                    <td className="py-3 px-3 font-medium text-slate-100">{item.action}</td>
                    <td className="py-3 px-3 font-mono text-slate-300">
                      {item.parameterChanges || 'Snapshot'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right whitespace-nowrap">
                      <span className="text-slate-300">{item.beforeRisk.toFixed(1)}%</span>
                      <span className="mx-1 text-slate-600">→</span>
                      <span className="text-emerald-400 font-semibold">
                        {item.afterRisk.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-slate-400 max-w-xs">{item.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
