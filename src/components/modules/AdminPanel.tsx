import React, { useEffect, useState } from 'react';
import { Check, Database, Shield, UserX, X } from 'lucide-react';
import type { AppSettings, UserProfile, UserRole, UserStatus } from '../../lib/types';

interface AdminPanelProps {
  users: UserProfile[];
  currentUserId: string;
  settings: AppSettings;
  onUpdateUser: (uid: string, patch: { role?: UserRole; status?: UserStatus }) => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  users,
  currentUserId,
  settings,
  onUpdateUser,
  onUpdateSettings,
  onSeedDemo,
  seeding,
}) => {
  const [domainsText, setDomainsText] = useState(settings.allowedDomains.join('\n'));
  const [mocDays, setMocDays] = useState(settings.mocOverdueDays);
  const [swTarget, setSwTarget] = useState(settings.swDiversionTargetPct);
  const [swAlert, setSwAlert] = useState(settings.swStorageAlertDays);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDomainsText(settings.allowedDomains.join('\n'));
    setMocDays(settings.mocOverdueDays);
    setSwTarget(settings.swDiversionTargetPct);
    setSwAlert(settings.swStorageAlertDays);
  }, [settings]);

  const pendingUsers = users.filter((u) => u.status === 'pending');
  const otherUsers = users.filter((u) => u.status !== 'pending');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const cleanedDomains = domainsText
        .split(/[\n,]+/)
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean)
        .map((d) => (d.startsWith('@') ? d : `@${d}`));
      await onUpdateSettings({
        allowedDomains: cleanedDomains.length > 0 ? cleanedDomains : settings.allowedDomains,
        mocOverdueDays: Number(mocDays) || 30,
        swDiversionTargetPct: Number(swTarget) || 30,
        swStorageAlertDays: Number(swAlert) || 90,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Admin User Management & Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Approve pending registrations, assign RBAC roles, and configure portal thresholds
          </p>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={onSeedDemo}
          className="inline-flex shrink-0 items-center gap-2 rounded-md bg-[#0B192C] px-4 py-2 text-xs font-medium text-white hover:bg-[#132742] disabled:opacity-60"
        >
          <Database className="h-4 w-4" />
          {seeding ? 'Seeding Sample Data...' : 'Load Sample Demo Data'}
        </button>
      </div>

      {/* Pending Approvals Queue */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Approval Queue ({pendingUsers.length})
            </h2>
          </div>
        </div>
        {pendingUsers.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            No pending user registrations at this time.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingUsers.map((u) => (
              <div
                key={u.uid}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{u.displayName}</div>
                  <div className="text-xs text-slate-500">
                    {u.email} · {u.department || 'General'} · {u.jobTitle || 'Personnel'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.uid, { status: 'approved', role: 'viewer' })}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve as Viewer
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.uid, { status: 'approved', role: 'staff' })}
                    className="inline-flex items-center gap-1 rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0369A1]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve as Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.uid, { status: 'rejected' })}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* All Users Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Directory & Role Assignments ({otherUsers.length})
          </h2>
        </div>
        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Department</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {otherUsers.map((u) => {
                const isSelf = u.uid === currentUserId;
                return (
                  <tr key={u.uid} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {u.displayName} {isSelf && <span className="text-slate-400">(You)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                    <td className="px-4 py-2.5 text-slate-600">{u.department || '—'}</td>
                    <td className="px-4 py-2.5 capitalize">
                      <span
                        className={
                          u.status === 'approved'
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-red-700'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) =>
                          onUpdateUser(u.uid, { role: e.target.value as UserRole })
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-50"
                      >
                        <option value="viewer">Viewer (Read-Only)</option>
                        <option value="staff">Staff (Create / Edit / Upload)</option>
                        <option value="admin">Admin (Full + Delete)</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {!isSelf && u.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUser(u.uid, { status: 'revoked' })}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                        >
                          <UserX className="h-3 w-3" />
                          Revoke
                        </button>
                      )}
                      {!isSelf && u.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUser(u.uid, { status: 'approved' })}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Re-Approve
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Domain Allowlist & Operational Thresholds */}
      <form
        onSubmit={handleSaveSettings}
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Allowed Company Email Domains</h2>
          <p className="mt-1 text-xs text-slate-500">
            Strictly enforced as @oceanstarelite.com across authentication and Firestore rules.
          </p>
          <textarea
            rows={5}
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
            className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Editable Alert Thresholds</h2>
          <p className="mt-1 text-xs text-slate-500">
            Dynamically drives MOC overdue ageing and Scheduled Waste alerts across all dashboards.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                MOC Overdue (days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={mocDays}
                onChange={(e) => setMocDays(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                SW 3R Target (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={swTarget}
                onChange={(e) => setSwTarget(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                SW Storage Alert (d)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={swAlert}
                onChange={(e) => setSwAlert(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
              />
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-md bg-[#0284C7] px-4 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:opacity-60"
            >
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
