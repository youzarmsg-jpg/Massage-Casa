import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Edit3,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  Annonce,
  ANNONCE_LIMITS,
  AnnonceCategory,
  AnnonceFormInput,
  CASABLANCA_NEIGHBORHOODS,
  CATEGORIES,
  DEFAULT_SHOWCASE_ANNONCES,
  IMAGE_ASSETS,
  ImageKey,
  SERVICE_MODES,
  ServiceMode,
  validateAnnonceInput,
} from '../types/annonce';

interface PasswordRule {
  label: string;
  passed: boolean;
}

function evaluatePasswordStrength(pwd: string): PasswordRule[] {
  return [
    { label: 'Au moins 12 caractères', passed: pwd.length >= 12 },
    { label: 'Une lettre majuscule (A-Z)', passed: /[A-Z]/.test(pwd) },
    { label: 'Une lettre minuscule (a-z)', passed: /[a-z]/.test(pwd) },
    { label: 'Un chiffre (0-9)', passed: /[0-9]/.test(pwd) },
    { label: 'Un caractère spécial (!@#$%...)', passed: /[^A-Za-z0-9]/.test(pwd) },
  ];
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derivePbkdf2Hex(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = new Uint8Array(
    (saltHex.match(/.{1,2}/g) || []).map((byte) => parseInt(byte, 16))
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const EMPTY_FORM: AnnonceFormInput = {
  title: '',
  category: 'Relaxant',
  description: '',
  benefits: [
    'Huiles naturelles marocaines',
    'Linge propre et désinfecté à chaque séance',
  ],
  durationMinutes: 60,
  priceMad: 400,
  neighborhood: CASABLANCA_NEIGHBORHOODS[0],
  serviceMode: 'Studio & Domicile',
  imageKey: 'argan',
  published: true,
  featured: false,
  womenOnlyNotice: 'Réservé exclusivement aux femmes · Cadre discret',
};

interface SecondaryLockConfig {
  enabled: boolean;
  saltHex: string;
  hashHex: string;
}

export function AdminDashboard({ onBackToPublic }: { onBackToPublic: () => void }) {
  // Primary Auth: Firebase Google Auth restricted to ADMIN_EMAIL
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Optional Secondary Strong-Password Lock (stored hashed in /adminSecurity/lock)
  const [lockLoading, setLockLoading] = useState(false);
  const [lockConfig, setLockConfig] = useState<SecondaryLockConfig | null>(null);
  const [lockUnlocked, setLockUnlocked] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [showUnlockPwd, setShowUnlockPwd] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<'annonces' | 'editor' | 'security'>('annonces');
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [loadingAnnonces, setLoadingAnnonces] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AnnonceFormInput>(EMPTY_FORM);
  const [benefitDraft, setBenefitDraft] = useState('');
  const [formFeedback, setFormFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Security tab strong password setup state
  const [newLockPwd, setNewLockPwd] = useState('');
  const [confirmLockPwd, setConfirmLockPwd] = useState('');
  const [showNewLockPwd, setShowNewLockPwd] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [securityBusy, setSecurityBusy] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAuthorizedFirebaseAdmin =
    Boolean(firebaseUser) &&
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email === ADMIN_EMAIL;

  // Check optional secondary password lock in Firestore once Firebase owner is authenticated
  useEffect(() => {
    let active = true;
    async function checkSecondaryLock() {
      if (!authReady || !isAuthorizedFirebaseAdmin) {
        setLockConfig(null);
        setLockUnlocked(false);
        return;
      }
      setLockLoading(true);
      const path = 'adminSecurity/lock';
      try {
        const snap = await getDoc(doc(db, 'adminSecurity', 'lock'));
        if (!active) return;
        if (!snap.exists()) {
          setLockConfig(null);
          setLockUnlocked(true);
        } else {
          const data = snap.data();
          const enabled = Boolean(data.enabled);
          setLockConfig({
            enabled,
            saltHex: String(data.saltHex || ''),
            hashHex: String(data.hashHex || ''),
          });
          setLockUnlocked(!enabled);
        }
      } catch (err) {
        if (!active) return;
        handleFirestoreError(err, OperationType.GET, path);
      } finally {
        if (active) setLockLoading(false);
      }
    }
    void checkSecondaryLock();
    return () => {
      active = false;
    };
  }, [authReady, isAuthorizedFirebaseAdmin]);

  const isFullyUnlocked = authReady && isAuthorizedFirebaseAdmin && !lockLoading && lockUnlocked;

  const loadAdminAnnonces = async () => {
    if (!isAuthorizedFirebaseAdmin) return;
    setLoadingAnnonces(true);
    const path = 'annonces';
    try {
      const q = query(collection(db, path), limit(50));
      const snap = await getDocs(q);
      const list: Annonce[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title || ''),
          category: (d.category as AnnonceCategory) || 'Relaxant',
          description: String(d.description || ''),
          benefits: Array.isArray(d.benefits) ? d.benefits.map(String) : [],
          durationMinutes: Number(d.durationMinutes || 60),
          priceMad: Number(d.priceMad || 400),
          neighborhood: String(d.neighborhood || 'Casablanca'),
          serviceMode: (d.serviceMode as ServiceMode) || 'Studio & Domicile',
          imageKey: (d.imageKey as ImageKey) || 'argan',
          published: Boolean(d.published),
          featured: Boolean(d.featured),
          womenOnlyNotice: String(d.womenOnlyNotice || 'Réservé exclusivement aux femmes'),
          authorUid: String(d.authorUid || ''),
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      });
      setAnnonces(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setLoadingAnnonces(false);
    }
  };

  useEffect(() => {
    if (isFullyUnlocked) {
      void loadAdminAnnonces();
    }
  }, [isFullyUnlocked]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setUnauthorizedDomain(null);
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user.email !== ADMIN_EMAIL || !result.user.emailVerified) {
        await signOut(auth);
        setAuthError(
          `Accès refusé pour ${result.user.email || 'ce compte'}. Seul le compte propriétaire (${ADMIN_EMAIL}) est autorisé.`
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'ce domaine';
        setUnauthorizedDomain(host);
        setAuthError(
          `Le domaine « ${host} » n’est pas encore autorisé dans Firebase Authentication.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les popups pour ce site puis cliquez de nouveau.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Fenêtre fermée avant la fin de la connexion. Cliquez sur le bouton ci-dessous pour réessayer.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Échec de la connexion Google.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setAuthError(null);
    await signOut(auth);
    await handleGoogleSignIn();
  };

  const handleVerifySecondaryLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockConfig) return;
    setUnlockError(null);
    try {
      const attemptHex = await derivePbkdf2Hex(unlockInput, lockConfig.saltHex);
      if (!constantTimeEqualHex(attemptHex, lockConfig.hashHex)) {
        setUnlockError('Mot de passe fort incorrect.');
        return;
      }
      setUnlockInput('');
      setLockUnlocked(true);
    } catch {
      setUnlockError('Erreur lors de la vérification du mot de passe.');
    }
  };

  const handleResetSecondaryLockViaGoogle = async () => {
    setUnlockError(null);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user.email !== ADMIN_EMAIL || !res.user.emailVerified) {
        setUnlockError(`Compte requis : ${ADMIN_EMAIL}`);
        return;
      }
      await deleteDoc(doc(db, 'adminSecurity', 'lock'));
      setLockConfig(null);
      setLockUnlocked(true);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Réinitialisation impossible.');
    }
  };

  const handleSaveSecondaryPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityFeedback(null);
    if (newLockPwd !== confirmLockPwd) {
      setSecurityFeedback({ type: 'error', text: 'Les deux mots de passe ne correspondent pas.' });
      return;
    }
    const rules = evaluatePasswordStrength(newLockPwd);
    if (rules.some((r) => !r.passed)) {
      setSecurityFeedback({
        type: 'error',
        text: 'Le mot de passe doit respecter tous les critères de force.',
      });
      return;
    }

    setSecurityBusy(true);
    const path = 'adminSecurity/lock';
    try {
      const saltBytes = window.crypto.getRandomValues(new Uint8Array(16));
      const saltHex = bytesToHex(saltBytes);
      const hashHex = await derivePbkdf2Hex(newLockPwd, saltHex);
      await setDoc(doc(db, 'adminSecurity', 'lock'), {
        enabled: true,
        saltHex,
        hashHex,
        updatedAt: serverTimestamp(),
      });
      setLockConfig({ enabled: true, saltHex, hashHex });
      setNewLockPwd('');
      setConfirmLockPwd('');
      setSecurityFeedback({
        type: 'success',
        text: 'Verrouillage par mot de passe fort activé avec succès.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleDisableSecondaryPassword = async () => {
    setSecurityBusy(true);
    const path = 'adminSecurity/lock';
    try {
      await deleteDoc(doc(db, 'adminSecurity', 'lock'));
      setLockConfig(null);
      setSecurityFeedback({
        type: 'success',
        text: 'Mot de passe supplémentaire désactivé. L’accès reste protégé par votre compte Google propriétaire.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleFullLogout = async () => {
    setLockUnlocked(false);
    if (firebaseUser) {
      await signOut(auth);
    }
    onBackToPublic();
  };

  const handleAddBenefit = () => {
    const trimmed = benefitDraft.trim();
    if (!trimmed) return;
    if (form.benefits.length >= ANNONCE_LIMITS.BENEFITS_MAX) {
      setFormFeedback({
        type: 'error',
        text: `Maximum ${ANNONCE_LIMITS.BENEFITS_MAX} points forts autorisés.`,
      });
      return;
    }
    if (trimmed.length < ANNONCE_LIMITS.BENEFIT_ITEM_MIN || trimmed.length > ANNONCE_LIMITS.BENEFIT_ITEM_MAX) {
      setFormFeedback({
        type: 'error',
        text: `Chaque point fort doit contenir entre ${ANNONCE_LIMITS.BENEFIT_ITEM_MIN} et ${ANNONCE_LIMITS.BENEFIT_ITEM_MAX} caractères.`,
      });
      return;
    }
    setForm((prev) => ({ ...prev, benefits: [...prev.benefits, trimmed] }));
    setBenefitDraft('');
    setFormFeedback(null);
  };

  const handleSaveAnnonce = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isAuthorizedFirebaseAdmin) return;
    setFormFeedback(null);

    const validationError = validateAnnonceInput(form);
    if (validationError) {
      setFormFeedback({ type: 'error', text: validationError });
      return;
    }

    setSaving(true);
    const cleanedBenefits = form.benefits.map((b) => b.trim()).filter(Boolean).slice(0, 6);

    try {
      if (editingId) {
        const ref = doc(db, 'annonces', editingId);
        await updateDoc(ref, {
          title: form.title.trim(),
          category: form.category,
          description: form.description.trim(),
          benefits: cleanedBenefits,
          durationMinutes: Number(form.durationMinutes),
          priceMad: Number(form.priceMad),
          neighborhood: form.neighborhood.trim(),
          serviceMode: form.serviceMode,
          imageKey: form.imageKey,
          published: Boolean(form.published),
          featured: Boolean(form.featured),
          womenOnlyNotice: form.womenOnlyNotice.trim(),
          updatedAt: serverTimestamp(),
        });
        setFormFeedback({ type: 'success', text: 'Annonce mise à jour avec succès.' });
      } else {
        const newId = `annonce_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const ref = doc(db, 'annonces', newId);
        await setDoc(ref, {
          title: form.title.trim(),
          category: form.category,
          description: form.description.trim(),
          benefits: cleanedBenefits,
          durationMinutes: Number(form.durationMinutes),
          priceMad: Number(form.priceMad),
          neighborhood: form.neighborhood.trim(),
          serviceMode: form.serviceMode,
          imageKey: form.imageKey,
          published: Boolean(form.published),
          featured: Boolean(form.featured),
          womenOnlyNotice: form.womenOnlyNotice.trim(),
          authorUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFormFeedback({ type: 'success', text: 'Nouvelle annonce publiée et enregistrée.' });
        setForm(EMPTY_FORM);
      }

      setEditingId(null);
      await loadAdminAnnonces();
      setActiveTab('annonces');
    } catch (err) {
      handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, 'annonces');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: Annonce) => {
    const path = `annonces/${item.id}`;
    try {
      await updateDoc(doc(db, 'annonces', item.id), {
        published: !item.published,
        updatedAt: serverTimestamp(),
      });
      await loadAdminAnnonces();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleToggleFeatured = async (item: Annonce) => {
    const path = `annonces/${item.id}`;
    try {
      await updateDoc(doc(db, 'annonces', item.id), {
        featured: !item.featured,
        updatedAt: serverTimestamp(),
      });
      await loadAdminAnnonces();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteAnnonce = async (id: string) => {
    const path = `annonces/${id}`;
    try {
      await deleteDoc(doc(db, 'annonces', id));
      setConfirmDeleteId(null);
      await loadAdminAnnonces();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleImportDefaults = async () => {
    if (!firebaseUser || !isAuthorizedFirebaseAdmin || annonces.length > 0) return;
    setSeeding(true);
    try {
      for (let i = 0; i < DEFAULT_SHOWCASE_ANNONCES.length; i += 1) {
        const sample = DEFAULT_SHOWCASE_ANNONCES[i];
        const ref = doc(db, 'annonces', `initial_${i + 1}_${Date.now()}`);
        await setDoc(ref, {
          title: sample.title,
          category: sample.category,
          description: sample.description,
          benefits: sample.benefits,
          durationMinutes: sample.durationMinutes,
          priceMad: sample.priceMad,
          neighborhood: sample.neighborhood,
          serviceMode: sample.serviceMode,
          imageKey: sample.imageKey,
          published: true,
          featured: sample.featured,
          womenOnlyNotice: sample.womenOnlyNotice,
          authorUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await loadAdminAnnonces();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'annonces');
    } finally {
      setSeeding(false);
    }
  };

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return annonces.filter((item) => {
      const statusOk =
        statusFilter === 'all' ||
        (statusFilter === 'published' && item.published) ||
        (statusFilter === 'draft' && !item.published);
      const searchOk =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.neighborhood.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return statusOk && searchOk;
    });
  }, [annonces, searchTerm, statusFilter]);

  const metrics = useMemo(() => {
    const total = annonces.length;
    const published = annonces.filter((a) => a.published).length;
    const drafts = total - published;
    const avgPrice =
      total > 0 ? Math.round(annonces.reduce((acc, a) => acc + a.priceMad, 0) / total) : 0;
    return { total, published, drafts, avgPrice };
  }, [annonces]);

  // GATE VIEW
  if (!isFullyUnlocked) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#1C1B18] flex flex-col justify-between p-6">
        <div>
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#5C5850] hover:text-[#1C1B18] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à la vitrine publique</span>
          </button>
        </div>

        <div className="max-w-md w-full mx-auto bg-white border border-stone-200 rounded-xl p-8">
          <div className="flex items-center gap-2.5 text-[#2F4A3B] mb-4">
            <Lock className="w-5 h-5" />
            <span className="text-xs font-semibold">Espace Praticien Privé</span>
          </div>

          {!authReady || lockLoading ? (
            <div className="py-8 text-center text-sm text-[#5C5850]">
              Vérification de votre session...
            </div>
          ) : !isAuthorizedFirebaseAdmin ? (
            <div className="space-y-4">
              <h1 className="font-display text-3xl font-semibold text-[#1C1B18]">
                Connexion Propriétaire
              </h1>
              <p className="text-xs text-[#5C5850] leading-relaxed">
                Connectez-vous en un clic avec votre compte Google administrateur (
                <span className="font-mono-tabular text-[#1C1B18]">{ADMIN_EMAIL}</span>) pour
                publier et gérer vos annonces de massage.
              </p>

              {firebaseUser && !isAuthorizedFirebaseAdmin && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Compte connecté ({firebaseUser.email}) non autorisé. Veuillez utiliser{' '}
                    {ADMIN_EMAIL}.
                  </span>
                </div>
              )}

              {authError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-3 space-y-2">
                  <p>{authError}</p>
                  {unauthorizedDomain && (
                    <a
                      href="https://console.firebase.google.com/project/gen-lang-client-0262975711/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline text-[#2F4A3B]"
                    >
                      <span>Ouvrir Domaines autorisés Firebase</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              {firebaseUser && !isAuthorizedFirebaseAdmin ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSwitchGoogleAccount}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {authBusy ? 'Connexion...' : `Changer pour ${ADMIN_EMAIL}`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {authBusy ? 'Connexion en cours...' : 'Se connecter avec Google'}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleVerifySecondaryLock} className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-medium bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Compte propriétaire vérifié ({firebaseUser?.email})</span>
              </div>

              <h1 className="font-display text-3xl font-semibold text-[#1C1B18]">
                Mot de passe fort
              </h1>
              <p className="text-xs text-[#5C5850] leading-relaxed">
                Saisissez votre mot de passe personnel pour déverrouiller l’éditeur d’annonces.
              </p>

              <div className="relative">
                <input
                  type={showUnlockPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={unlockInput}
                  onChange={(e) => setUnlockInput(e.target.value)}
                  placeholder="Votre mot de passe fort"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                />
                <button
                  type="button"
                  onClick={() => setShowUnlockPwd((p) => !p)}
                  aria-label={showUnlockPwd ? 'Masquer' : 'Afficher'}
                  className="absolute right-2.5 top-2.5 text-[#5C5850] hover:text-[#1C1B18]"
                >
                  {showUnlockPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {unlockError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {unlockError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] rounded-lg transition-colors"
              >
                Déverrouiller le tableau de bord
              </button>

              <button
                type="button"
                onClick={handleResetSecondaryLockViaGoogle}
                className="w-full text-center text-xs text-[#5C5850] hover:text-[#1C1B18] underline"
              >
                Mot de passe oublié ? Réinitialiser via Google
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-stone-400">
          Espace strictement privé · Maison Séréna Casablanca
        </p>
      </div>
    );
  }

  // AUTHENTICATED ADMIN DASHBOARD
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1B18] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-stone-200 p-5 flex flex-col justify-between shrink-0">
        <div>
          <div className="mb-6">
            <p className="font-display text-2xl font-semibold text-[#1C1B18]">Maison Séréna</p>
            <p className="text-xs text-[#5C5850] mt-0.5 truncate">{firebaseUser?.email}</p>
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('annonces');
                setEditingId(null);
              }}
              className={`w-full text-left px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
                activeTab === 'annonces'
                  ? 'bg-[#2F4A3B] text-white'
                  : 'text-[#5C5850] hover:bg-stone-100 hover:text-[#1C1B18]'
              }`}
            >
              Mes annonces
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
                setFormFeedback(null);
                setActiveTab('editor');
              }}
              className={`w-full text-left px-3.5 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
                activeTab === 'editor'
                  ? 'bg-[#2F4A3B] text-white'
                  : 'text-[#5C5850] hover:bg-stone-100 hover:text-[#1C1B18]'
              }`}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Nouvelle annonce</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSecurityFeedback(null);
                setActiveTab('security');
              }}
              className={`w-full text-left px-3.5 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${
                activeTab === 'security'
                  ? 'bg-[#2F4A3B] text-white'
                  : 'text-[#5C5850] hover:bg-stone-100 hover:text-[#1C1B18]'
              }`}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>Sécurité</span>
            </button>
          </nav>
        </div>

        <div className="pt-6 mt-6 border-t border-stone-200 space-y-2">
          <button
            type="button"
            onClick={onBackToPublic}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#1C1B18] bg-[#F3F1EC] hover:bg-stone-200 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voir le site public</span>
          </button>

          <button
            type="button"
            onClick={handleFullLogout}
            className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <header className="bg-white border-b border-stone-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-[#5C5850]">
            Administration /{' '}
            <span className="font-medium text-[#1C1B18]">
              {activeTab === 'annonces'
                ? 'Gestion des annonces'
                : activeTab === 'editor'
                  ? editingId
                    ? 'Modifier une annonce'
                    : 'Publier une nouvelle annonce'
                  : 'Sécurité du compte'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
              setFormFeedback(null);
              setActiveTab('editor');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Publier une annonce</span>
          </button>
        </header>

        <main className="p-6 max-w-6xl mx-auto">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs text-[#5C5850]">Total annonces</p>
              <p className="font-mono-tabular text-2xl font-semibold text-[#1C1B18] mt-1">
                {metrics.total}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs text-[#5C5850]">En ligne (visibles)</p>
              <p className="font-mono-tabular text-2xl font-semibold text-emerald-700 mt-1">
                {metrics.published}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs text-[#5C5850]">Brouillons masqués</p>
              <p className="font-mono-tabular text-2xl font-semibold text-amber-700 mt-1">
                {metrics.drafts}
              </p>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <p className="text-xs text-[#5C5850]">Tarif moyen</p>
              <p className="font-mono-tabular text-2xl font-semibold text-[#1C1B18] mt-1">
                {metrics.avgPrice} MAD
              </p>
            </div>
          </div>

          {activeTab === 'annonces' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Rechercher par titre, quartier..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF9F6] border border-stone-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  />
                </div>

                <div className="inline-flex p-1 bg-[#F3F1EC] rounded-lg border border-stone-200">
                  {(
                    [
                      ['all', 'Toutes'],
                      ['published', 'Publiées'],
                      ['draft', 'Brouillons'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        statusFilter === val
                          ? 'bg-white text-[#1C1B18] shadow-xs'
                          : 'text-[#5C5850] hover:text-[#1C1B18]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingAnnonces ? (
                <div className="p-8 text-center text-sm text-[#5C5850]">
                  Chargement des annonces...
                </div>
              ) : annonces.length === 0 ? (
                <div className="p-10 text-center">
                  <h2 className="font-display text-2xl font-semibold text-[#1C1B18] mb-2">
                    Aucune annonce personnalisée enregistrée
                  </h2>
                  <p className="text-sm text-[#5C5850] max-w-md mx-auto mb-6">
                    Le site affiche actuellement les 4 annonces de référence par défaut. Créez
                    votre première annonce ou importez les 4 modèles pour les personnaliser.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setForm(EMPTY_FORM);
                        setActiveTab('editor');
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] rounded-lg transition-colors"
                    >
                      Rédiger une annonce
                    </button>
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={handleImportDefaults}
                      className="px-4 py-2 text-xs font-medium text-[#1C1B18] bg-[#F3F1EC] hover:bg-stone-200 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {seeding ? 'Importation...' : 'Importer les 4 annonces modèles'}
                    </button>
                  </div>
                </div>
              ) : filteredList.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5C5850]">
                  Aucun résultat ne correspond à votre filtre.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs text-[#5C5850] bg-[#FAF9F6]">
                        <th className="py-3 px-4 font-medium">Annonce</th>
                        <th className="py-3 px-4 font-medium">Catégorie · Lieu</th>
                        <th className="py-3 px-4 font-medium text-right">Durée</th>
                        <th className="py-3 px-4 font-medium text-right">Tarif</th>
                        <th className="py-3 px-4 font-medium">Statut</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-sm">
                      {filteredList.map((item) => (
                        <tr key={item.id} className="hover:bg-[#FAF9F6] transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#1C1B18] flex items-center gap-1.5">
                              <span>{item.title}</span>
                              {item.featured && (
                                <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500 shrink-0" />
                              )}
                            </div>
                            <div className="text-xs text-[#5C5850] truncate max-w-xs">
                              {item.neighborhood}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#5C5850]">
                            {item.category} · {item.serviceMode}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs">
                            {item.durationMinutes} min
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular font-medium">
                            {item.priceMad} MAD
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span
                              className={
                                item.published ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'
                              }
                            >
                              {item.published ? 'Publiée' : 'Brouillon'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleFeatured(item)}
                                title="Mettre en avant"
                                className="p-1.5 rounded hover:bg-stone-200 text-[#5C5850]"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    item.featured ? 'text-amber-600 fill-amber-500' : ''
                                  }`}
                                />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleTogglePublished(item)}
                                className="px-2.5 py-1 text-xs font-medium bg-[#F3F1EC] hover:bg-stone-200 rounded text-[#1C1B18] whitespace-nowrap"
                              >
                                {item.published ? 'Masquer' : 'Publier'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setForm({
                                    title: item.title,
                                    category: item.category,
                                    description: item.description,
                                    benefits: item.benefits,
                                    durationMinutes: item.durationMinutes,
                                    priceMad: item.priceMad,
                                    neighborhood: item.neighborhood,
                                    serviceMode: item.serviceMode,
                                    imageKey: item.imageKey,
                                    published: item.published,
                                    featured: item.featured,
                                    womenOnlyNotice: item.womenOnlyNotice,
                                  });
                                  setFormFeedback(null);
                                  setActiveTab('editor');
                                }}
                                title="Modifier"
                                className="p-1.5 rounded hover:bg-stone-200 text-[#1C1B18]"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>

                              {confirmDeleteId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAnnonce(item.id)}
                                    className="px-2 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                                  >
                                    Confirmer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-xs text-[#5C5850] hover:text-[#1C1B18]"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  title="Supprimer"
                                  className="p-1.5 rounded hover:bg-red-50 text-red-700"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'editor' && (
            <form
              onSubmit={handleSaveAnnonce}
              className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-4">
                <h2 className="font-display text-2xl font-semibold text-[#1C1B18]">
                  {editingId ? 'Modifier cette annonce' : 'Rédiger une nouvelle annonce'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setActiveTab('annonces');
                  }}
                  className="text-xs font-medium text-[#5C5850] hover:text-[#1C1B18]"
                >
                  Annuler
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="md:col-span-2">
                  <label htmlFor="f-title" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Titre de l’annonce (4 à 100 caractères)
                  </label>
                  <input
                    id="f-title"
                    type="text"
                    required
                    minLength={ANNONCE_LIMITS.TITLE_MIN}
                    maxLength={ANNONCE_LIMITS.TITLE_MAX}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Ex : Massage Californien Doux à l’Huile d’Argan — Femmes"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  />
                </div>

                <div>
                  <label htmlFor="f-cat" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Catégorie
                  </label>
                  <select
                    id="f-cat"
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as AnnonceCategory }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-mode" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Lieu de prestation
                  </label>
                  <select
                    id="f-mode"
                    value={form.serviceMode}
                    onChange={(e) => setForm((p) => ({ ...p, serviceMode: e.target.value as ServiceMode }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  >
                    {SERVICE_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="f-duration" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Durée (minutes : 30 à 180)
                  </label>
                  <input
                    id="f-duration"
                    type="number"
                    required
                    min={ANNONCE_LIMITS.DURATION_MIN}
                    max={ANNONCE_LIMITS.DURATION_MAX}
                    step={5}
                    value={form.durationMinutes}
                    onChange={(e) => setForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="f-price" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Tarif en MAD (150 à 3000)
                  </label>
                  <input
                    id="f-price"
                    type="number"
                    required
                    min={ANNONCE_LIMITS.PRICE_MIN}
                    max={ANNONCE_LIMITS.PRICE_MAX}
                    step={10}
                    value={form.priceMad}
                    onChange={(e) => setForm((p) => ({ ...p, priceMad: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="f-neighborhood" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Quartier(s) à Casablanca
                  </label>
                  <input
                    id="f-neighborhood"
                    type="text"
                    required
                    minLength={ANNONCE_LIMITS.NEIGHBORHOOD_MIN}
                    maxLength={ANNONCE_LIMITS.NEIGHBORHOOD_MAX}
                    value={form.neighborhood}
                    onChange={(e) => setForm((p) => ({ ...p, neighborhood: e.target.value }))}
                    placeholder="Ex : Maârif, Anfa & Ain Diab, Casablanca"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="f-notice" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Mention d’exclusivité féminine
                  </label>
                  <input
                    id="f-notice"
                    type="text"
                    required
                    minLength={ANNONCE_LIMITS.WOMEN_ONLY_MIN}
                    maxLength={ANNONCE_LIMITS.WOMEN_ONLY_MAX}
                    value={form.womenOnlyNotice}
                    onChange={(e) => setForm((p) => ({ ...p, womenOnlyNotice: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2">
                  <span className="block text-xs font-medium text-[#1C1B18] mb-2">
                    Photographie éditoriale associée
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(Object.keys(IMAGE_ASSETS) as ImageKey[]).map((key) => {
                      const asset = IMAGE_ASSETS[key];
                      const active = form.imageKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, imageKey: key }))}
                          className={`text-left rounded-lg overflow-hidden border transition-colors ${
                            active
                              ? 'border-[#2F4A3B] ring-2 ring-[#2F4A3B]/20'
                              : 'border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          <img
                            src={asset.src}
                            alt={asset.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-20 object-cover"
                          />
                          <div className="p-2 text-[11px] font-medium text-[#1C1B18] truncate">
                            {asset.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="f-desc" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Description détaillée (20 à 1200 caractères)
                  </label>
                  <textarea
                    id="f-desc"
                    rows={4}
                    required
                    minLength={ANNONCE_LIMITS.DESC_MIN}
                    maxLength={ANNONCE_LIMITS.DESC_MAX}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Décrivez le déroulement du massage, les bienfaits, l'ambiance et les huiles utilisées..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="f-benefit" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Points forts (optionnel, max {ANNONCE_LIMITS.BENEFITS_MAX})
                  </label>
                  <div className="flex gap-2 mb-3">
                    <input
                      id="f-benefit"
                      type="text"
                      value={benefitDraft}
                      onChange={(e) => setBenefitDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddBenefit();
                        }
                      }}
                      placeholder="Ex : Huile d'argan bio pressée à froid"
                      className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddBenefit}
                      className="px-4 py-2 text-xs font-medium bg-[#F3F1EC] hover:bg-stone-200 rounded-lg text-[#1C1B18]"
                    >
                      Ajouter
                    </button>
                  </div>

                  {form.benefits.length > 0 && (
                    <ul className="space-y-1.5">
                      {form.benefits.map((b, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-2 text-xs bg-[#FAF9F6] border border-stone-200 rounded-lg px-3 py-2"
                        >
                          <span>{b}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                benefits: p.benefits.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-red-700 hover:underline"
                          >
                            Retirer
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="md:col-span-2 flex flex-wrap items-center gap-6 pt-2">
                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.published}
                      onChange={(e) => setForm((p) => ({ ...p, published: e.target.checked }))}
                      className="rounded border-stone-300 text-[#2F4A3B]"
                    />
                    <span>Publier immédiatement sur le site public</span>
                  </label>

                  <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                      className="rounded border-stone-300 text-[#2F4A3B]"
                    />
                    <span>Mettre en avant en haut du catalogue</span>
                  </label>
                </div>
              </div>

              {formFeedback && (
                <div
                  className={`text-xs rounded-lg px-4 py-3 border ${
                    formFeedback.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {formFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setActiveTab('annonces')}
                  className="px-4 py-2.5 text-xs font-medium text-[#5C5850] hover:text-[#1C1B18]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {saving
                    ? 'Enregistrement...'
                    : editingId
                      ? 'Enregistrer les modifications'
                      : 'Publier l’annonce'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 max-w-xl space-y-6">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1C1B18]">
                  Sécurité & Mot de passe fort optionnel
                </h2>
                <p className="text-xs text-[#5C5850] mt-1 leading-relaxed">
                  Votre espace administrateur est protégé au niveau de la base de données
                  uniquement pour votre compte Google ({ADMIN_EMAIL}). Vous pouvez en plus activer
                  un mot de passe fort personnel ci-dessous.
                </p>
              </div>

              <form onSubmit={handleSaveSecondaryPassword} className="space-y-4">
                <div>
                  <label htmlFor="new-lock-pwd" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    {lockConfig?.enabled ? 'Modifier le mot de passe fort' : 'Définir un mot de passe fort'}
                  </label>
                  <div className="relative">
                    <input
                      id="new-lock-pwd"
                      type={showNewLockPwd ? 'text' : 'password'}
                      required
                      value={newLockPwd}
                      onChange={(e) => setNewLockPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewLockPwd((p) => !p)}
                      aria-label={showNewLockPwd ? 'Masquer' : 'Afficher'}
                      className="absolute right-2.5 top-2.5 text-[#5C5850] hover:text-[#1C1B18]"
                    >
                      {showNewLockPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirm-lock-pwd" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Confirmer le mot de passe fort
                  </label>
                  <input
                    id="confirm-lock-pwd"
                    type={showNewLockPwd ? 'text' : 'password'}
                    required
                    value={confirmLockPwd}
                    onChange={(e) => setConfirmLockPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg"
                  />
                </div>

                <ul className="space-y-1 text-xs">
                  {evaluatePasswordStrength(newLockPwd).map((rule) => (
                    <li
                      key={rule.label}
                      className={`flex items-center gap-2 ${
                        rule.passed ? 'text-emerald-700' : 'text-[#5C5850]'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 ${rule.passed ? 'opacity-100' : 'opacity-30'}`}
                      />
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>

                {securityFeedback && (
                  <div
                    className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                      securityFeedback.type === 'error'
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    {securityFeedback.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={securityBusy}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {securityBusy
                      ? 'Enregistrement...'
                      : lockConfig?.enabled
                        ? 'Mettre à jour le mot de passe'
                        : 'Activer le verrou mot de passe'}
                  </button>

                  {lockConfig?.enabled && (
                    <button
                      type="button"
                      disabled={securityBusy}
                      onClick={handleDisableSecondaryPassword}
                      className="px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                    >
                      Désactiver ce verrou
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
