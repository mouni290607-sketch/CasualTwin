import { AnimatePresence, motion } from 'motion/react';
import { Loader2, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AIRecommendationsPage } from './components/AIRecommendationsPage';
import { AuthPage } from './components/AuthPage';
import { CausalAssistant } from './components/CausalAssistant';
import { CausalExplorerPage } from './components/CausalExplorerPage';
import { DataMonitorPage } from './components/DataMonitorPage';
import { DigitalTwinPage } from './components/DigitalTwinPage';
import { GuidedDemoOverlay } from './components/GuidedDemoOverlay';
import { IntroSplash } from './components/IntroSplash';
import { OverviewPage } from './components/OverviewPage';
import { ReportsPage } from './components/ReportsPage';
import { SettingsPage } from './components/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import { WhatIfSimulatorPage } from './components/WhatIfSimulatorPage';
import {
  appendServerAuditEntry,
  clearServerAuditHistory,
  fetchServerAuditHistory,
  restoreAuthSession,
  signOutUser,
} from './lib/authClient';
import { isSupabaseConfigured, supabaseClient } from './lib/supabase';
import { DEFAULT_AMBIENT_TEMP, evaluateCausalModel } from './simulation/causalEngine';
import {
  HISTORY_WINDOW_SIZE,
  buildInitialHistory,
  computeTelemetryAtTick,
  getSimulatedAlerts,
} from './simulation/pumpEngine';
import { getScenarioById } from './simulation/scenarios';
import {
  ActiveIntervention,
  AuditEntry,
  AuthUser,
  NavSectionId,
  ScenarioId,
  TelemetryPoint,
} from './types/telemetry';

function formatParameterChanges(intervention: ActiveIntervention): string {
  const parts: string[] = [];
  if (intervention.baseTarget) {
    const t = intervention.baseTarget;
    if (typeof t.coolingEfficiency === 'number') parts.push(`Cooling ${t.coolingEfficiency.toFixed(1)}%`);
    if (typeof t.motorLoad === 'number') parts.push(`Load ${t.motorLoad.toFixed(1)}%`);
    if (typeof t.lubrication === 'number') parts.push(`Lube ${t.lubrication.toFixed(1)}%`);
    if (typeof t.operatingSpeed === 'number') parts.push(`Speed ${Math.round(t.operatingSpeed)} RPM`);
    if (typeof t.pressure === 'number') parts.push(`Pressure ${t.pressure.toFixed(2)} bar`);
  }
  const d = intervention.deltas;
  if (typeof d.coolingEfficiency === 'number' && d.coolingEfficiency !== 0) {
    parts.push(`Cooling ${d.coolingEfficiency > 0 ? '+' : ''}${d.coolingEfficiency.toFixed(1)}%`);
  }
  if (typeof d.motorLoad === 'number' && d.motorLoad !== 0) {
    parts.push(`Load ${d.motorLoad > 0 ? '+' : ''}${d.motorLoad.toFixed(1)}%`);
  }
  if (typeof d.lubrication === 'number' && d.lubrication !== 0) {
    parts.push(`Lube ${d.lubrication > 0 ? '+' : ''}${d.lubrication.toFixed(1)}%`);
  }
  if (typeof d.operatingSpeed === 'number' && d.operatingSpeed !== 0) {
    parts.push(`Speed ${d.operatingSpeed > 0 ? '+' : ''}${Math.round(d.operatingSpeed)} RPM`);
  }
  if (typeof d.pressure === 'number' && d.pressure !== 0) {
    parts.push(`Pressure ${d.pressure > 0 ? '+' : ''}${d.pressure.toFixed(2)} bar`);
  }
  return parts.length > 0 ? parts.join(', ') : intervention.label;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);

  const [activeScenarioId, setActiveScenarioId] = useState<ScenarioId>('overheating');
  const [tickSpeedMs, setTickSpeedMs] = useState<number>(1000);
  const [ambientTemp, setAmbientTemp] = useState<number>(DEFAULT_AMBIENT_TEMP);
  const [highContrastGlow, setHighContrastGlow] = useState<boolean>(true);

  const [isRunning, setIsRunning] = useState(true);
  const [activeIntervention, setActiveIntervention] = useState<ActiveIntervention | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>(() =>
    buildInitialHistory(0, null, 'overheating', DEFAULT_AMBIENT_TEMP)
  );
  const [auditHistory, setAuditHistory] = useState<AuditEntry[]>([]);

  // Restore session on initial mount + listen for Supabase auth state changes (including OAuth callback)
  useEffect(() => {
    let active = true;

    restoreAuthSession()
      .then((restored) => {
        if (!active) return;
        setUser(restored);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    if (isSupabaseConfigured && supabaseClient) {
      const { data: subscription } = supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        if (session?.user) {
          const u = session.user;
          setUser({
            id: u.id,
            email: u.email ?? '',
            name:
              (u.user_metadata?.full_name as string | undefined) ??
              u.email?.split('@')[0] ??
              'Engineer',
            role: (u.user_metadata?.role as string | undefined) ?? 'Reliability Engineer',
            provider: u.app_metadata?.provider === 'google' ? 'google' : 'supabase',
          });
        } else {
          setUser(null);
        }
        setAuthChecked(true);
      });
      return () => {
        active = false;
        subscription.subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, []);

  // Load persisted audit history once authenticated
  useEffect(() => {
    if (!user) {
      setAuditHistory([]);
      return;
    }
    let mounted = true;
    fetchServerAuditHistory().then((items) => {
      if (mounted && items.length > 0) {
        setAuditHistory(items);
      }
    });
    return () => {
      mounted = false;
    };
  }, [user]);

  // Deterministic live telemetry ticker
  useEffect(() => {
    if (!user || !isRunning) return;

    const timer = window.setInterval(() => {
      setHistory((prev) => {
        const lastTick = prev[prev.length - 1]?.tick ?? 0;
        const nextPoint = computeTelemetryAtTick(
          lastTick + 1,
          activeIntervention,
          activeScenarioId,
          ambientTemp
        );
        return [...prev.slice(-(HISTORY_WINDOW_SIZE - 1)), nextPoint];
      });
    }, tickSpeedMs);

    return () => window.clearInterval(timer);
  }, [user, isRunning, tickSpeedMs, activeIntervention, activeScenarioId, ambientTemp]);

  const recordAuditEntry = useCallback(
    (entry: Omit<AuditEntry, 'id' | 'timestamp'>) => {
      const optimistic: AuditEntry = {
        ...entry,
        id: `AUD-${Date.now().toString(36)}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
      setAuditHistory((prev) => [optimistic, ...prev].slice(0, 50));

      void appendServerAuditEntry(entry).then((saved) => {
        if (saved) {
          setAuditHistory((prev) => [saved, ...prev.filter((item) => item.id !== optimistic.id)].slice(0, 50));
        }
      });
    },
    []
  );

  const handleCompleteSplash = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleAuthenticated = useCallback((authedUser: AuthUser) => {
    setUser(authedUser);
    setActiveSection('overview');
  }, []);

  const handleSignOut = useCallback(async () => {
    setDemoOpen(false);
    await signOutUser();
    setUser(null);
    setAuditHistory([]);
  }, []);

  const handleStart = useCallback(() => {
    setIsRunning(true);
  }, []);

  const handlePause = useCallback(() => {
    setIsRunning(false);
  }, []);

  const handleReset = useCallback(() => {
    setIsRunning(false);
    setActiveIntervention(null);
    setHistory(buildInitialHistory(0, null, activeScenarioId, ambientTemp));
  }, [activeScenarioId, ambientTemp]);

  const handleSelectScenario = useCallback(
    (scenarioId: ScenarioId) => {
      const scenario = getScenarioById(scenarioId);
      setActiveScenarioId(scenarioId);
      setActiveIntervention(null);
      setHistory((prev) => {
        const currentTick = prev[prev.length - 1]?.tick ?? 0;
        return buildInitialHistory(
          currentTick,
          null,
          scenarioId,
          scenario.baseInputs.ambientTemperature
        );
      });
      setAmbientTemp(scenario.baseInputs.ambientTemperature);
    },
    []
  );

  const handleChangeAmbientTemp = useCallback(
    (nextAmbient: number) => {
      setAmbientTemp(nextAmbient);
      setHistory((prev) =>
        prev.map((pt) =>
          computeTelemetryAtTick(pt.tick, activeIntervention, activeScenarioId, nextAmbient)
        )
      );
    },
    [activeIntervention, activeScenarioId]
  );

  const handleApplyIntervention = useCallback(
    (intervention: ActiveIntervention) => {
      const scenario = getScenarioById(activeScenarioId);
      setActiveIntervention(intervention);
      setHistory((prev) => {
        const lastPoint = prev[prev.length - 1] ?? computeTelemetryAtTick(0, null, activeScenarioId, ambientTemp);
        const currentTick = lastPoint.tick;
        const beforeIntervention = prev.slice(0, -1);
        const updatedCurrent = computeTelemetryAtTick(
          currentTick,
          intervention,
          activeScenarioId,
          ambientTemp
        );

        const evalAfter = evaluateCausalModel({
          coolingEfficiency: updatedCurrent.coolingEfficiency,
          motorLoad: updatedCurrent.motorLoad,
          lubrication: updatedCurrent.lubrication,
          operatingSpeed: updatedCurrent.operatingSpeed,
          pressure: updatedCurrent.pressure,
          ambientTemperature: updatedCurrent.ambientTemperature,
        });

        recordAuditEntry({
          scenario: scenario.name,
          action: intervention.label,
          parameterChanges: formatParameterChanges(intervention),
          beforeRisk: lastPoint.failureRisk,
          afterRisk: updatedCurrent.failureRisk,
          explanation: `${evalAfter.topDriver.label} is now the leading factor (${evalAfter.topDriver.riskPoints.toFixed(
            1
          )} pts).`,
        });

        return [...beforeIntervention, updatedCurrent];
      });
    },
    [activeScenarioId, ambientTemp, recordAuditEntry]
  );

  const handleResetScenario = useCallback(() => {
    setActiveIntervention(null);
    setHistory((prev) =>
      prev.map((point) =>
        computeTelemetryAtTick(point.tick, null, activeScenarioId, ambientTemp)
      )
    );
  }, [activeScenarioId, ambientTemp]);

  const handleGenerateReportEntry = useCallback(() => {
    const scenario = getScenarioById(activeScenarioId);
    const point =
      history[history.length - 1] ??
      computeTelemetryAtTick(0, activeIntervention, activeScenarioId, ambientTemp);
    const baseline = computeTelemetryAtTick(point.tick, null, activeScenarioId, ambientTemp);
    const evalCurrent = evaluateCausalModel({
      coolingEfficiency: point.coolingEfficiency,
      motorLoad: point.motorLoad,
      lubrication: point.lubrication,
      operatingSpeed: point.operatingSpeed,
      pressure: point.pressure,
      ambientTemperature: point.ambientTemperature,
    });

    recordAuditEntry({
      scenario: scenario.name,
      action: activeIntervention
        ? `Diagnostic Snapshot (${activeIntervention.label})`
        : 'Diagnostic Snapshot (Baseline)',
      parameterChanges: activeIntervention
        ? formatParameterChanges(activeIntervention)
        : 'Baseline operating envelope',
      beforeRisk: baseline.failureRisk,
      afterRisk: point.failureRisk,
      explanation: `Health ${point.machineHealth.toFixed(1)}%, top causal factor: ${evalCurrent.topDriver.label}.`,
    });
  }, [activeIntervention, activeScenarioId, ambientTemp, history, recordAuditEntry]);

  const handleClearHistory = useCallback(() => {
    setAuditHistory([]);
    void clearServerAuditHistory();
  }, []);

  const handleResetDemoData = useCallback(() => {
    const defaultScenario = getScenarioById('overheating');
    setActiveScenarioId('overheating');
    setActiveIntervention(null);
    setTickSpeedMs(1000);
    setAmbientTemp(defaultScenario.baseInputs.ambientTemperature);
    setHighContrastGlow(true);
    setIsRunning(true);
    setHistory(
      buildInitialHistory(
        0,
        null,
        'overheating',
        defaultScenario.baseInputs.ambientTemperature
      )
    );
    setAuditHistory([]);
    void clearServerAuditHistory();
  }, []);

  const handleStartGuidedDemo = useCallback(() => {
    setDemoStep(0);
    setActiveSection('overview');
    setDemoOpen(true);
  }, []);

  const latest = useMemo(
    () =>
      history[history.length - 1] ??
      computeTelemetryAtTick(0, activeIntervention, activeScenarioId, ambientTemp),
    [history, activeIntervention, activeScenarioId, ambientTemp]
  );

  const alerts = useMemo(() => getSimulatedAlerts(latest), [latest]);

  return (
    <>
      <AnimatePresence>
        {showSplash && <IntroSplash onComplete={handleCompleteSplash} />}
      </AnimatePresence>

      {!authChecked ? (
        <div className="min-h-screen flex items-center justify-center bg-[#060B18] text-slate-200 industrial-grid-bg">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
            <span className="text-xs font-mono text-slate-400">
              Initializing CausalTwin Workspace…
            </span>
          </div>
        </div>
      ) : !user ? (
        <AuthPage onAuthenticated={handleAuthenticated} />
      ) : (
        <div
          className={`min-h-screen flex flex-col bg-[#060B18] text-slate-100 ${
            highContrastGlow ? 'industrial-grid-bg' : ''
          }`}
        >
          <TopNav
            user={user}
            isRunning={isRunning}
            condition={latest.condition}
            alerts={alerts}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNavigate={setActiveSection}
            onSelectScenario={handleSelectScenario}
            onStartDemo={handleStartGuidedDemo}
            onSignOut={handleSignOut}
          />

          <div className="flex-1 flex min-h-0">
            <Sidebar
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
              mobileOpen={mobileMenuOpen}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />

            <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
              <div className="max-w-[1400px] mx-auto space-y-5">
                {activeIntervention && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs">
                    <div className="text-emerald-200">
                      <span className="font-semibold">Active Simulated Intervention:</span>{' '}
                      <span className="font-mono">{activeIntervention.label}</span>
                      <span className="ml-2 text-emerald-300/80">
                        (Applied across Dashboard, Digital Twin, Causal Graph, and Risk Indicators)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetScenario}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-900/90 border border-slate-700 text-slate-200 hover:border-emerald-400/50 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Scenario</span>
                    </button>
                  </div>
                )}

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSection}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {activeSection === 'overview' && (
                      <OverviewPage
                        history={history}
                        latest={latest}
                        alerts={alerts}
                        isRunning={isRunning}
                        activeScenarioId={activeScenarioId}
                        auditHistory={auditHistory}
                        onSelectScenario={handleSelectScenario}
                        onStart={handleStart}
                        onPause={handlePause}
                        onReset={handleReset}
                        onNavigate={setActiveSection}
                      />
                    )}

                    {activeSection === 'digital-twin' && (
                      <DigitalTwinPage
                        latest={latest}
                        onApplyLiveOverride={handleApplyIntervention}
                        onResetOverride={handleResetScenario}
                      />
                    )}

                    {activeSection === 'causal-explorer' && (
                      <CausalExplorerPage latest={latest} onNavigate={setActiveSection} />
                    )}

                    {activeSection === 'what-if' && (
                      <WhatIfSimulatorPage
                        latest={latest}
                        activeIntervention={activeIntervention}
                        onApplyIntervention={handleApplyIntervention}
                        onResetScenario={handleResetScenario}
                      />
                    )}

                    {activeSection === 'recommendations' && (
                      <AIRecommendationsPage
                        latest={latest}
                        activeIntervention={activeIntervention}
                        onApplyIntervention={handleApplyIntervention}
                        onResetScenario={handleResetScenario}
                      />
                    )}

                    {activeSection === 'data-monitor' && (
                      <DataMonitorPage
                        history={history}
                        latest={latest}
                        alerts={alerts}
                        isRunning={isRunning}
                        onStart={handleStart}
                        onPause={handlePause}
                        onReset={handleReset}
                        onSimulateAnomaly={handleApplyIntervention}
                        onClearAnomaly={handleResetScenario}
                      />
                    )}

                    {activeSection === 'reports' && (
                      <ReportsPage
                        latest={latest}
                        activeScenarioId={activeScenarioId}
                        activeIntervention={activeIntervention}
                        auditHistory={auditHistory}
                        onGenerateReportEntry={handleGenerateReportEntry}
                        onClearHistory={handleClearHistory}
                        onResetDemo={handleResetDemoData}
                      />
                    )}

                    {activeSection === 'settings' && (
                      <SettingsPage
                        user={user}
                        onUserUpdated={setUser}
                        tickSpeedMs={tickSpeedMs}
                        onChangeTickSpeed={setTickSpeedMs}
                        ambientTemp={ambientTemp}
                        onChangeAmbientTemp={handleChangeAmbientTemp}
                        activeScenarioId={activeScenarioId}
                        onSelectScenario={handleSelectScenario}
                        highContrastGlow={highContrastGlow}
                        onToggleGlow={setHighContrastGlow}
                        onResetDemoData={handleResetDemoData}
                        onSignOut={handleSignOut}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </main>
          </div>

          <GuidedDemoOverlay
            isOpen={demoOpen}
            stepIndex={demoStep}
            latest={latest}
            onChangeStep={setDemoStep}
            onNavigate={setActiveSection}
            onSelectScenario={handleSelectScenario}
            onApplyIntervention={handleApplyIntervention}
            onClose={() => setDemoOpen(false)}
          />

          <CausalAssistant
            latest={latest}
            alerts={alerts}
            isRunning={isRunning}
            activeScenarioId={activeScenarioId}
            activeIntervention={activeIntervention}
            onNavigate={setActiveSection}
          />
        </div>
      )}
    </>
  );
}
