import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { addDoc, collection, doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  APP_NAME,
  BOOTSTRAP_ADMIN_EMAILS,
  DOMAIN_ERROR_MESSAGE,
  PROJECT_SUBTITLE,
  PROJECT_TITLE,
  REQUIRED_COMPANY_DOMAIN,
} from '../lib/constants';
import type { ActivityLogRecord, UserProfile } from '../lib/types';
import { CompanyLogo } from './CompanyLogo';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthPortalProps {
  modeState: 'signed_out' | 'pending' | 'rejected';
  profile: UserProfile | null;
  onBackHome?: () => void;
  onRefreshStatus?: () => void;
  onSignOut?: () => void;
  onEnterPreview?: () => void;
  onRegisterStart?: () => void;
  onRegisterSuccess?: (profile: UserProfile) => void;
  onRegisterError?: () => void;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function isOceanStarEmail(email: string): boolean {
  const e = normalizeEmail(email);
  return e.endsWith(REQUIRED_COMPANY_DOMAIN) && e.length > REQUIRED_COMPANY_DOMAIN.length;
}

function isBootstrapAdminEmail(email: string): boolean {
  return BOOTSTRAP_ADMIN_EMAILS.map((b) => b.toLowerCase()).includes(normalizeEmail(email));
}

function mapAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Invalid email address or password. Please verify your credentials.';
  }
  if (msg.includes('auth/user-not-found')) {
    return 'No account found with that @oceanstarelite.com email address.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in your Firebase Console (Authentication → Sign-in method → Email/Password).';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Please enter a valid @oceanstarelite.com email address.';
  }
  if (msg.includes('auth/network-request-failed')) {
    return 'Network error contacting Firebase Authentication. Please check your internet connection.';
  }
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'Firestore permission denied. Please confirm your updated firestore.rules are published in Firebase Console.';
  }
  return msg;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  modeState,
  profile,
  onBackHome,
  onRefreshStatus,
  onSignOut,
  onEnterPreview,
  onRegisterStart,
  onRegisterSuccess,
  onRegisterError,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('HSE');
  const [jobTitle, setJobTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (modeState === 'pending' || modeState === 'rejected') {
    const isRejected = modeState === 'rejected';
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6">
        <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-8">
          <div className="mb-6 border-b border-slate-100 pb-5">
            <CompanyLogo variant="light" showSubline />
          </div>

          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${
                isRejected
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-amber-200 bg-amber-50 text-amber-600'
              }`}
            >
              {isRejected ? <AlertCircle className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">
                {isRejected
                  ? profile?.status === 'revoked'
                    ? 'Account Access Revoked'
                    : 'Account Registration Declined'
                  : 'Account Pending Admin Approval'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {isRejected
                  ? 'Your access to the OSE HSSE FPSO SEPAT Management Portal is currently inactive. Please contact khairumi.kasim@oceanstarelite.com to request reactivation.'
                  : 'Your @oceanstarelite.com account registration has been received. Your account defaults to Staff role and must be approved by the Administrator (khairumi.kasim@oceanstarelite.com) before accessing dashboards.'}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-500">Account</span>
              <span className="font-medium text-slate-900">
                {profile?.email || auth.currentUser?.email}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 py-1">
              <span className="text-slate-500">Default Role</span>
              <span className="font-medium capitalize text-slate-900">
                {profile?.role || 'staff'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 py-1">
              <span className="text-slate-500">Status</span>
              <span
                className={`font-semibold capitalize ${
                  isRejected ? 'text-red-700' : 'text-amber-700'
                }`}
              >
                {profile?.status || 'pending'}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {!isRejected && onRefreshStatus && (
              <button
                type="button"
                onClick={onRefreshStatus}
                className="inline-flex items-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0369A1]"
              >
                <RefreshCw className="h-4 w-4" />
                Check Approval Status
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      setError('Please enter your @oceanstarelite.com email address.');
      return;
    }

    // Strict domain check enforced on login, register, and password reset
    if (!isOceanStarEmail(normalizedEmail)) {
      setError(DOMAIN_ERROR_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      } else if (authMode === 'forgot') {
        await sendPasswordResetEmail(auth, normalizedEmail);
        setInfo('Password reset link sent. Please check your inbox.');
      } else {
        if (!displayName.trim()) {
          setError('Please enter your full name.');
          setSubmitting(false);
          return;
        }
        onRegisterStart?.();
        try {
          const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
          const trimmedName = displayName.trim();
          await updateProfile(cred.user, { displayName: trimmedName }).catch(() => {});

          const isAdminEmail = isBootstrapAdminEmail(normalizedEmail);
          const now = new Date().toISOString();
          const newProfile: UserProfile = {
            uid: cred.user.uid,
            email: normalizedEmail,
            displayName: trimmedName,
            department: department.trim() || 'HSE',
            jobTitle: jobTitle.trim() || (isAdminEmail ? 'Portal Administrator' : 'Staff'),
            role: isAdminEmail ? 'admin' : 'staff',
            status: isAdminEmail ? 'approved' : 'pending',
            createdAt: now,
            updatedAt: now,
          };

          await setDoc(doc(db, 'users', cred.user.uid), newProfile);

          // Persist registration audit event in activity_logs
          const regLog: ActivityLogRecord = {
            timestamp: now,
            userEmail: normalizedEmail,
            userName: trimmedName,
            role: newProfile.role,
            actionType: 'CREATE',
            module: 'User Registration',
            recordId: cred.user.uid,
            details: isAdminEmail
              ? 'Registered and auto-approved super admin account.'
              : 'Registered new @oceanstarelite.com account (default Staff, pending approval).',
          };
          await addDoc(collection(db, 'activity_logs'), regLog).catch(() => {});

          // Send verification email in background
          void sendEmailVerification(cred.user).catch(() => {});

          onRegisterSuccess?.(newProfile);
          setInfo(
            isAdminEmail
              ? 'Admin account initialized and approved.'
              : 'Account registered with Staff role and queued for Admin approval.',
          );
        } catch (regErr) {
          onRegisterError?.();
          throw regErr;
        }
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0B192C] p-12 text-white lg:col-span-5 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="relative z-10">
          <CompanyLogo variant="dark" showSubline />
        </div>
        <div className="relative z-10">
          <p className="text-xs font-medium tracking-wide text-sky-400">
            Offshore Energy · Enterprise HSSE
          </p>
          <h1 className="mt-3 max-w-md text-3xl font-semibold leading-tight tracking-tight text-white [text-wrap:balance]">
            {PROJECT_TITLE}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
            {PROJECT_SUBTITLE}. Access is restricted exclusively to authorized{' '}
            <span className="font-medium text-white">@oceanstarelite.com</span> accounts.
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-sky-400" />
          <span>Role-Based Access Control · Admin Approval Required</span>
        </div>
      </aside>

      <main className="flex items-center justify-center bg-[#F4F6F9] p-6 lg:col-span-7 lg:p-12">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </button>
          )}

          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900">
              {authMode === 'login'
                ? 'Sign in to Portal'
                : authMode === 'register'
                  ? 'Register Account'
                  : 'Reset Password'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {APP_NAME} · @oceanstarelite.com accounts only
            </p>
          </div>

          <div className="mb-6 flex items-center gap-1 rounded-md bg-slate-100 p-1">
            {(
              [
                { id: 'login', label: 'Login' },
                { id: 'register', label: 'Register' },
                { id: 'forgot', label: 'Forgot Password' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setAuthMode(tab.id);
                  setError('');
                  setInfo('');
                }}
                className={`flex-1 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  authMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-relaxed text-emerald-800">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Khairumi Kasim"
                      className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Department
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="HSE Officer"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Company Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@oceanstarelite.com"
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Only <span className="font-medium text-slate-700">@oceanstarelite.com</span> emails are accepted.
              </p>
            </div>

            {authMode !== 'forgot' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0B192C] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#132742] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign In'
                    : authMode === 'register'
                      ? 'Submit Registration'
                      : 'Send Reset Link'}
              </span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {authMode === 'login' && onEnterPreview && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-center">
              <button
                type="button"
                onClick={onEnterPreview}
                className="text-xs font-medium text-[#0284C7] hover:underline"
              >
                Preview portal (read-only sample data)
              </button>
              <p className="mt-1 text-[11px] text-slate-400">
                Editing, uploading, and saving require signing in or registering.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
