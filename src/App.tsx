/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut as fbSignOut, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { AppShell } from './components/AppShell';
import { AuthPortal } from './components/AuthPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveOverview } from './components/ExecutiveOverview';
import { LandingPage } from './components/LandingPage';
import { QuickAddMenu } from './components/QuickAddMenu';
import { ToastProvider, useToast } from './components/ToastContext';
import { ActivityLogsPanel } from './components/modules/ActivityLogsPanel';
import { AdminPanel } from './components/modules/AdminPanel';
import { IncidentsModule } from './components/modules/IncidentsModule';
import { LeadingIndicatorModule } from './components/modules/LeadingIndicatorModule';
import { LegalModule } from './components/modules/LegalModule';
import { MocModule } from './components/modules/MocModule';
import { PerformanceModule } from './components/modules/PerformanceModule';
import { ScheduledWasteModule } from './components/modules/ScheduledWasteModule';
import { TrainingModule } from './components/modules/TrainingModule';
import { TrashPanel } from './components/modules/TrashPanel';
import {
  BOOTSTRAP_ADMIN_EMAILS,
  DEFAULT_SETTINGS,
  DEFAULT_SW_REF_DATA,
  DOMAIN_ERROR_MESSAGE,
  MODULE_ROUTES,
  REQUIRED_COMPANY_DOMAIN,
  routeToModule,
} from './lib/constants';
import {
  SEED_INCIDENTS,
  SEED_KPI_DEFS,
  SEED_LEADING,
  SEED_LEGAL,
  SEED_MOC,
  SEED_PERFORMANCE,
  SEED_SW_MOVEMENTS,
  SEED_TRAINING,
  seedDemoDataToFirestore,
} from './lib/demoSeed';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import type {
  ActivityActionType,
  ActivityLogRecord,
  AppSettings,
  HsePerformanceRecord,
  IncidentRecord,
  KpiDefinitionRecord,
  LeadingIndicatorRecord,
  LegalRecord,
  MocRecord,
  NavModuleId,
  SwMovementRecord,
  SwRefDataRecord,
  TrainingRoleRecord,
  TrashRecord,
  UserProfile,
  UserRole,
  UserStatus,
} from './lib/types';

const ADMIN_ONLY_MODULES: NavModuleId[] = ['admin', 'logs', 'trash'];
const BATCH_CHUNK_SIZE = 450;

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (k === 'id' || v === undefined) return;
    out[k] = v;
  });
  return out;
}

function getRecordRefLabel(colName: string, rec: Record<string, unknown>, id: string): string {
  switch (colName) {
    case 'incidents':
      return String(rec.referenceNumber || rec.location || id);
    case 'hse_performance':
      return String(rec.indicator || rec.no || id);
    case 'kpi_definitions':
      return String(rec.fpsoNo || rec.indicator || id);
    case 'legal_register':
      return String(rec.legislationTitle || rec.no || id);
    case 'moc_records':
      return String(rec.mocNumber || rec.title || id);
    case 'sw_movements':
      return `${String(rec.swCode || 'SW')} · ${String(rec.date || id)}`;
    case 'sw_ref_data':
      return String(rec.swCode || id);
    case 'leading_indicators':
      return String(rec.activity || rec.no || id);
    case 'training_matrix':
      return String(rec.roleTitle || id);
    default:
      return id;
  }
}

function isOceanStarEmail(email: string | null | undefined): boolean {
  const e = (email || '').trim().toLowerCase();
  return e.endsWith(REQUIRED_COMPANY_DOMAIN) && e.length > REQUIRED_COMPANY_DOMAIN.length;
}

function isBootstrapAdminEmail(email: string | null | undefined): boolean {
  const e = (email || '').trim().toLowerCase();
  return BOOTSTRAP_ADMIN_EMAILS.map((b) => b.toLowerCase()).includes(e);
}

function PortalRoot() {
  const { showToast } = useToast();
  const loggedLoginSessionRef = useRef<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [activeModule, setActiveModule] = useState<NavModuleId>(
    () => routeToModule(window.location.pathname) || 'overview',
  );
  const [globalSearch, setGlobalSearch] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Operational collections
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [trashItems, setTrashItems] = useState<TrashRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [performance, setPerformance] = useState<HsePerformanceRecord[]>([]);
  const [kpiDefs, setKpiDefs] = useState<KpiDefinitionRecord[]>([]);
  const [legal, setLegal] = useState<LegalRecord[]>([]);
  const [mocRecords, setMocRecords] = useState<MocRecord[]>([]);
  const [swMovements, setSwMovements] = useState<SwMovementRecord[]>([]);
  const [swRefData, setSwRefData] = useState<SwRefDataRecord[]>(DEFAULT_SW_REF_DATA);
  const [leading, setLeading] = useState<LeadingIndicatorRecord[]>([]);
  const [training, setTraining] = useState<TrainingRoleRecord[]>([]);

  const pushPath = useCallback((nextPath: string, replace = false) => {
    const clean = nextPath || '/';
    if (window.location.pathname !== clean) {
      if (replace) window.history.replaceState({}, '', clean);
      else window.history.pushState({}, '', clean);
    }
    setPathname(clean);
  }, []);

  const navigateToModule = useCallback(
    (mod: NavModuleId) => {
      if (ADMIN_ONLY_MODULES.includes(mod) && profile?.role !== 'admin') {
        setActiveModule('overview');
        pushPath(MODULE_ROUTES.overview, true);
        return;
      }
      setActiveModule(mod);
      pushPath(MODULE_ROUTES[mod]);
    },
    [profile?.role, pushPath],
  );

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const next = window.location.pathname || '/';
      setPathname(next);
      const mapped = routeToModule(next);
      if (mapped) setActiveModule(mapped);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Admin-only route guard
  useEffect(() => {
    if (!profile || profile.status !== 'approved') return;
    if (ADMIN_ONLY_MODULES.includes(activeModule) && profile.role !== 'admin') {
      setActiveModule('overview');
      pushPath(MODULE_ROUTES.overview, true);
    }
  }, [profile, activeModule, pushPath]);

  useEffect(() => {
    void testConnection();
  }, []);

  const fetchCollection = useCallback(async <T,>(name: string, maxDocs = 500): Promise<T[]> => {
    try {
      const snap = await getDocs(query(collection(db, name), limit(maxDocs)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
    } catch (err) {
      console.warn(`Could not read ${name}:`, err);
      return [];
    }
  }, []);

  const logActivity = useCallback(
    async (
      actionType: ActivityActionType,
      module: string,
      recordId: string,
      details: string,
      actorOverride?: UserProfile,
    ) => {
      const actor = actorOverride || profile;
      if (!actor) return;
      const entry: ActivityLogRecord = {
        timestamp: new Date().toISOString(),
        userEmail: actor.email,
        userName: actor.displayName,
        role: actor.role,
        actionType,
        module,
        recordId,
        details,
      };
      if (previewMode) {
        setActivityLogs((prev) => [{ ...entry, id: `prev_log_${Date.now()}_${Math.random()}` }, ...prev]);
        return;
      }
      try {
        await addDoc(collection(db, 'activity_logs'), entry);
        if (actor.role === 'admin') {
          setActivityLogs((prev) => [{ ...entry, id: `local_${Date.now()}` }, ...prev]);
        }
      } catch (err) {
        console.warn('Activity log write skipped:', err);
      }
    },
    [profile, previewMode],
  );

  const loadUserProfile = useCallback(
    async (user: User) => {
      if (!isOceanStarEmail(user.email)) {
        showToast(DOMAIN_ERROR_MESSAGE, 'error');
        await fbSignOut(auth);
        setProfile(null);
        return;
      }

      setProfileLoading(true);
      try {
        const ref = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        const isOwnerEmail = isBootstrapAdminEmail(user.email);
        const now = new Date().toISOString();

        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          if (isOwnerEmail && (data.role !== 'admin' || data.status !== 'approved')) {
            const promoted: UserProfile = {
              ...data,
              role: 'admin',
              status: 'approved',
              updatedAt: now,
              approvedBy: 'system',
            };
            await setDoc(ref, promoted, { merge: true }).catch(() => {});
            setProfile(promoted);
          } else {
            setProfile(data);
          }
        } else {
          const created: UserProfile = {
            uid: user.uid,
            email: (user.email || '').toLowerCase(),
            displayName: user.displayName || user.email?.split('@')[0] || 'User',
            department: 'HSE',
            jobTitle: isOwnerEmail ? 'Portal Administrator' : 'Project Personnel',
            role: isOwnerEmail ? 'admin' : 'staff',
            status: isOwnerEmail ? 'approved' : 'pending',
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(ref, created);
          setProfile(created);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      } finally {
        setProfileLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        void loadUserProfile(user);
      } else {
        loggedLoginSessionRef.current = null;
        setProfile(null);
        setAllUsers([]);
        setActivityLogs([]);
        setTrashItems([]);
      }
    });
    return unsub;
  }, [loadUserProfile]);

  const loadAllPortalData = useCallback(
    async (userProfile: UserProfile) => {
      if (userProfile.status !== 'approved') return;

      try {
        const sSnap = await getDoc(doc(db, 'settings', 'app'));
        if (sSnap.exists()) {
          setSettings({ ...DEFAULT_SETTINGS, ...(sSnap.data() as Partial<AppSettings>) });
        }
      } catch {
        // default settings apply
      }

      const [inc, perf, defs, leg, moc, sw, swRef, lead, train] = await Promise.all([
        fetchCollection<IncidentRecord>('incidents'),
        fetchCollection<HsePerformanceRecord>('hse_performance'),
        fetchCollection<KpiDefinitionRecord>('kpi_definitions'),
        fetchCollection<LegalRecord>('legal_register'),
        fetchCollection<MocRecord>('moc_records'),
        fetchCollection<SwMovementRecord>('sw_movements'),
        fetchCollection<SwRefDataRecord>('sw_ref_data'),
        fetchCollection<LeadingIndicatorRecord>('leading_indicators'),
        fetchCollection<TrainingRoleRecord>('training_matrix'),
      ]);

      setIncidents(inc);
      setPerformance(perf);
      setKpiDefs(defs);
      setLegal(leg);
      setMocRecords(moc);
      setSwMovements(sw);
      setSwRefData(swRef.length > 0 ? swRef : DEFAULT_SW_REF_DATA);
      setLeading(lead);
      setTraining(train);

      if (userProfile.role === 'admin') {
        const [usersList, logsList, trashList] = await Promise.all([
          fetchCollection<UserProfile>('users'),
          fetchCollection<ActivityLogRecord>('activity_logs', 1000),
          fetchCollection<TrashRecord>('trash', 500),
        ]);
        setAllUsers(usersList);
        setActivityLogs(logsList);
        setTrashItems(trashList);
      }
    },
    [fetchCollection],
  );

  useEffect(() => {
    if (profile && profile.status === 'approved' && !previewMode) {
      void loadAllPortalData(profile);
      if (loggedLoginSessionRef.current !== profile.uid) {
        loggedLoginSessionRef.current = profile.uid;
        void logActivity(
          'LOGIN',
          'Auth',
          profile.uid,
          `Signed in to OSE HSSE FPSO SEPAT Portal (${profile.email})`,
          profile,
        );
      }
      if (pathname === '/' || pathname === '/login') {
        setActiveModule('overview');
        pushPath(MODULE_ROUTES.overview, true);
      }
    }
  }, [profile, previewMode, loadAllPortalData, logActivity, pathname, pushPath]);

  const enterPreviewMode = useCallback(() => {
    const ts = new Date().toISOString();
    const previewAdmin: UserProfile = {
      uid: 'preview-admin',
      email: 'khairumi.kasim@oceanstarelite.com',
      displayName: 'Khairumi Kasim (Preview)',
      department: 'HSE',
      jobTitle: 'Portal Administrator',
      role: 'admin',
      status: 'approved',
      createdAt: ts,
      updatedAt: ts,
    };
    setPreviewMode(true);
    setProfile(previewAdmin);
    setIncidents(SEED_INCIDENTS.map((r, i) => ({ ...r, id: `prev_inc_${i + 1}` })));
    setPerformance(SEED_PERFORMANCE.map((r, i) => ({ ...r, id: `prev_perf_${i + 1}` })));
    setKpiDefs(SEED_KPI_DEFS.map((r, i) => ({ ...r, id: `prev_kpi_${i + 1}` })));
    setLegal(SEED_LEGAL.map((r, i) => ({ ...r, id: `prev_legal_${i + 1}` })));
    setMocRecords(SEED_MOC.map((r, i) => ({ ...r, id: `prev_moc_${i + 1}` })));
    setSwMovements(SEED_SW_MOVEMENTS.map((r, i) => ({ ...r, id: `prev_sw_${i + 1}` })));
    setSwRefData(DEFAULT_SW_REF_DATA.map((r, i) => ({ ...r, id: `prev_ref_${i + 1}` })));
    setLeading(SEED_LEADING.map((r, i) => ({ ...r, id: `prev_lead_${i + 1}` })));
    setTraining(SEED_TRAINING.map((r, i) => ({ ...r, id: `prev_role_${i + 1}` })));
    setAllUsers([
      previewAdmin,
      {
        uid: 'preview-staff',
        email: 'hse.officer@oceanstarelite.com',
        displayName: 'Hafiz Rahman',
        department: 'HSE',
        jobTitle: 'Safety & Health Officer',
        role: 'staff',
        status: 'approved',
      },
      {
        uid: 'preview-pending',
        email: 'new.engineer@oceanstarelite.com',
        displayName: 'Aina Suraya',
        department: 'Operations',
        jobTitle: 'Process Engineer',
        role: 'staff',
        status: 'pending',
      },
    ]);
    setActivityLogs([
      {
        id: 'prev_log_1',
        timestamp: ts,
        userEmail: previewAdmin.email,
        userName: previewAdmin.displayName,
        role: 'admin',
        actionType: 'LOGIN',
        module: 'Auth',
        recordId: previewAdmin.uid,
        details: 'Entered local preview session with sample OSE HSSE FPSO SEPAT data.',
      },
    ]);
    setTrashItems([]);
    setActiveModule('overview');
    pushPath(MODULE_ROUTES.overview, true);
    showToast('Entered local Preview Mode with sample OSE HSSE FPSO SEPAT data.', 'info');
  }, [pushPath, showToast]);

  const handleSignOut = async () => {
    if (profile) {
      await logActivity('LOGOUT', 'Auth', profile.uid, `Signed out (${profile.email})`);
    }
    loggedLoginSessionRef.current = null;
    if (previewMode) {
      setPreviewMode(false);
      setProfile(null);
      setAllUsers([]);
      setActivityLogs([]);
      setTrashItems([]);
      setIncidents([]);
      setPerformance([]);
      setKpiDefs([]);
      setLegal([]);
      setMocRecords([]);
      setSwMovements([]);
      setLeading([]);
      setTraining([]);
      setActiveModule('overview');
      pushPath('/', true);
      return;
    }
    await fbSignOut(auth);
    setActiveModule('overview');
    pushPath('/', true);
  };

  const refreshCollectionByName = useCallback(
    async (colName: string) => {
      switch (colName) {
        case 'incidents':
          setIncidents(await fetchCollection<IncidentRecord>('incidents'));
          break;
        case 'hse_performance':
          setPerformance(await fetchCollection<HsePerformanceRecord>('hse_performance'));
          break;
        case 'kpi_definitions':
          setKpiDefs(await fetchCollection<KpiDefinitionRecord>('kpi_definitions'));
          break;
        case 'legal_register':
          setLegal(await fetchCollection<LegalRecord>('legal_register'));
          break;
        case 'moc_records':
          setMocRecords(await fetchCollection<MocRecord>('moc_records'));
          break;
        case 'sw_movements':
          setSwMovements(await fetchCollection<SwMovementRecord>('sw_movements'));
          break;
        case 'sw_ref_data': {
          const next = await fetchCollection<SwRefDataRecord>('sw_ref_data');
          setSwRefData(next.length > 0 ? next : DEFAULT_SW_REF_DATA);
          break;
        }
        case 'leading_indicators':
          setLeading(await fetchCollection<LeadingIndicatorRecord>('leading_indicators'));
          break;
        case 'training_matrix':
          setTraining(await fetchCollection<TrainingRoleRecord>('training_matrix'));
          break;
      }
    },
    [fetchCollection],
  );

  // Local state helpers for Preview Mode
  const applyLocalUpsert = <T extends object>(
    colName: string,
    payload: T,
    id: string | undefined,
  ) => {
    const newId = id || `prev_${colName}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry = { ...(payload as Record<string, unknown>), id: newId };
    const merge = (prev: any[]) =>
      id ? prev.map((row) => (row.id === id ? entry : row)) : [...prev, entry];

    switch (colName) {
      case 'incidents':
        setIncidents(merge);
        break;
      case 'hse_performance':
        setPerformance(merge);
        break;
      case 'kpi_definitions':
        setKpiDefs(merge);
        break;
      case 'legal_register':
        setLegal(merge);
        break;
      case 'moc_records':
        setMocRecords(merge);
        break;
      case 'sw_movements':
        setSwMovements(merge);
        break;
      case 'sw_ref_data':
        setSwRefData(merge);
        break;
      case 'leading_indicators':
        setLeading(merge);
        break;
      case 'training_matrix':
        setTraining(merge);
        break;
    }
  };

  const applyLocalDelete = (colName: string, id: string) => {
    const drop = (prev: any[]) => prev.filter((row) => row.id !== id);
    switch (colName) {
      case 'incidents':
        setIncidents(drop);
        break;
      case 'hse_performance':
        setPerformance(drop);
        break;
      case 'kpi_definitions':
        setKpiDefs(drop);
        break;
      case 'legal_register':
        setLegal(drop);
        break;
      case 'moc_records':
        setMocRecords(drop);
        break;
      case 'sw_movements':
        setSwMovements(drop);
        break;
      case 'sw_ref_data':
        setSwRefData(drop);
        break;
      case 'leading_indicators':
        setLeading(drop);
        break;
      case 'training_matrix':
        setTraining(drop);
        break;
    }
  };

  const findLocalRecord = (colName: string, id: string): Record<string, unknown> | undefined => {
    const listMap: Record<string, Array<{ id?: string }>> = {
      incidents,
      hse_performance: performance,
      kpi_definitions: kpiDefs,
      legal_register: legal,
      moc_records: mocRecords,
      sw_movements: swMovements,
      sw_ref_data: swRefData,
      leading_indicators: leading,
      training_matrix: training,
    };
    return listMap[colName]?.find((r) => r.id === id) as Record<string, unknown> | undefined;
  };

  const saveRecord = async <T extends object>(
    colName: string,
    payload: T,
    id: string | undefined,
    moduleLabel: string,
  ) => {
    const clean = stripUndefined(payload as Record<string, unknown>);
    const refLabel = getRecordRefLabel(colName, clean, id || 'new');
    if (previewMode) {
      applyLocalUpsert(colName, clean, id);
      await logActivity(
        id ? 'EDIT' : 'CREATE',
        moduleLabel,
        id || refLabel,
        `${id ? 'Updated' : 'Created'} ${refLabel} (preview)`,
      );
      showToast(`${moduleLabel} ${id ? 'updated' : 'added'} (preview only).`);
      return;
    }
    try {
      let targetId = id || '';
      if (id) {
        await updateDoc(doc(db, colName, id), clean);
        showToast(`${moduleLabel} updated.`);
      } else {
        const createdRef = await addDoc(collection(db, colName), clean);
        targetId = createdRef.id;
        showToast(`${moduleLabel} added.`);
      }
      await refreshCollectionByName(colName);
      await logActivity(
        id ? 'EDIT' : 'CREATE',
        moduleLabel,
        targetId || refLabel,
        `${id ? 'Updated' : 'Created'} ${refLabel}`,
      );
    } catch (err) {
      showToast(`Failed to save ${moduleLabel}. Check permissions.`, 'error');
      handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, colName);
    }
  };

  const bulkImportRecords = async <T extends object>(
    colName: string,
    rows: T[],
    moduleLabel: string,
  ) => {
    if (rows.length === 0) return;
    if (previewMode) {
      rows.forEach((row) => applyLocalUpsert(colName, stripUndefined(row as Record<string, unknown>), undefined));
      await logActivity(
        'BULK_UPLOAD',
        moduleLabel,
        `batch_${rows.length}`,
        `Imported ${rows.length} record(s) from Excel spreadsheet (preview)`,
      );
      showToast(`Imported ${rows.length} ${moduleLabel} record(s) (preview only).`);
      return;
    }
    try {
      for (let i = 0; i < rows.length; i += BATCH_CHUNK_SIZE) {
        const chunk = rows.slice(i, i + BATCH_CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((row) => {
          const newRef = doc(collection(db, colName));
          batch.set(newRef, stripUndefined(row as Record<string, unknown>));
        });
        await batch.commit();
      }
      await refreshCollectionByName(colName);
      await logActivity(
        'BULK_UPLOAD',
        moduleLabel,
        `batch_${rows.length}`,
        `Bulk uploaded ${rows.length} record(s) from Excel spreadsheet`,
      );
      showToast(`Successfully imported ${rows.length} ${moduleLabel} record(s).`);
    } catch (err) {
      showToast(`Bulk upload failed for ${moduleLabel}. Check permissions.`, 'error');
      handleFirestoreError(err, OperationType.WRITE, colName);
      throw err;
    }
  };

  const restoreFromTrash = useCallback(
    async (item: TrashRecord) => {
      if (!profile || profile.role !== 'admin') return;
      const cleanPayload = stripUndefined(item.payload || {});
      if (previewMode) {
        applyLocalUpsert(item.originalCollection, cleanPayload, item.originalId);
        setTrashItems((prev) =>
          prev.filter((t) => (t.id || t.originalId) !== (item.id || item.originalId)),
        );
        await logActivity(
          'RESTORE',
          item.moduleLabel,
          item.originalId,
          `Restored "${item.recordRef}" from Trash (preview)`,
        );
        showToast(`Restored "${item.recordRef}" to ${item.moduleLabel}.`);
        return;
      }
      try {
        await setDoc(doc(db, item.originalCollection, item.originalId), cleanPayload);
        if (item.id) {
          await deleteDoc(doc(db, 'trash', item.id));
        }
        await Promise.all([
          refreshCollectionByName(item.originalCollection),
          fetchCollection<TrashRecord>('trash', 500).then(setTrashItems),
        ]);
        await logActivity(
          'RESTORE',
          item.moduleLabel,
          item.originalId,
          `Restored "${item.recordRef}" from Trash`,
        );
        showToast(`Restored "${item.recordRef}" to ${item.moduleLabel}.`);
      } catch (err) {
        showToast(`Failed to restore "${item.recordRef}".`, 'error');
        handleFirestoreError(err, OperationType.WRITE, item.originalCollection);
      }
    },
    [profile, previewMode, logActivity, showToast, refreshCollectionByName, fetchCollection],
  );

  const softDeleteRecord = async (colName: string, id: string, moduleLabel: string) => {
    if (!profile || profile.role !== 'admin') {
      showToast('Only Administrators can delete records.', 'error');
      return;
    }
    const existing = findLocalRecord(colName, id) || {};
    const cleanPayload = stripUndefined(existing);
    const recordRef = getRecordRefLabel(colName, cleanPayload, id);
    const trashEntry: TrashRecord = {
      originalCollection: colName,
      originalId: id,
      moduleLabel,
      recordRef,
      deletedBy: profile.email,
      deletedByName: profile.displayName,
      deletedAt: new Date().toISOString(),
      payload: cleanPayload,
    };

    if (previewMode) {
      const localTrashId = `prev_trash_${Date.now()}`;
      const savedTrash = { ...trashEntry, id: localTrashId };
      applyLocalDelete(colName, id);
      setTrashItems((prev) => [savedTrash, ...prev]);
      await logActivity('DELETE', moduleLabel, id, `Moved "${recordRef}" to Trash (preview)`);
      showToast(`Moved "${recordRef}" to Trash.`, 'info', {
        label: 'Undo',
        onClick: () => restoreFromTrash(savedTrash),
      });
      return;
    }

    try {
      const trashRef = await addDoc(collection(db, 'trash'), trashEntry);
      const savedTrash: TrashRecord = { ...trashEntry, id: trashRef.id };
      await deleteDoc(doc(db, colName, id));
      await Promise.all([
        refreshCollectionByName(colName),
        fetchCollection<TrashRecord>('trash', 500).then(setTrashItems),
      ]);
      await logActivity('DELETE', moduleLabel, id, `Moved "${recordRef}" to Trash`);
      showToast(`Moved "${recordRef}" to Trash.`, 'info', {
        label: 'Undo',
        onClick: () => restoreFromTrash(savedTrash),
      });
    } catch (err) {
      showToast(`Failed to delete ${moduleLabel}.`, 'error');
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    }
  };

  const permanentlyDeleteTrash = async (item: TrashRecord) => {
    if (!profile || profile.role !== 'admin') return;
    if (previewMode) {
      setTrashItems((prev) =>
        prev.filter((t) => (t.id || t.originalId) !== (item.id || item.originalId)),
      );
      await logActivity(
        'PERMANENT_DELETE',
        item.moduleLabel,
        item.originalId,
        `Permanently purged "${item.recordRef}" from Trash (preview)`,
      );
      showToast(`Permanently deleted "${item.recordRef}".`);
      return;
    }
    try {
      if (item.id) {
        await deleteDoc(doc(db, 'trash', item.id));
      }
      setTrashItems(await fetchCollection<TrashRecord>('trash', 500));
      await logActivity(
        'PERMANENT_DELETE',
        item.moduleLabel,
        item.originalId,
        `Permanently purged "${item.recordRef}" from Trash`,
      );
      showToast(`Permanently deleted "${item.recordRef}".`);
    } catch (err) {
      showToast('Failed to permanently delete record.', 'error');
      handleFirestoreError(err, OperationType.DELETE, `trash/${item.id}`);
    }
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const next: AppSettings = {
      ...settings,
      ...partial,
      updatedAt: new Date().toISOString(),
      updatedBy: profile?.email || '',
    };
    if (previewMode) {
      setSettings(next);
      await logActivity('SETTINGS_UPDATED', 'Admin Settings', 'app', 'Updated portal settings (preview)');
      showToast('Portal settings updated (preview only).');
      return;
    }
    try {
      await setDoc(doc(db, 'settings', 'app'), next);
      setSettings(next);
      await logActivity(
        'SETTINGS_UPDATED',
        'Admin Settings',
        'app',
        `Updated thresholds (MOC overdue: ${next.mocOverdueDays}d, SW 3R: ${next.swDiversionTargetPct}%, SW storage: ${next.swStorageAlertDays}d)`,
      );
      showToast('Portal settings updated.');
    } catch (err) {
      showToast('Failed to update settings.', 'error');
      handleFirestoreError(err, OperationType.WRITE, 'settings/app');
    }
  };

  const handleUpdateUser = async (
    uid: string,
    patch: { role?: UserRole; status?: UserStatus },
  ) => {
    const target = allUsers.find((u) => u.uid === uid);
    const targetEmail = target?.email || uid;
    const actionType: ActivityActionType =
      patch.status === 'approved' ? 'USER_APPROVED' : 'ROLE_CHANGED';
    const detailParts = [
      patch.status ? `status → ${patch.status}` : '',
      patch.role ? `role → ${patch.role}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    if (previewMode) {
      setAllUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, ...patch } : u)));
      await logActivity(
        actionType,
        'Admin & Settings',
        uid,
        `Updated ${targetEmail}: ${detailParts} (preview)`,
      );
      showToast('User access updated (preview only).');
      return;
    }
    try {
      const updatePayload: Record<string, unknown> = {
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      if (patch.status === 'approved') {
        updatePayload.approvedBy = profile?.email || '';
      }
      await updateDoc(doc(db, 'users', uid), updatePayload);
      const updatedList = await fetchCollection<UserProfile>('users');
      setAllUsers(updatedList);
      await logActivity(
        actionType,
        'Admin & Settings',
        uid,
        `Updated ${targetEmail}: ${detailParts}`,
      );
      showToast('User access updated.');
    } catch (err) {
      showToast('Failed to update user access.', 'error');
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleSeedDemo = async () => {
    if (!profile || profile.role !== 'admin') return;
    if (previewMode) {
      enterPreviewMode();
      return;
    }
    setSeeding(true);
    try {
      await seedDemoDataToFirestore();
      await loadAllPortalData(profile);
      await logActivity(
        'BULK_UPLOAD',
        'Admin & Settings',
        'seed_demo',
        'Loaded sample OSE HSSE FPSO SEPAT demo dataset across all 7 modules',
      );
      showToast('Sample OSE HSSE FPSO SEPAT demo dataset loaded across all 7 modules.');
    } catch (err) {
      showToast('Failed to seed demo data. Check Firestore security rules.', 'error');
      console.error(err);
    } finally {
      setSeeding(false);
    }
  };

  // Loading gate
  if (!authReady || profileLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-[#0284C7]" />
          <p className="mt-3 text-xs font-medium text-slate-500">
            Loading rumi-ose-hsse.com...
          </p>
        </div>
      </div>
    );
  }

  // Signed-out two-step entry: Page 1 Landing (/) → Page 2 Login (/login)
  if ((!fbUser || !profile) && !previewMode) {
    if (pathname === '/login') {
      return (
        <AuthPortal
          modeState="signed_out"
          profile={null}
          onBackHome={() => pushPath('/')}
          onEnterPreview={enterPreviewMode}
        />
      );
    }
    return <LandingPage onOpenLogin={() => pushPath('/login')} />;
  }

  if (!profile) return null;

  if (profile.status === 'pending') {
    return (
      <AuthPortal
        modeState="pending"
        profile={profile}
        onRefreshStatus={() => {
          if (fbUser) void loadUserProfile(fbUser);
        }}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  if (profile.status === 'rejected' || profile.status === 'revoked') {
    return (
      <AuthPortal
        modeState="rejected"
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const isAdmin = profile.role === 'admin';
  const canEdit = isAdmin || profile.role === 'staff';
  const pendingCount = allUsers.filter((u) => u.status === 'pending').length;

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={navigateToModule}
      user={profile}
      pendingCount={pendingCount}
      trashCount={trashItems.length}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onQuickAdd={() => setQuickAddOpen(true)}
      onSignOut={() => void handleSignOut()}
    >
      {activeModule === 'overview' && (
        <ExecutiveOverview
          incidents={incidents}
          performance={performance}
          legal={legal}
          mocRecords={mocRecords}
          swMovements={swMovements}
          swRefData={swRefData}
          leading={leading}
          training={training}
          settings={settings}
          pendingUsersCount={pendingCount}
          isAdmin={isAdmin}
          onNavigate={navigateToModule}
          onSeedDemo={isAdmin ? () => void handleSeedDemo() : undefined}
          seeding={seeding}
        />
      )}

      {activeModule === 'incidents' && (
        <IncidentsModule
          records={incidents}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSave={(rec, id) => saveRecord('incidents', rec, id, 'HSE Incidents')}
          onBulkImport={(rows) => bulkImportRecords('incidents', rows, 'HSE Incidents')}
          onDelete={(id) => softDeleteRecord('incidents', id, 'HSE Incidents')}
        />
      )}

      {activeModule === 'performance' && (
        <PerformanceModule
          records={performance}
          kpiDefs={kpiDefs}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSave={(rec, id) => saveRecord('hse_performance', rec, id, 'HSE Performance')}
          onBulkImport={(rows) => bulkImportRecords('hse_performance', rows, 'HSE Performance')}
          onDelete={(id) => softDeleteRecord('hse_performance', id, 'HSE Performance')}
          onSaveKpiDef={(def, id) => saveRecord('kpi_definitions', def, id, 'KPI Definition')}
        />
      )}

      {activeModule === 'legal' && (
        <LegalModule
          records={legal}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSave={(rec, id) => saveRecord('legal_register', rec, id, 'Legal Register')}
          onBulkImport={(rows) => bulkImportRecords('legal_register', rows, 'Legal Register')}
          onDelete={(id) => softDeleteRecord('legal_register', id, 'Legal Register')}
        />
      )}

      {activeModule === 'moc' && (
        <MocModule
          mocRecords={mocRecords}
          settings={settings}
          canEdit={canEdit}
          canDelete={isAdmin}
          isAdmin={isAdmin}
          globalSearch={globalSearch}
          onSaveMoc={(rec, id) => saveRecord('moc_records', rec, id, 'MOC Tracker')}
          onBulkImport={(rows) => bulkImportRecords('moc_records', rows, 'MOC Tracker')}
          onDeleteMoc={(id) => softDeleteRecord('moc_records', id, 'MOC Tracker')}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {activeModule === 'scheduled_waste' && (
        <ScheduledWasteModule
          swMovements={swMovements}
          swRefData={swRefData}
          settings={settings}
          canEdit={canEdit}
          canDelete={isAdmin}
          isAdmin={isAdmin}
          globalSearch={globalSearch}
          onSaveSw={(rec, id) => saveRecord('sw_movements', rec, id, 'Scheduled Waste')}
          onBulkImport={(rows) => bulkImportRecords('sw_movements', rows, 'Scheduled Waste')}
          onDeleteSw={(id) => softDeleteRecord('sw_movements', id, 'Scheduled Waste')}
          onSaveRef={(rec, id) => saveRecord('sw_ref_data', rec, id, 'SW Reference Code')}
          onDeleteRef={(id) => softDeleteRecord('sw_ref_data', id, 'SW Reference Code')}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {activeModule === 'leading' && (
        <LeadingIndicatorModule
          records={leading}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSave={(rec, id) => saveRecord('leading_indicators', rec, id, 'Leading Indicators')}
          onBulkImport={(rows) =>
            bulkImportRecords('leading_indicators', rows, 'Leading Indicators')
          }
          onDelete={(id) => softDeleteRecord('leading_indicators', id, 'Leading Indicators')}
        />
      )}

      {activeModule === 'training' && (
        <TrainingModule
          records={training}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSave={(rec, id) => saveRecord('training_matrix', rec, id, 'Training Matrix')}
          onBulkImport={(rows) => bulkImportRecords('training_matrix', rows, 'Training Matrix')}
          onDelete={(id) => softDeleteRecord('training_matrix', id, 'Training Matrix')}
        />
      )}

      {activeModule === 'admin' && isAdmin && (
        <AdminPanel
          users={allUsers}
          currentUserId={profile.uid}
          settings={settings}
          onUpdateUser={handleUpdateUser}
          onUpdateSettings={handleUpdateSettings}
          onSeedDemo={handleSeedDemo}
          seeding={seeding}
        />
      )}

      {activeModule === 'logs' && isAdmin && (
        <ActivityLogsPanel
          logs={activityLogs}
          onRefresh={
            previewMode
              ? undefined
              : async () => {
                  setActivityLogs(await fetchCollection<ActivityLogRecord>('activity_logs', 1000));
                }
          }
        />
      )}

      {activeModule === 'trash' && isAdmin && (
        <TrashPanel
          items={trashItems}
          onRestore={restoreFromTrash}
          onPermanentDelete={permanentlyDeleteTrash}
        />
      )}

      <QuickAddMenu
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onJump={navigateToModule}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <PortalRoot />
      </ToastProvider>
    </ErrorBoundary>
  );
}
