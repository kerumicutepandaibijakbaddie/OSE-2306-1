import React, { useMemo, useState } from 'react';
import { Download, Edit2, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeLegalSummary } from '../../lib/calculations';
import { LEGAL_DOC_REF, LEGAL_DOC_REV, LEGAL_DOMAINS, PROJECT_TITLE } from '../../lib/constants';
import {
  LEGAL_TEMPLATE_HEADERS,
  mapSheetNameToLegalDomain,
  parseLegalRows,
} from '../../lib/excelParsers';
import { exportToCsv } from '../../lib/exportCsv';
import type { ComplianceStatus, LegalDomain, LegalRecord } from '../../lib/types';
import { CompanyLogo } from '../CompanyLogo';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface LegalModuleProps {
  records: LegalRecord[];
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSave: (record: LegalRecord, id?: string) => Promise<void>;
  onBulkImport: (rows: LegalRecord[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type TabKey = 'COVER PAGE' | 'LIST OF LEGISLATION' | LegalDomain;

const ALL_TABS: TabKey[] = ['COVER PAGE', 'LIST OF LEGISLATION', ...LEGAL_DOMAINS];

const STATUS_STYLE: Record<ComplianceStatus, string> = {
  Compliant: 'text-emerald-700 font-semibold',
  'Partially Compliant': 'text-amber-700 font-semibold',
  'Non-Compliant': 'text-red-700 font-semibold',
  'Not Applicable': 'text-slate-500',
  'Pending Review': 'text-sky-700 font-medium',
};

const EMPTY_LEGAL: LegalRecord = {
  no: '',
  domain: 'SAFETY & SECURITY',
  legislationTitle: '',
  citation: '',
  applicableSection: '',
  requirementSummary: '',
  agency: 'DOSH',
  complianceStatus: 'Pending Review',
  eocRemarks: '',
  owner: 'HSE Manager',
  lastReviewDate: new Date().toISOString().slice(0, 10),
  nextReviewDate: '',
};

export const LegalModule: React.FC<LegalModuleProps> = ({
  records,
  canEdit,
  canDelete,
  globalSearch,
  onSave,
  onBulkImport,
  onDelete,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('LIST OF LEGISLATION');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplianceStatus>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<LegalRecord>(EMPTY_LEGAL);
  const [deleteTarget, setDeleteTarget] = useState<LegalRecord | null>(null);

  const summary = useMemo(() => computeLegalSummary(records), [records]);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (activeTab !== 'COVER PAGE' && activeTab !== 'LIST OF LEGISLATION' && r.domain !== activeTab) {
        return false;
      }
      if (statusFilter !== 'ALL' && r.complianceStatus !== statusFilter) return false;
      if (!q) return true;
      return [r.no, r.legislationTitle, r.citation, r.agency, r.eocRemarks, r.owner]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [records, activeTab, statusFilter, globalSearch]);

  const handleExport = () => {
    exportToCsv(
      `${LEGAL_DOC_REF}_Legal_Register_2026.csv`,
      [
        'No.',
        'Domain',
        'Legislation Title',
        'Citation',
        'Applicable Section',
        'Agency',
        'Compliance Status (EOC)',
        'EOC Remarks',
        'Owner',
        'Last Review',
        'Next Review',
      ],
      filtered.map((r) => [
        r.no,
        r.domain,
        r.legislationTitle,
        r.citation,
        r.applicableSection,
        r.agency,
        r.complianceStatus,
        r.eocRemarks,
        r.owner,
        r.lastReviewDate,
        r.nextReviewDate,
      ]),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({ ...form, updatedAt: new Date().toISOString() }, editingId);
    setDrawerOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Legal & Regulatory Register 2026
          </h1>
          <p className="mt-1 font-data text-xs text-slate-500">
            {LEGAL_DOC_REF} · {LEGAL_DOC_REV} · LEGAL REGISTER 2026.xlsx
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0284C7] bg-sky-50 px-3.5 py-2 text-xs font-medium text-[#0284C7] hover:bg-sky-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Excel (.xlsx)
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingId(undefined);
                setForm({
                  ...EMPTY_LEGAL,
                  domain:
                    activeTab !== 'COVER PAGE' && activeTab !== 'LIST OF LEGISLATION'
                      ? activeTab
                      : 'SAFETY & SECURITY',
                });
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Record (Manual)
            </button>
          )}
        </div>
      </div>

      {/* Compliance KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Overall Score</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.score}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Compliant</div>
          <div className="mt-1 font-data text-2xl font-semibold text-emerald-600">
            {summary.compliant}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Partial</div>
          <div className="mt-1 font-data text-2xl font-semibold text-amber-600">
            {summary.partial}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Non-Compliant</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">
            {summary.nonCompliant}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Pending Review</div>
          <div className="mt-1 font-data text-2xl font-semibold text-[#0284C7]">
            {summary.pendingReview}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Not Applicable</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-500">
            {summary.notApplicable}
          </div>
        </div>
      </div>

      {/* 9-Sheet Tab Strip */}
      <div className="hsse-scroll overflow-x-auto border-b border-slate-200">
        <div className="flex min-w-max items-center gap-1 pb-2">
          {ALL_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0B192C] text-white'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'COVER PAGE' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="border-b border-slate-200 pb-5">
              <CompanyLogo variant="light" showSubline />
            </div>
            <h2 className="mt-5 text-xl font-semibold text-slate-900">
              Legal & Other Requirements Register
            </h2>
            <p className="mt-1 text-sm text-slate-600">{PROJECT_TITLE}</p>

            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Document Reference</dt>
                <dd className="mt-0.5 font-data font-semibold text-slate-900">{LEGAL_DOC_REF}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Revision / Year</dt>
                <dd className="mt-0.5 font-data font-semibold text-slate-900">{LEGAL_DOC_REV}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Regulatory Domains</dt>
                <dd className="mt-0.5 font-medium text-slate-900">7 Active Domains</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Total Register Items</dt>
                <dd className="mt-0.5 font-data font-semibold text-slate-900">{summary.total}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Compliance Score Across 7 Domains
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.byDomain.map((d) => ({
                    name: d.domain.replace(' REQUIREMENTS', '').slice(0, 12),
                    score: d.score,
                  }))}
                  layout="vertical"
                  margin={{ left: 6, right: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <YAxis dataKey="name" type="category" width={92} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: unknown) => [`${v}%`, 'Score']} />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]}>
                    {summary.byDomain.map((d, i) => (
                      <Cell
                        key={i}
                        fill={d.score >= 85 ? '#10B981' : d.score >= 60 ? '#F59E0B' : '#EF4444'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-700">
              {activeTab} · <span className="font-data">{filtered.length}</span> records
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ComplianceStatus)}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="Compliant">Compliant</option>
              <option value="Partially Compliant">Partially Compliant</option>
              <option value="Non-Compliant">Non-Compliant</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Not Applicable">Not Applicable</option>
            </select>
          </div>
          <div className="hsse-scroll overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-2.5">No.</th>
                  <th className="px-3 py-2.5">Domain</th>
                  <th className="px-3 py-2.5">Legislation / Standard</th>
                  <th className="px-3 py-2.5">Applicable Section</th>
                  <th className="px-3 py-2.5">Agency</th>
                  <th className="px-3 py-2.5">EOC Status</th>
                  <th className="px-3 py-2.5">Remarks</th>
                  <th className="px-3 py-2.5">Owner</th>
                  <th className="px-3 py-2.5">Next Review</th>
                  {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 10 : 9} className="px-6 py-12 text-center text-slate-500">
                      No regulatory items found for this view.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id || `${r.domain}-${r.no}`} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {r.no}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-slate-600">
                        {r.domain}
                      </td>
                      <td className="max-w-[260px] px-3 py-2.5">
                        <div className="font-medium text-slate-900">{r.legislationTitle}</div>
                        <div className="text-[11px] text-slate-500">{r.citation}</div>
                      </td>
                      <td className="max-w-[180px] px-3 py-2.5 text-slate-600">
                        {r.applicableSection}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">{r.agency}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className={STATUS_STYLE[r.complianceStatus]}>{r.complianceStatus}</span>
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2.5 text-slate-600">
                        {r.eocRemarks || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">{r.owner}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {r.nextReviewDate || '—'}
                      </td>
                      {canEdit && (
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(r.id);
                              setForm({ ...r });
                              setDrawerOpen(true);
                            }}
                            className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70"
                            title="Update EOC"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && r.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Delete (Admin only)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EOC Update Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Update Evaluation of Compliance (EOC)' : 'Add Legal Requirement'}
        subtitle={`${LEGAL_DOC_REF} · ${LEGAL_DOC_REV}`}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Ref No.</label>
              <input
                required
                value={form.no}
                onChange={(e) => setForm({ ...form, no: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Domain</label>
              <select
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value as LegalDomain })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                {LEGAL_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Legislation Title</label>
            <input
              required
              value={form.legislationTitle}
              onChange={(e) => setForm({ ...form, legislationTitle: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Citation</label>
              <input
                value={form.citation}
                onChange={(e) => setForm({ ...form, citation: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Agency</label>
              <input
                value={form.agency}
                onChange={(e) => setForm({ ...form, agency: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Applicable Section</label>
            <input
              value={form.applicableSection}
              onChange={(e) => setForm({ ...form, applicableSection: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Compliance Status (EOC)</label>
            <select
              value={form.complianceStatus}
              onChange={(e) =>
                setForm({ ...form, complianceStatus: e.target.value as ComplianceStatus })
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            >
              <option value="Compliant">Compliant</option>
              <option value="Partially Compliant">Partially Compliant</option>
              <option value="Non-Compliant">Non-Compliant</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Not Applicable">Not Applicable</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">EOC Remarks / Evidence</label>
            <textarea
              rows={3}
              value={form.eocRemarks}
              onChange={(e) => setForm({ ...form, eocRemarks: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Owner</label>
              <input
                value={form.owner}
                onChange={(e) => setForm({ ...form, owner: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Last Review</label>
              <input
                type="date"
                value={form.lastReviewDate}
                onChange={(e) => setForm({ ...form, lastReviewDate: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Next Review</label>
              <input
                type="date"
                value={form.nextReviewDate}
                onChange={(e) => setForm({ ...form, nextReviewDate: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              Save Compliance Update
            </button>
          </div>
        </form>
      </SlideDrawer>

      <ExcelUploadModal<LegalRecord>
        open={uploadOpen}
        title="Bulk Upload Legal Register 2026 (.xlsx)"
        subtitle="Supports single-sheet upload or automatic multi-sheet import across all 7 regulatory domains"
        templateFilename={`${LEGAL_DOC_REF}_Legal_Register_Template.xlsx`}
        templateSheetName="SAFETY & SECURITY"
        templateHeaders={LEGAL_TEMPLATE_HEADERS}
        templateSampleRow={[
          'S-01',
          'SAFETY & SECURITY',
          'Occupational Safety and Health Act 1994 (Amendment 2022)',
          'Act 514',
          'Section 15 - General Duties of Employers',
          'DOSH',
          'Compliant',
          'Verified during Q2 2026 audit',
          'HSE Manager',
          '2026-06-15',
          '2027-06-15',
        ]}
        preferredSheetHints={['safety', 'list', 'health', 'environment']}
        allowMultiSheetImport
        multiSheetFilter={(sn) => !!mapSheetNameToLegalDomain(sn)}
        previewColumns={[
          { key: 'no', label: 'No.' },
          { key: 'domain', label: 'Domain' },
          { key: 'legislationTitle', label: 'Legislation' },
          { key: 'agency', label: 'Agency' },
          { key: 'complianceStatus', label: 'Status' },
        ]}
        parseSheet={(rows, sn) =>
          parseLegalRows(rows, mapSheetNameToLegalDomain(sn) || 'SAFETY & SECURITY')
        }
        onImport={onBulkImport}
        onClose={() => setUploadOpen(false)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Legal Item to Trash"
        description={`Move "${deleteTarget?.legislationTitle}" from ${LEGAL_DOC_REF} to Admin Trash?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.id) await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
