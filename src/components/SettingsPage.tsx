import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  LogOut,
  RotateCcw,
  Shield,
  Sliders,
  User,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { changeLocalPassword, updateUserProfile } from '../lib/authClient';
import { isSupabaseConfigured } from '../lib/supabase';
import { PRESET_SCENARIOS } from '../simulation/scenarios';
import { AuthUser, ScenarioId } from '../types/telemetry';

interface SettingsPageProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  tickSpeedMs: number;
  onChangeTickSpeed: (ms: number) => void;
  ambientTemp: number;
  onChangeAmbientTemp: (temp: number) => void;
  activeScenarioId: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  highContrastGlow: boolean;
  onToggleGlow: (enabled: boolean) => void;
  onResetDemoData: () => void;
  onSignOut: () => void;
}

export function SettingsPage({
  user,
  onUserUpdated,
  tickSpeedMs,
  onChangeTickSpeed,
  ambientTemp,
  onChangeAmbientTemp,
  activeScenarioId,
  onSelectScenario,
  highContrastGlow,
  onToggleGlow,
  onResetDemoData,
  onSignOut,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(user.name);
  const [roleTitle, setRoleTitle] = useState(user.role);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);

  const [notifyCritical, setNotifyCritical] = useState(true);
  const [notifyWarning, setNotifyWarning] = useState(true);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    const res = await updateUserProfile(displayName.trim(), roleTitle.trim());
    if (res.user) {
      onUserUpdated(res.user);
      setProfileMsg('Profile settings saved.');
    } else {
      setProfileErr(res.error ?? 'Could not save profile.');
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    setPwdErr(null);
    const res = await changeLocalPassword(currentPassword, newPassword);
    if (res.ok) {
      setPwdMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    } else {
      setPwdErr(res.error ?? 'Could not update password.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage operator profile, account security, notification rules, and simulation
            parameters.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500/15 border border-rose-500/35 text-rose-200 hover:bg-rose-500/25 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Profile Information */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800/80">
            <User className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">Profile Information</h2>
          </div>

          {profileMsg && (
            <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileMsg}</span>
            </div>
          )}
          {profileErr && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {profileErr}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="set-email" className="block text-slate-400 mb-1">
                Account Email
              </label>
              <input
                id="set-email"
                type="email"
                value={user.email}
                disabled
                className="w-full h-9 px-3 rounded-lg bg-slate-900/50 border border-slate-800 text-slate-400 font-mono"
              />
            </div>
            <div>
              <label htmlFor="set-name" className="block text-slate-300 mb-1">
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label htmlFor="set-role" className="block text-slate-300 mb-1">
                Engineering Role
              </label>
              <input
                id="set-role"
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-[#060B18] hover:bg-cyan-400 transition-colors"
          >
            Save Profile
          </button>
        </form>

        {/* Account & Security */}
        <form
          onSubmit={handlePasswordChange}
          className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Account Settings</h2>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Auth: {isSupabaseConfigured ? 'Supabase' : 'Encrypted Session'}
            </span>
          </div>

          {pwdMsg && (
            <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
              {pwdMsg}
            </div>
          )}
          {pwdErr && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {pwdErr}
            </div>
          )}

          <div className="space-y-3 text-xs">
            {!isSupabaseConfigured && (
              <div>
                <label htmlFor="set-curr-pwd" className="block text-slate-300 mb-1">
                  Current Password
                </label>
                <input
                  id="set-curr-pwd"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            )}
            <div>
              <label htmlFor="set-new-pwd" className="block text-slate-300 mb-1">
                New Password
              </label>
              <input
                id="set-new-pwd"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, letters + numbers"
                className="w-full h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-slate-100 hover:border-cyan-500/40 transition-colors"
          >
            Update Password
          </button>
        </form>

        {/* Simulation & Theme Preferences */}
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800/80">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Simulation &amp; Interface Preferences
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label htmlFor="set-scenario" className="block text-slate-300 mb-1.5">
                Active Preset Scenario
              </label>
              <select
                id="set-scenario"
                value={activeScenarioId}
                onChange={(e) => onSelectScenario(e.target.value as ScenarioId)}
                className="w-full h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              >
                {PRESET_SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="set-speed" className="text-slate-300">
                  Telemetry Sampling Interval
                </label>
                <span className="font-mono text-cyan-300">{tickSpeedMs} ms</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Fast (0.5s)', ms: 500 },
                  { label: 'Standard (1.0s)', ms: 1000 },
                  { label: 'Slow (2.0s)', ms: 2000 },
                ].map((opt) => (
                  <button
                    key={opt.ms}
                    type="button"
                    onClick={() => onChangeTickSpeed(opt.ms)}
                    className={`py-2 rounded-lg border font-medium transition-colors ${
                      tickSpeedMs === opt.ms
                        ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="set-ambient" className="text-slate-300">
                  Ambient Plant Temperature Baseline
                </label>
                <span className="font-mono text-cyan-300">{ambientTemp.toFixed(1)} °C</span>
              </div>
              <input
                id="set-ambient"
                type="range"
                min={14}
                max={38}
                step={0.5}
                value={ambientTemp}
                onChange={(e) => onChangeAmbientTemp(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg bg-slate-900/70 border border-slate-800 px-3.5 py-2.5 cursor-pointer">
              <span className="text-slate-200">High-Contrast Industrial Grid Backdrop</span>
              <input
                type="checkbox"
                checked={highContrastGlow}
                onChange={(e) => onToggleGlow(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>
          </div>
        </div>

        {/* Notifications & Demo Reset */}
        <div className="rounded-xl bg-[#0D162B]/80 backdrop-blur-md border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-800/80">
            <Bell className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white">
              Notification Preferences &amp; Demo Reset
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between rounded-lg bg-slate-900/70 border border-slate-800 px-3.5 py-2.5 cursor-pointer">
              <span className="text-slate-200">Highlight Critical Failure Risk Alerts (&ge; 50%)</span>
              <input
                type="checkbox"
                checked={notifyCritical}
                onChange={(e) => setNotifyCritical(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg bg-slate-900/70 border border-slate-800 px-3.5 py-2.5 cursor-pointer">
              <span className="text-slate-200">Show Warning Threshold Advisories</span>
              <input
                type="checkbox"
                checked={notifyWarning}
                onChange={(e) => setNotifyWarning(e.target.checked)}
                className="accent-cyan-400"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-800/80 space-y-3">
            <div className="text-xs text-slate-400">
              Restore default scenario, clear applied interventions, and reset audit history.
            </div>

            {!confirmResetOpen ? (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-500/40 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            ) : (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 p-3 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Confirm resetting simulation state and clearing demo audit history?</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmResetOpen(false);
                    }}
                    className="px-3 py-1.5 rounded bg-amber-500 text-[#060B18] font-semibold hover:bg-amber-400"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
