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
import { GhgModule } from './components/modules/GhgModule';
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
  DEFAULT_GHG_DENOMINATORS,
  DEFAULT_GHG_PARAMETERS,
  DEFAULT_SETTINGS,
  DEFAULT_SW_REF_DATA,
  DOMAIN_ERROR_MESSAGE,
  MODULE_ROUTES,
  REQUIRED_COMPANY_DOMAIN,
  routeToModule,
} from './lib/constants';
import {
  SEED_GHG_DAILY_LOGS,
  SEED_GHG_DENOMINATORS,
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
  GhgDailyLogRecord,
  GhgDenominatorsRecord,
  GhgParametersRecord,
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
    case 'ghg_daily_log':
      return `GHG · ${String(rec.date || id)}`;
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
  const isRegisteringRef = useRef(false);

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
  const [ghgLogs, setGhgLogs] = useState<GhgDailyLogRecord[]>([]);
  const [ghgParams, setGhgParams] = useState<GhgParametersRecord>(DEFAULT_GHG_PARAMETERS);
  const [ghgDenominators, setGhgDenominators] =
    useState<GhgDenominatorsRecord>(DEFAULT_GHG_DENOMINATORS);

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
      if (ADMIN_ONLY_MODULES.includes(mod) && (previewMode || profile?.role !== 'admin')) {
        setActiveModule('overview');
        pushPath(MODULE_ROUTES.overview, true);
        return;
      }
      setActiveModule(mod);
      pushPath(MODULE_ROUTES[mod]);
    },
    [previewMode, profile?.role, pushPath],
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
    if (ADMIN_ONLY_MODULES.includes(activeModule) && (previewMode || profile.role !== 'admin')) {
      setActiveModule('overview');
      pushPath(MODULE_ROUTES.overview, true);
    }
  }, [profile, previewMode, activeModule, pushPath]);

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
        userEmail: (actor.email || '').trim().toLowerCase(),
        userName: actor.displayName,
        role: actor.role,
        actionType,
        module,
        recordId,
        details,
      };
      if (previewMode) return;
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
              email: (user.email || data.email).toLowerCase(),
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
          // Wait briefly if AuthPortal is actively submitting registration with full profile details
          if (isRegisteringRef.current) {
            return;
          }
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
        console.error('Failed to load user profile:', err);
        showToast(
          'Unable to load your profile from Firestore. Please confirm your firestore.rules are published and try again.',
          'error',
        );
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
        setPreviewMode(false);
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

      const [inc, perf, defs, leg, moc, sw, swRef, lead, train, ghg] = await Promise.all([
        fetchCollection<IncidentRecord>('incidents'),
        fetchCollection<HsePerformanceRecord>('hse_performance'),
        fetchCollection<KpiDefinitionRecord>('kpi_definitions'),
        fetchCollection<LegalRecord>('legal_register'),
        fetchCollection<MocRecord>('moc_records'),
        fetchCollection<SwMovementRecord>('sw_movements'),
        fetchCollection<SwRefDataRecord>('sw_ref_data'),
        fetchCollection<LeadingIndicatorRecord>('leading_indicators'),
        fetchCollection<TrainingRoleRecord>('training_matrix'),
        fetchCollection<GhgDailyLogRecord>('ghg_daily_log', 1000),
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
      setGhgLogs(ghg);

      try {
        const [pSnap, dSnap] = await Promise.all([
          getDoc(doc(db, 'ghg_parameters', 'default')),
          getDoc(doc(db, 'ghg_denominators', 'default')),
        ]);
        if (pSnap.exists()) {
          setGhgParams({ ...DEFAULT_GHG_PARAMETERS, ...(pSnap.data() as Partial<GhgParametersRecord>) });
        } else {
          setGhgParams(DEFAULT_GHG_PARAMETERS);
        }
        if (dSnap.exists()) {
          setGhgDenominators({
            ...DEFAULT_GHG_DENOMINATORS,
            ...(dSnap.data() as Partial<GhgDenominatorsRecord>),
          });
        } else {
          setGhgDenominators(DEFAULT_GHG_DENOMINATORS);
        }
      } catch {
        setGhgParams(DEFAULT_GHG_PARAMETERS);
        setGhgDenominators(DEFAULT_GHG_DENOMINATORS);
      }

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

  // Load Firestore data once per authenticated session (no re-fetch on tab switches)
  useEffect(() => {
    if (!profile || profile.status !== 'approved' || previewMode) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, profile?.status, profile?.role, previewMode]);

  // Redirect signed-in approved users away from / or /login
  useEffect(() => {
    if (profile && profile.status === 'approved' && !previewMode) {
      if (pathname === '/' || pathname === '/login') {
        setActiveModule('overview');
        pushPath(MODULE_ROUTES.overview, true);
      }
    }
  }, [profile, previewMode, pathname, pushPath]);

  const enterPreviewMode = useCallback(() => {
    const ts = new Date().toISOString();
    const previewViewer: UserProfile = {
      uid: 'preview-viewer',
      email: 'guest.preview@oceanstarelite.com',
      displayName: 'Read-Only Preview',
      department: 'Preview',
      jobTitle: 'Guest Viewer (Read-Only)',
      role: 'viewer',
      status: 'approved',
      createdAt: ts,
      updatedAt: ts,
    };
    setPreviewMode(true);
    setProfile(previewViewer);
    setIncidents(SEED_INCIDENTS.map((r, i) => ({ ...r, id: `prev_inc_${i + 1}` })));
    setPerformance(SEED_PERFORMANCE.map((r, i) => ({ ...r, id: `prev_perf_${i + 1}` })));
    setKpiDefs(SEED_KPI_DEFS.map((r, i) => ({ ...r, id: `prev_kpi_${i + 1}` })));
    setLegal(SEED_LEGAL.map((r, i) => ({ ...r, id: `prev_legal_${i + 1}` })));
    setMocRecords(SEED_MOC.map((r, i) => ({ ...r, id: `prev_moc_${i + 1}` })));
    setSwMovements(SEED_SW_MOVEMENTS.map((r, i) => ({ ...r, id: `prev_sw_${i + 1}` })));
    setSwRefData(DEFAULT_SW_REF_DATA.map((r, i) => ({ ...r, id: `prev_ref_${i + 1}` })));
    setLeading(SEED_LEADING.map((r, i) => ({ ...r, id: `prev_lead_${i + 1}` })));
    setTraining(SEED_TRAINING.map((r, i) => ({ ...r, id: `prev_role_${i + 1}` })));
    setGhgLogs(SEED_GHG_DAILY_LOGS.map((r, i) => ({ ...r, id: `prev_ghg_${i + 1}` })));
    setGhgParams(DEFAULT_GHG_PARAMETERS);
    setGhgDenominators(SEED_GHG_DENOMINATORS);
    setAllUsers([]);
    setActivityLogs([]);
    setTrashItems([]);
    setActiveModule('overview');
    pushPath(MODULE_ROUTES.overview, true);
    showToast(
      'Entered Read-Only Preview Mode. Sign in or register to edit, upload, or save records.',
      'info',
    );
  }, [pushPath, showToast]);

  const clearPreviewState = useCallback(() => {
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
    setGhgLogs([]);
    setGhgParams(DEFAULT_GHG_PARAMETERS);
    setGhgDenominators(DEFAULT_GHG_DENOMINATORS);
    setActiveModule('overview');
  }, []);

  const exitPreviewToLogin = useCallback(() => {
    clearPreviewState();
    pushPath('/login', true);
  }, [clearPreviewState, pushPath]);

  const handleSignOut = async () => {
    if (previewMode) {
      clearPreviewState();
      pushPath('/', true);
      return;
    }
    if (profile) {
      await logActivity('LOGOUT', 'Auth', profile.uid, `Signed out (${profile.email})`);
    }
    loggedLoginSessionRef.current = null;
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
        case 'ghg_daily_log':
          setGhgLogs(await fetchCollection<GhgDailyLogRecord>('ghg_daily_log', 1000));
          break;
      }
    },
    [fetchCollection],
  );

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
      ghg_daily_log: ghgLogs,
    };
    return listMap[colName]?.find((r) => r.id === id) as Record<string, unknown> | undefined;
  };

  const guardPreviewReadOnly = useCallback((): boolean => {
    if (previewMode) {
      showToast(
        'Preview mode is read-only. Please sign in or register with @oceanstarelite.com to make changes.',
        'info',
      );
      return true;
    }
    return false;
  }, [previewMode, showToast]);

  const saveRecord = async <T extends object>(
    colName: string,
    payload: T,
    id: string | undefined,
    moduleLabel: string,
  ) => {
    if (guardPreviewReadOnly()) return;
    if (!profile || (profile.role !== 'admin' && profile.role !== 'staff')) {
      showToast('You do not have permission to modify records.', 'error');
      return;
    }
    const clean = stripUndefined(payload as Record<string, unknown>);
    const refLabel = getRecordRefLabel(colName, clean, id || 'new');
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
    if (guardPreviewReadOnly()) return;
    if (!profile || (profile.role !== 'admin' && profile.role !== 'staff')) {
      showToast('You do not have permission to bulk upload records.', 'error');
      return;
    }
    if (rows.length === 0) return;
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
      if (guardPreviewReadOnly()) return;
      if (!profile || profile.role !== 'admin') return;
      const cleanPayload = stripUndefined(item.payload || {});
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
    [guardPreviewReadOnly, profile, logActivity, showToast, refreshCollectionByName, fetchCollection],
  );

  const softDeleteRecord = async (colName: string, id: string, moduleLabel: string) => {
    if (guardPreviewReadOnly()) return;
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
      deletedBy: profile.email.toLowerCase(),
      deletedByName: profile.displayName,
      deletedAt: new Date().toISOString(),
      payload: cleanPayload,
    };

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
    if (guardPreviewReadOnly()) return;
    if (!profile || profile.role !== 'admin') return;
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
    if (guardPreviewReadOnly()) return;
    if (!profile || profile.role !== 'admin') return;
    const next: AppSettings = {
      ...settings,
      ...partial,
      updatedAt: new Date().toISOString(),
      updatedBy: profile.email.toLowerCase(),
    };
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
    if (guardPreviewReadOnly()) return;
    if (!profile || profile.role !== 'admin') return;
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

    try {
      const updatePayload: Record<string, unknown> = {
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      if (patch.status === 'approved') {
        updatePayload.approvedBy = profile.email.toLowerCase();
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

  const saveGhgParameters = async (next: GhgParametersRecord) => {
    if (guardPreviewReadOnly()) return;
    if (!profile || (profile.role !== 'admin' && profile.role !== 'staff')) {
      showToast('You do not have permission to edit GHG parameters.', 'error');
      return;
    }
    const payload = stripUndefined({
      ...next,
      gridFactorKgPerKwh:
        next.gridFactorKgPerKwh === undefined ? null : next.gridFactorKgPerKwh,
      updatedAt: new Date().toISOString(),
      updatedBy: profile.email.toLowerCase(),
    });
    try {
      await setDoc(doc(db, 'ghg_parameters', 'default'), payload);
      setGhgParams(payload as unknown as GhgParametersRecord);
      await logActivity(
        'SETTINGS_UPDATED',
        'GHG Emissions',
        'default',
        `Updated GHG parameters (Year: ${next.reportingYear}, GWP: ${next.gwpSet}, Grid EF: ${next.gridFactorKgPerKwh ?? 'unset'})`,
      );
      showToast('GHG calculation parameters saved.');
    } catch (err) {
      showToast('Failed to save GHG parameters. Check permissions.', 'error');
      handleFirestoreError(err, OperationType.WRITE, 'ghg_parameters/default');
    }
  };

  const saveGhgDenominators = async (next: GhgDenominatorsRecord) => {
    if (guardPreviewReadOnly()) return;
    if (!profile || (profile.role !== 'admin' && profile.role !== 'staff')) {
      showToast('You do not have permission to edit GHG intensity denominators.', 'error');
      return;
    }
    const payload = stripUndefined({
      ...next,
      updatedAt: new Date().toISOString(),
      updatedBy: profile.email.toLowerCase(),
    });
    try {
      await setDoc(doc(db, 'ghg_denominators', 'default'), payload);
      setGhgDenominators(payload as unknown as GhgDenominatorsRecord);
      await logActivity(
        'EDIT',
        'GHG Emissions',
        'denominators',
        `Updated annual intensity denominators (Throughput: ${next.throughputBbl} bbl, Manhours: ${next.manhoursWorked} hrs)`,
      );
      showToast('Annual intensity denominators saved.');
    } catch (err) {
      showToast('Failed to save GHG denominators. Check permissions.', 'error');
      handleFirestoreError(err, OperationType.WRITE, 'ghg_denominators/default');
    }
  };

  const handleSeedDemo = async () => {
    if (guardPreviewReadOnly()) return;
    if (!profile || profile.role !== 'admin') return;
    setSeeding(true);
    try {
      await seedDemoDataToFirestore();
      await loadAllPortalData(profile);
      await logActivity(
        'BULK_UPLOAD',
        'Admin & Settings',
        'seed_demo',
        'Loaded sample OSE HSSE FPSO SEPAT demo dataset across all 8 modules',
      );
      showToast('Sample OSE HSSE FPSO SEPAT demo dataset loaded across all 8 modules.');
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
          onRegisterStart={() => {
            isRegisteringRef.current = true;
          }}
          onRegisterSuccess={(created) => {
            isRegisteringRef.current = false;
            setProfile(created);
            setProfileLoading(false);
          }}
          onRegisterError={() => {
            isRegisteringRef.current = false;
          }}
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

  const isAdmin = !previewMode && profile.role === 'admin';
  const canEdit = !previewMode && (isAdmin || profile.role === 'staff');
  const pendingCount = allUsers.filter((u) => u.status === 'pending').length;

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={navigateToModule}
      user={profile}
      pendingCount={pendingCount}
      trashCount={trashItems.length}
      previewMode={previewMode}
      onExitPreviewToLogin={exitPreviewToLogin}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onQuickAdd={() => {
        if (!guardPreviewReadOnly()) setQuickAddOpen(true);
      }}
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
          ghgLogs={ghgLogs}
          ghgParams={ghgParams}
          ghgDenominators={ghgDenominators}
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

      {activeModule === 'ghg' && (
        <GhgModule
          logs={ghgLogs}
          params={ghgParams}
          denominators={ghgDenominators}
          canEdit={canEdit}
          canDelete={isAdmin}
          globalSearch={globalSearch}
          onSaveLog={(rec, id) => saveRecord('ghg_daily_log', rec, id, 'GHG Emissions')}
          onBulkImportLogs={(rows) => bulkImportRecords('ghg_daily_log', rows, 'GHG Emissions')}
          onDeleteLog={(id) => softDeleteRecord('ghg_daily_log', id, 'GHG Emissions')}
          onSaveParameters={saveGhgParameters}
          onSaveDenominators={saveGhgDenominators}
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
