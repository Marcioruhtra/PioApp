import React, { useState } from 'react';
import {
  AlertCircle,
  Loader2,
  UserPlus,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Download,
  MessageCircle,
  Printer,
} from 'lucide-react';
import { useClub } from '../../context/ClubContext';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { db, auth, setPersistence, browserLocalPersistence, browserSessionPersistence } from '../../firebase';
import { Modal } from '../common/Modal';
import { MemberRegistrationForm } from '../members/MemberRegistrationForm';
import { MemberReconfirmationForm } from '../members/MemberReconfirmationForm';
import { EnrollmentStatusCard } from '../members/EnrollmentStatusCard';
import { EnrollmentCertificatePrintModal } from '../members/EnrollmentCertificatePrintModal';
import {
  EnrollmentCompletionCertificate,
  Member,
  MemberEnrollmentRequest,
  MemberReconfirmationReviewRequest,
} from '../../types';
import { formatDateTimeAO, getAngolaCurrentYear } from '../../utils/date';
import { formatKz } from '../../utils/currency';
import {
  clearRememberedLogin,
  isAdminAccount,
  loadRememberedLogin,
  saveRememberedLogin,
} from '../../utils/rememberedLogin';
import {
  downloadEnrollmentCompletionCertificatePdf,
} from '../../utils/officialPdfDownload';
import {
  buildEnrollmentProtocolWhatsAppHref,
  evaluateEnrollmentAvailability,
  evaluateMemberReconfirmationPeriodLock,
  findMemberForReconfirmation,
  getAccountLoginBlockReason,
  lookupMemberOrEnrollmentStatus,
  prepareReconciledLoginSnapshot,
  reconcileApprovedEnrollmentsWithMembers,
  UnifiedEnrollmentLookupResult,
} from '../../services/enrollmentService';
import {
  isInstitutionalAccountRecord,
  resolveLinkedMember,
} from '../../services/accountSyncService';

interface LoginScreenProps {
  onLogin: () => void;
  sessionExpiredMessage?: string | null;
  onClearSessionExpiredMessage?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  sessionExpiredMessage,
  onClearSessionExpiredMessage,
}) => {
  const {
    state,
    setCurrentUser,
    requestPasswordReset,
    syncFromCloud,
    refreshFromCloud,
    isCloudLoading,
    submitEnrollmentRequest,
    submitMemberReconfirmation,
    createSelfServiceMemberAccount,
  } = useClub();
  const initialRememberedLogin = React.useMemo(() => loadRememberedLogin(), []);
  const [identifier, setIdentifier] = useState(() => initialRememberedLogin?.identifier || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(initialRememberedLogin?.remember));
  const [showForgotPwd, setShowForgotPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Estados de Inscrição Direta no Clube (Ecrã de Login)
  const [isEnrollmentModalOpen, setIsEnrollmentModalOpen] = useState(false);
  const [enrollmentModalTab, setEnrollmentModalTab] = useState<'form' | 'reconfirmation' | 'status'>('form');
  const [submittedRequest, setSubmittedRequest] = useState<MemberEnrollmentRequest | null>(null);
  const [statusLookupBI, setStatusLookupBI] = useState('');
  const [statusLookupBirth, setStatusLookupBirth] = useState('');
  const [lookupResult, setLookupResult] = useState<UnifiedEnrollmentLookupResult | null | 'not_found'>(null);

  // Estados de Reconfirmação de Dados dos Membros (Ecrã de Login)
  const [reconfLookupId, setReconfLookupId] = useState('');
  const [reconfLookupBirth, setReconfLookupBirth] = useState('');
  const [reconfLookupError, setReconfLookupError] = useState<string | null>(null);
  const [reconfLookupAlreadyDone, setReconfLookupAlreadyDone] = useState(false);
  const [reconfTargetMember, setReconfTargetMember] = useState<Member | null>(null);
  const [reconfirmedMember, setReconfirmedMember] = useState<Member | null>(null);
  const [reconfPendingReview, setReconfPendingReview] = useState<MemberReconfirmationReviewRequest | null>(null);
  const [reconfResultMeta, setReconfResultMeta] = useState<{
    feePendingTreasury?: boolean;
    feePaymentMode?: 'pagar_agora' | 'numerario_presencial' | 'pagar_depois';
    certificate?: EnrollmentCompletionCertificate;
  } | null>(null);
  const [isSearchingReconf, setIsSearchingReconf] = useState(false);
  const [printingCertificate, setPrintingCertificate] =
    useState<EnrollmentCompletionCertificate | null>(null);

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const deepLinkTabIntentRef = React.useRef<'form' | 'reconfirmation' | 'status' | 'auto' | null>(null);
  const manualTabOverrideRef = React.useRef(false);

  React.useEffect(() => {
    const timer = setInterval(() => setNowTick(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  const enrollmentAvailability = React.useMemo(
    () => evaluateEnrollmentAvailability(state.settings.enrollmentConfig, nowTick),
    [state.settings.enrollmentConfig, nowTick]
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawParam = (
      params.get('inscri') ||
      params.get('inscricao') ||
      params.get('acao') ||
      ''
    )
      .trim()
      .toLowerCase();
    const rawHash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
    const token = rawParam || rawHash;
    if (!token) return;

    let intent: 'form' | 'reconfirmation' | 'status' | 'auto' | null = null;
    if (token === 'nova' || token === 'inscricao' || token === 'form') {
      intent = 'form';
    } else if (token === 'reconfirmacao' || token === 'reconf') {
      intent = 'reconfirmation';
    } else if (token === 'estado' || token === 'status' || token === 'consulta') {
      intent = 'status';
    } else if (token === 'portal') {
      intent = 'auto';
    }

    if (!intent) return;
    deepLinkTabIntentRef.current = intent;
    manualTabOverrideRef.current = false;
    void refreshFromCloud();
    setIsEnrollmentModalOpen(true);
    if (intent === 'form') {
      setEnrollmentModalTab(
        enrollmentAvailability.isEnrollmentsOpen
          ? 'form'
          : enrollmentAvailability.isReconfirmationOpen
          ? 'reconfirmation'
          : 'status'
      );
    } else if (intent === 'reconfirmation') {
      setEnrollmentModalTab(
        enrollmentAvailability.isReconfirmationOpen ? 'reconfirmation' : 'status'
      );
    } else if (intent === 'status') {
      setEnrollmentModalTab('status');
    } else {
      setEnrollmentModalTab(
        enrollmentAvailability.isEnrollmentsOpen
          ? 'form'
          : enrollmentAvailability.isReconfirmationOpen
          ? 'reconfirmation'
          : 'status'
      );
    }
    // Executa apenas na montagem inicial para respeitar interação manual posterior
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (
      isEnrollmentModalOpen &&
      deepLinkTabIntentRef.current &&
      !manualTabOverrideRef.current
    ) {
      const intent = deepLinkTabIntentRef.current;
      if (intent === 'form' && enrollmentAvailability.isEnrollmentsOpen) {
        setEnrollmentModalTab('form');
        return;
      }
      if (intent === 'reconfirmation' && enrollmentAvailability.isReconfirmationOpen) {
        setEnrollmentModalTab('reconfirmation');
        return;
      }
      if (intent === 'auto') {
        setEnrollmentModalTab(
          enrollmentAvailability.isEnrollmentsOpen
            ? 'form'
            : enrollmentAvailability.isReconfirmationOpen
            ? 'reconfirmation'
            : 'status'
        );
        return;
      }
    }

    if (!enrollmentAvailability.isEnrollmentsOpen && enrollmentModalTab === 'form' && !submittedRequest) {
      setEnrollmentModalTab(enrollmentAvailability.isReconfirmationOpen ? 'reconfirmation' : 'status');
    }
    if (!enrollmentAvailability.isReconfirmationOpen && enrollmentModalTab === 'reconfirmation' && !reconfirmedMember && !reconfPendingReview) {
      setEnrollmentModalTab('status');
    }
  }, [
    isEnrollmentModalOpen,
    enrollmentAvailability.isEnrollmentsOpen,
    enrollmentAvailability.isReconfirmationOpen,
    enrollmentModalTab,
    submittedRequest,
    reconfirmedMember,
    reconfPendingReview,
  ]);

  const GENERIC_LOGIN_ERROR = 'Não foi possível iniciar sessão. Verifique as credenciais ou contacte o administrador.';

  // Caso a lista de utilizadores ainda não tenha chegado após o carregamento inicial, tenta sincronizar sem duplicar pedidos simultâneos
  React.useEffect(() => {
    if (isCloudLoading || state.users.length > 0 || !db || !(db as any).app) return;
    getDoc(doc(db, 'club_data', 'main_state'))
      .then((snap) => {
        if (snap && snap.exists()) {
          const cloudData = snap.data();
          if (cloudData && Array.isArray(cloudData.users) && cloudData.users.length > 0) {
            syncFromCloud(cloudData);
          }
        }
      })
      .catch((err) => {
        console.warn('Pré-carregamento de utilizadores da nuvem:', err);
      });
  }, [isCloudLoading, state.users.length]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    onClearSessionExpiredMessage?.();
    
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMessage(GENERIC_LOGIN_ERROR);
      return;
    }

    // 1. Conta Institucional Técnica de Salvaguarda (nunca memoriza credenciais no dispositivo)
    if (cleanId === '123456789001' && password === 'EBXPIONEIROSDAALVORADA') {
      try {
        if (auth) {
          await setPersistence(auth, browserSessionPersistence).catch(() => {});
        }
      } catch {
        // Ignorado em ambientes restritos
      }
      clearRememberedLogin();
      setCurrentUser(
        {
          id: 'INST-001',
          name: 'Conta Institucional',
          email: 'institucional@clubedalvorada.ao',
          role: 'admin_tecnico',
          active: true,
          createdAt: new Date().toISOString(),
        },
        false
      );
      onLogin();
      return;
    }

    try {
      setIsLoading(true);

      // 2. Consulta estritamente direta ao servidor da NUVEM (Cloud Firestore), forçando leitura atualizada
      let cloudData: any = null;
      let docSnap: any = null;

      try {
        // Tenta obter o documento mais recente diretamente do servidor sem cache
        docSnap = await getDocFromServer(doc(db, 'club_data', 'main_state'));
      } catch (_serverErr) {
        try {
          docSnap = await getDoc(doc(db, 'club_data', 'main_state'));
        } catch (_docErr) {
          docSnap = null;
        }
      }

      let syncedCloudState: ReturnType<typeof syncFromCloud> | null = null;
      if (docSnap && docSnap.exists()) {
        cloudData = docSnap.data();
        // Unificação imediata: sincroniza e reconcilia o estado global da nuvem antes da validação
        if (cloudData && Array.isArray(cloudData.users)) {
          syncedCloudState = syncFromCloud(cloudData);
        }
      }

      // Garante que a validação usa sempre os dados reconciliados/finalizados (e não registos brutos desatualizados)
      const effectiveSnapshot = syncedCloudState
        ? {
            users: syncedCloudState.users,
            members: syncedCloudState.members,
            enrollmentConfig: syncedCloudState.settings.enrollmentConfig,
          }
        : prepareReconciledLoginSnapshot({
            users: cloudData && Array.isArray(cloudData.users) ? cloudData.users : state.users,
            members: cloudData && Array.isArray(cloudData.members) ? cloudData.members : state.members,
            enrollmentRequests:
              cloudData && Array.isArray(cloudData.enrollmentRequests)
                ? cloudData.enrollmentRequests
                : state.enrollmentRequests,
            deletionRequests:
              cloudData && Array.isArray(cloudData.deletionRequests)
                ? cloudData.deletionRequests
                : state.deletionRequests,
            auditLogs:
              cloudData && Array.isArray(cloudData.auditLogs)
                ? cloudData.auditLogs
                : state.auditLogs,
            enrollmentConfig:
              (cloudData && cloudData.settings && cloudData.settings.enrollmentConfig) ||
              state.settings.enrollmentConfig,
            currentYear:
              (cloudData && cloudData.settings && cloudData.settings.currentYear) ||
              state.settings.currentYear ||
              getAngolaCurrentYear(),
          });

      const usersToSearch = effectiveSnapshot.users;
      const membersToSearch = effectiveSnapshot.members;

      const cleanLower = cleanId.toLowerCase();

      // 3. Resolução do membro ESTRITAMENTE por E-mail ou Nº de Matrícula definido pelo secretário
      const matchingMember = membersToSearch.find((m: any) => {
        if (!m) return false;
        if (m.manualNumber && String(m.manualNumber).trim().toLowerCase() === cleanLower) return true;
        if (m.email && String(m.email).trim().toLowerCase() === cleanLower) return true;
        return false;
      });

      const targetMemberId = matchingMember ? matchingMember.id : null;
      const targetMemberEmail = matchingMember ? matchingMember.email : null;

      // 4. Pesquisa de conta de utilizador ESTRITAMENTE por E-mail, Nº de Membro sincronizado ou ligação direta ao membro resolvido
      const user = usersToSearch.find((u: any) => {
        if (!u) return false;
        if (u.email && u.email.trim().toLowerCase() === cleanLower) return true;
        if (u.manualNumber && String(u.manualNumber).trim().toLowerCase() === cleanLower) return true;
        if (targetMemberId && u.linkedMemberId && u.linkedMemberId === targetMemberId) return true;
        if (targetMemberEmail && u.email && u.email.trim().toLowerCase() === targetMemberEmail.toLowerCase()) return true;
        return false;
      });

      // 5. Se a conta não for encontrada na nuvem, rejeita o acesso
      if (!user) {
        setErrorMessage(GENERIC_LOGIN_ERROR);
        return;
      }

      // 6. Validação de palavra-passe com o registo da nuvem
      if (!user.password || user.password !== password) {
        setErrorMessage(GENERIC_LOGIN_ERROR);
        return;
      }

      const resolvedMember = isInstitutionalAccountRecord(user)
        ? undefined
        : resolveLinkedMember(user, membersToSearch) || matchingMember;

      // 7. Verificação de conta ativa, arquivamento da ficha e confirmação do Diretor no estado reconciliado
      const activeEnrollmentConfig = effectiveSnapshot.enrollmentConfig;
      const loginBlockReason = getAccountLoginBlockReason({
        user,
        resolvedMember,
        enrollmentConfig: activeEnrollmentConfig,
        genericErrorMessage: GENERIC_LOGIN_ERROR,
      });

      if (loginBlockReason) {
        setErrorMessage(loginBlockReason);
        return;
      }

      const syncedLoginUser =
        resolvedMember && !isInstitutionalAccountRecord(user) && user.id !== 'INST-001' && user.id !== 'USR-ADMIN'
          ? {
              ...user,
              linkedMemberId: resolvedMember.id,
              name: resolvedMember.fullName || user.name,
              email: (resolvedMember.email && resolvedMember.email.trim()) || user.email,
              phone: (resolvedMember.phone && resolvedMember.phone.trim()) || user.phone,
              manualNumber: resolvedMember.manualNumber || user.manualNumber,
            }
          : user;

      const allowRemember = rememberMe && !isAdminAccount(syncedLoginUser);
      try {
        if (auth) {
          await setPersistence(
            auth,
            allowRemember ? browserLocalPersistence : browserSessionPersistence
          ).catch(() => {});
        }
      } catch {
        // Ignorado em ambientes restritos
      }

      if (allowRemember) {
        saveRememberedLogin(cleanId, true);
      } else {
        clearRememberedLogin();
      }
      setCurrentUser(syncedLoginUser, allowRemember);
      onLogin();
    } catch (err) {
      console.warn('Erro durante autenticação na nuvem:', err);
      setErrorMessage(GENERIC_LOGIN_ERROR);
    } finally {
      setIsLoading(false);
    }
  };

  const [resetFeedback, setResetFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleRequestPasswordReset = (e: React.FormEvent) => {
    e.preventDefault();
    setResetFeedback(null);

    if (identifier.trim() === '123456789001') {
      setResetFeedback({ type: 'error', message: 'A conta institucional não requer redefinição de palavra-passe.' });
      return;
    }

    const res = requestPasswordReset(identifier.trim());
    if (res.success) {
      setResetFeedback({ type: 'success', message: 'Solicitação de redefinição de palavra-passe enviada com sucesso ao Administrador.' });
      setIdentifier('');
    } else {
      setResetFeedback({ type: 'error', message: res.error || 'Não foi possível processar o pedido. Contacte o Administrador.' });
    }
  };

  const handleLookupEnrollmentStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    let requests = state.enrollmentRequests || [];
    let members = state.members || [];
    let currentYear = state.settings.currentYear || getAngolaCurrentYear();
    let deletions = state.deletionRequests || [];
    let auditLogs = state.auditLogs || [];

    if (db && (db as any).app) {
      try {
        const snap = await getDocFromServer(doc(db, 'club_data', 'main_state')).catch(() =>
          getDoc(doc(db, 'club_data', 'main_state'))
        );
        if (snap && snap.exists()) {
          const cloudData = snap.data();
          if (cloudData) {
            if (Array.isArray(cloudData.enrollmentRequests)) {
              requests = cloudData.enrollmentRequests;
            }
            if (Array.isArray(cloudData.members)) {
              members = cloudData.members;
            }
            if (Array.isArray(cloudData.deletionRequests)) {
              deletions = cloudData.deletionRequests;
            }
            if (Array.isArray(cloudData.auditLogs)) {
              auditLogs = cloudData.auditLogs;
            }
            if (cloudData.settings?.currentYear) {
              currentYear = cloudData.settings.currentYear;
            }
            syncFromCloud(cloudData);
          }
        }
      } catch {
        // Usa estado atual em cache em caso de falha de rede
      }
    }

    const reconciled = reconcileApprovedEnrollmentsWithMembers(members, requests, currentYear, deletions, auditLogs);
    const match = lookupMemberOrEnrollmentStatus(
      reconciled.members,
      reconciled.enrollmentRequests,
      statusLookupBI,
      statusLookupBirth
    );
    setLookupResult(match || 'not_found');
  };

  const handleLookupMemberForReconfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    setReconfLookupError(null);
    setReconfLookupAlreadyDone(false);
    setIsSearchingReconf(true);
    let members = state.members || [];
    let requests = state.enrollmentRequests || [];
    let currentYear = state.settings.currentYear || getAngolaCurrentYear();
    let deletions = state.deletionRequests || [];
    let auditLogs = state.auditLogs || [];
    let enrollmentConfig = state.settings.enrollmentConfig;
    let reconfirmationRequests = state.reconfirmationRequests || [];

    try {
      if (db && (db as any).app) {
        try {
          const snap = await getDocFromServer(doc(db, 'club_data', 'main_state')).catch(() =>
            getDoc(doc(db, 'club_data', 'main_state'))
          );
          if (snap && snap.exists()) {
            const cloudData = snap.data();
            if (cloudData) {
              if (Array.isArray(cloudData.members)) members = cloudData.members;
              if (Array.isArray(cloudData.enrollmentRequests)) requests = cloudData.enrollmentRequests;
              if (Array.isArray(cloudData.deletionRequests)) deletions = cloudData.deletionRequests;
              if (Array.isArray(cloudData.auditLogs)) auditLogs = cloudData.auditLogs;
              if (cloudData.settings?.currentYear) currentYear = cloudData.settings.currentYear;
              if (cloudData.settings?.enrollmentConfig) {
                enrollmentConfig = cloudData.settings.enrollmentConfig;
              }
              if (Array.isArray(cloudData.reconfirmationRequests)) {
                reconfirmationRequests = cloudData.reconfirmationRequests;
              }
              syncFromCloud(cloudData);
            }
          }
        } catch {
          // Usa estado local em cache
        }
      }

      const freshAvailability = evaluateEnrollmentAvailability(enrollmentConfig);
      if (!freshAvailability.isReconfirmationOpen) {
        setReconfTargetMember(null);
        setReconfLookupError('O período de reconfirmação de dados dos membros não está aberto neste momento.');
        return;
      }

      const reconciled = reconcileApprovedEnrollmentsWithMembers(
        members,
        requests,
        currentYear,
        deletions,
        auditLogs
      );
      const res = findMemberForReconfirmation(reconciled.members, reconfLookupId, reconfLookupBirth, {
        enrollmentConfig,
        reconfirmationRequests,
      });
      if (res.found) {
        setReconfTargetMember(res.member);
        setReconfirmedMember(null);
        setReconfLookupAlreadyDone(false);
      } else {
        setReconfTargetMember(null);
        setReconfLookupAlreadyDone(Boolean('alreadyReconfirmed' in res && res.alreadyReconfirmed));
        setReconfLookupError(res.error);
      }
    } finally {
      setIsSearchingReconf(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-slate-900 p-4 safe-area-pt safe-area-pb">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 my-auto">
        <div className="flex justify-center mb-3 sm:mb-4">
          <img src="/assets/aistudio/logo.png" alt="Logo" className="w-20 h-20 sm:w-24 sm:h-24 object-contain" />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mb-1 text-center leading-tight">
          PioApp
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 sm:mb-6 text-center">Sistema de Gestão Oficial</p>

        {!showForgotPwd ? (
          <div className="space-y-4">
            <form onSubmit={handleLogin} autoComplete="on" className="space-y-4">
              {sessionExpiredMessage && !errorMessage && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-lg text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <span>{sessionExpiredMessage}</span>
                </div>
              )}
              {errorMessage && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                >
                  E-mail ou Nº de Matrícula
                </label>
                <input
                  id="login-identifier"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="ex: e-mail ou nº de matrícula"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setErrorMessage(null);
                  }}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded-lg text-sm focus:ring-2 focus:ring-blue-900 dark:focus:ring-blue-400 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                >
                  Palavra-passe
                </label>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-sm focus:ring-2 focus:ring-blue-900 dark:focus:ring-blue-400 focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="login-remember-me"
                  className="flex items-center gap-2 cursor-pointer select-none w-fit"
                >
                  <input
                    id="login-remember-me"
                    name="rememberMe"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const nextChecked = e.target.checked;
                      setRememberMe(nextChecked);
                      if (!nextChecked) {
                        clearRememberedLogin();
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-900 dark:accent-blue-400 focus:ring-2 focus:ring-blue-900 dark:focus:ring-blue-400 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    Lembrar credenciais no dispositivo
                  </span>
                </label>
                {rememberMe && (
                  <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400 pl-6">
                    Memoriza o e-mail/matrícula e mantém a sessão neste dispositivo. Contas de administrador não são memorizadas e expiram após 5 minutos. Por segurança, a palavra-passe é guardada apenas pelo navegador.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-md"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A consultar credenciais na nuvem...</span>
                  </>
                ) : (
                  'Entrar'
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowForgotPwd(true)}
                className="w-full text-xs text-slate-500 hover:text-blue-900 transition-colors"
              >
                Esqueci-me da senha
              </button>
            </form>

            {/* Secção de Inscrição e Reconfirmação Direta no Clube (Exclusiva do Ecrã de Login) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2">
              {enrollmentAvailability.isEnrollmentsOpen && (
                <button
                  type="button"
                  onClick={() => {
                    void refreshFromCloud();
                    setSubmittedRequest(null);
                    setEnrollmentModalTab('form');
                    setIsEnrollmentModalOpen(true);
                  }}
                  className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  <span>Fazer Inscrição no Clube</span>
                </button>
              )}
              {enrollmentAvailability.isReconfirmationOpen && (
                <button
                  type="button"
                  onClick={() => {
                    void refreshFromCloud();
                    setReconfLookupError(null);
                    setReconfTargetMember(null);
                    setReconfirmedMember(null);
                    setReconfPendingReview(null);
                    setReconfResultMeta(null);
                    setEnrollmentModalTab('reconfirmation');
                    setIsEnrollmentModalOpen(true);
                  }}
                  className="w-full py-2.5 px-4 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-blue-800" />
                  <span>Fazer Reconfirmação de Dados</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void refreshFromCloud();
                  setSubmittedRequest(null);
                  setLookupResult(null);
                  setEnrollmentModalTab('status');
                  setIsEnrollmentModalOpen(true);
                }}
                className="w-full text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-900 dark:hover:text-blue-400 transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <Search className="w-3 h-3" />
                <span>Consultar estado de inscrição</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRequestPasswordReset} className="space-y-4">
            {resetFeedback && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  resetFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetFeedback.message}</span>
              </div>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Introduza o seu E-mail ou Nº Membro para solicitar a redefinição de senha ao Administrador.
            </p>
            <input
              type="text"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setResetFeedback(null);
              }}
              className="w-full p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded-lg text-sm focus:ring-2 focus:ring-blue-900 dark:focus:ring-blue-400 focus:outline-none"
              required
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg font-bold text-sm transition-colors shadow-md"
            >
              Solicitar Redefinição
            </button>
            <button
              type="button"
              onClick={() => setShowForgotPwd(false)}
              className="w-full text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              Voltar
            </button>
          </form>
        )}
      </div>

      {/* Modal: Inscrição, Reconfirmação e Consulta de Estado (Ecrã de Login) */}
      <Modal
        isOpen={isEnrollmentModalOpen}
        onClose={() => {
          setIsEnrollmentModalOpen(false);
          setSubmittedRequest(null);
          setReconfirmedMember(null);
          setReconfPendingReview(null);
          setReconfResultMeta(null);
        }}
        title={
          enrollmentAvailability.isEnrollmentsOpen && enrollmentAvailability.isReconfirmationOpen
            ? 'Inscrição & Reconfirmação no Clube'
            : enrollmentAvailability.isReconfirmationOpen
            ? 'Reconfirmação de Dados no Clube'
            : enrollmentAvailability.isEnrollmentsOpen
            ? 'Inscrição Direta no Clube'
            : 'Consultar Estado de Inscrição'
        }
        description={
          enrollmentAvailability.isEnrollmentsOpen && enrollmentAvailability.isReconfirmationOpen
            ? 'Submeta uma nova inscrição, reconfirme/atualize os dados da sua ficha de membro ou consulte o seu estado.'
            : enrollmentAvailability.isReconfirmationOpen
            ? 'Reconfirme e atualize os dados e documentos da sua ficha de membro ou consulte o seu estado.'
            : enrollmentAvailability.isEnrollmentsOpen
            ? 'Preencha a ficha oficial de inscrição para avaliação e autorização da Secretaria do Clube.'
            : 'Consulte o estado da sua solicitação de inscrição ou situação documental no clube.'
        }
        maxWidth="3xl"
      >
        <div className="space-y-5">
          {/* Alternador entre Inscrição, Reconfirmação e Consulta de Estado */}
          <div className="flex flex-wrap border-b border-slate-200 dark:border-slate-700 gap-4">
            {enrollmentAvailability.isEnrollmentsOpen && (
              <button
                type="button"
                onClick={() => {
                  manualTabOverrideRef.current = true;
                  setEnrollmentModalTab('form');
                }}
                className={`pb-2.5 px-1 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
                  enrollmentModalTab === 'form'
                    ? 'border-blue-900 text-blue-900 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Formulário de Inscrição</span>
              </button>
            )}
            {enrollmentAvailability.isReconfirmationOpen && (
              <button
                type="button"
                onClick={() => {
                  manualTabOverrideRef.current = true;
                  setEnrollmentModalTab('reconfirmation');
                }}
                className={`pb-2.5 px-1 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
                  enrollmentModalTab === 'reconfirmation'
                    ? 'border-blue-900 text-blue-900 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reconfirmação de Dados</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                manualTabOverrideRef.current = true;
                setEnrollmentModalTab('status');
              }}
              className={`pb-2.5 px-1 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
                enrollmentModalTab === 'status'
                  ? 'border-blue-900 text-blue-900 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Consultar Estado da Inscrição</span>
            </button>
          </div>

          {enrollmentModalTab === 'form' && (enrollmentAvailability.isEnrollmentsOpen || submittedRequest) ? (
            submittedRequest ? (
              <div className="p-5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-black text-emerald-950 dark:text-emerald-200">
                      Solicitação de Inscrição Submetida com Sucesso!
                    </h3>
                    <p className="text-emerald-900 dark:text-emerald-300 mt-1 leading-relaxed">
                      A sua ficha foi enviada para a aba <strong>Solicitação de Inscrição</strong> e aguarda a autorização da Secretaria do Clube.
                    </p>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-emerald-200 dark:border-emerald-800/60 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Protocolo da Solicitação</span>
                    <span className="font-mono font-black text-blue-900 dark:text-blue-300 text-sm">{submittedRequest.protocolNumber}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Nº de Matrícula Gerado Automaticamente</span>
                    <span className="font-mono font-black text-blue-900 dark:text-blue-300 text-sm">{submittedRequest.manualNumber}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Nome Completo</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{submittedRequest.fullName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Estado Atual</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[10px]">
                      <Clock className="w-3 h-3" />
                      Pendente · Aguardando visualização da Secretaria
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Entrega de Documentos (B.I. e Fotografia)</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {submittedRequest.documentDeliveryMethod === 'anexar_digital'
                        ? `Anexados digitalmente (${[submittedRequest.biDocumentFileName, submittedRequest.photoDocumentFileName]
                            .filter(Boolean)
                            .join(' · ')})`
                        : 'Entrega presencial na Secretaria do Clube'}
                    </span>
                  </div>
                  {(submittedRequest.enrollmentFeeReported || submittedRequest.enrollmentFeePaymentMode === 'pagar_depois' || submittedRequest.enrollmentFeePaymentMode === 'numerario_presencial') && (
                    <div className="sm:col-span-2">
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Taxa de Inscrição (Tesouraria)</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {submittedRequest.enrollmentFeePaymentMode === 'numerario_presencial' && submittedRequest.enrollmentFeeReported
                          ? `${submittedRequest.enrollmentFeeReported.feeTitle} · ${formatKz(submittedRequest.enrollmentFeeReported.amountInCents)} (Entrega presencial em Numerário — pendente de confirmação pelo Tesoureiro)`
                          : submittedRequest.enrollmentFeePaymentMode === 'pagar_agora' && submittedRequest.enrollmentFeeReported
                          ? `${submittedRequest.enrollmentFeeReported.feeTitle} · ${formatKz(submittedRequest.enrollmentFeeReported.amountInCents)} (Comprovativo Ref: ${submittedRequest.enrollmentFeeReported.referenceCode} enviado à Tesouraria)`
                          : 'Selecionou regularizar depois junto da Tesouraria'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[11px] leading-relaxed">
                  <strong>Comprovativo Oficial de Inscrição:</strong> Assim que a Secretaria concluir a validação da sua inscrição (e a Tesouraria confirmar a taxa, quando aplicável), o seu{' '}
                  <strong>Comprovativo de Inscrição Bem-Sucedida</strong> ficará imediatamente disponível para download na aba{' '}
                  <strong>"Consultar Estado da Inscrição"</strong>.
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {(() => {
                    const lookupUrl =
                      typeof window !== 'undefined'
                        ? `${window.location.origin}${window.location.pathname}`
                        : '';
                    const waHref = buildEnrollmentProtocolWhatsAppHref({
                      phone: submittedRequest.phone,
                      clubName: state.settings.clubName,
                      fullName: submittedRequest.fullName,
                      protocolNumber: submittedRequest.protocolNumber,
                      manualNumber: submittedRequest.manualNumber,
                      status: submittedRequest.status,
                      lookupUrl,
                      template: state.settings.shareMessageTemplates?.protocolo,
                    });
                    if (!waHref) return null;
                    return (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar Protocolo por WhatsApp</span>
                      </a>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => {
                      const reqCopy = submittedRequest;
                      setStatusLookupBI(reqCopy.identityCardNumber || reqCopy.manualNumber);
                      setStatusLookupBirth(reqCopy.birthDate);
                      setLookupResult({ kind: 'enrollment_request', request: reqCopy });
                      setSubmittedRequest(null);
                      setEnrollmentModalTab('status');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-blue-900 dark:text-blue-300 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Consultar Estado da Inscrição</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmittedRequest(null)}
                    className="px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    Fazer Outra Inscrição
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEnrollmentModalOpen(false);
                      setSubmittedRequest(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : (
              <MemberRegistrationForm
                mode="self_enrollment"
                units={state.settings.units}
                enrollmentFeeConfig={state.settings.enrollmentConfig}
                accounts={state.accounts}
                fees={state.fees}
                existingMembers={state.members}
                existingEnrollmentRequests={state.enrollmentRequests}
                onOpenStatusLookup={() => {
                  setEnrollmentModalTab('status');
                }}
                onSubmit={async (formData) => {
                  const res = await submitEnrollmentRequest(formData);
                  if (res.success && res.request) {
                    setSubmittedRequest(res.request);
                  }
                  return res;
                }}
                onCancel={() => {
                  setIsEnrollmentModalOpen(false);
                  setSubmittedRequest(null);
                }}
              />
            )
          ) : enrollmentModalTab === 'reconfirmation' && (enrollmentAvailability.isReconfirmationOpen || reconfirmedMember || reconfPendingReview) ? (
            reconfPendingReview ? (
              <div className="p-5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <Clock className="w-6 h-6 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-black text-amber-950 dark:text-amber-200">
                      Reconfirmação com Alterações Enviada para Análise da Secretaria
                    </h3>
                    <p className="text-amber-900 dark:text-amber-300 mt-1 leading-relaxed">
                      Como efetuou alterações nos seus dados cadastrais ou documentos, o pedido{' '}
                      <strong className="font-mono">{reconfPendingReview.id}</strong> foi encaminhado para análise da Secretaria. Os seus dados anteriores mantêm-se inalterados até à devida <strong>validação ou rejeição</strong> pela Secretaria.
                    </p>
                  </div>
                </div>

                {reconfResultMeta?.feePendingTreasury && (
                  <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-950 dark:text-amber-200 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>
                        Taxa de Inscrição na Reconfirmação:{' '}
                        {reconfResultMeta.feePaymentMode === 'numerario_presencial'
                          ? 'Entrega em Numerário Reportada ao Tesoureiro'
                          : 'Comprovativo Enviado à Tesouraria'}
                      </span>
                    </div>
                    {state.settings.enrollmentConfig?.enrollmentFeeRequired ? (
                      <p className="text-[11px] leading-relaxed">
                        Como a taxa de inscrição é <strong>obrigatória no ato da reconfirmação</strong>, o acesso ao sistema com as suas credenciais permanecerá <strong>temporariamente bloqueado</strong> até que a Secretaria valide as alterações e o Tesoureiro confirme o recebimento/comprovativo em <strong>"Comprovativos Reportados"</strong> (ou decisão do Diretor).
                      </p>
                    ) : (
                      <p className="text-[11px] leading-relaxed">
                        O seu registo de pagamento foi encaminhado ao Tesoureiro para conferência em <strong>"Comprovativos Reportados"</strong>.
                      </p>
                    )}
                  </div>
                )}

                <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-amber-200 dark:border-amber-800/60 space-y-2 text-xs">
                  <div className="font-bold text-slate-800 dark:text-white">
                    Alterações Submetidas para Análise ({reconfPendingReview.changedFields.length}):
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {reconfPendingReview.changedFields.map((ch) => (
                      <div key={ch.field} className="p-2 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-700">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{ch.label}:</span>{' '}
                        <span className="line-through text-slate-400 mr-1.5">{ch.beforeValue}</span>
                        →{' '}
                        <span className="font-semibold text-blue-900 dark:text-blue-300 ml-1">{ch.afterValue}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[11px] leading-relaxed">
                  <strong>Comprovativo Oficial de Reconfirmação:</strong> Assim que a Secretaria concluir a validação das alterações submetidas (e a Tesouraria confirmar qualquer taxa pendente), o seu{' '}
                  <strong>Comprovativo de Reconfirmação Bem-Sucedida</strong> ficará disponível para download na aba{' '}
                  <strong>"Consultar Estado da Inscrição"</strong>.
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReconfPendingReview(null);
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                      setEnrollmentModalTab('status');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-blue-900 dark:text-blue-300 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Consultar Estado da Inscrição
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReconfPendingReview(null);
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-amber-900 dark:text-amber-300 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Reconfirmar Outro Membro
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEnrollmentModalOpen(false);
                      setReconfPendingReview(null);
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : reconfirmedMember ? (
              <div
                className={`p-5 rounded-xl space-y-4 text-xs border ${
                  reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                <div className="flex items-start gap-3">
                  {reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired ? (
                    <Clock className="w-6 h-6 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h3
                      className={`text-sm font-black ${
                        reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired
                          ? 'text-amber-950 dark:text-amber-200'
                          : 'text-emerald-950 dark:text-emerald-200'
                      }`}
                    >
                      {reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired
                        ? 'Reconfirmação Registada · Aguardando Confirmação da Tesouraria'
                        : 'Reconfirmação de Dados Concluída com Sucesso!'}
                    </h3>
                    <p
                      className={`mt-1 leading-relaxed ${
                        reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired
                          ? 'text-amber-900 dark:text-amber-300'
                          : 'text-emerald-900 dark:text-emerald-300'
                      }`}
                    >
                      {reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired
                        ? reconfResultMeta.feePaymentMode === 'numerario_presencial'
                          ? 'Os seus dados cadastrais foram confirmados e a entrega presencial em numerário foi reportada à Tesouraria. Como a taxa é obrigatória, a entrada no sistema com as suas credenciais permanecerá bloqueada até o Tesoureiro confirmar a receção dos valores.'
                          : 'Os seus dados cadastrais foram confirmados e o seu comprovativo foi enviado para "Comprovativos Reportados". Como a taxa é obrigatória, a entrada no sistema com as suas credenciais permanecerá bloqueada até o Tesoureiro validar o pagamento (ou mediante decisão do Diretor em caso de recusa).'
                        : 'Os seus dados cadastrais e documentos foram confirmados na Secretaria. O seu estado está agora Ativo (e a sua conta de acesso vinculada, caso exista, foi reativada) e permanecerá Ativo após o encerramento do período.'}
                    </p>
                  </div>
                </div>

                {reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired && (
                  <div className="p-3 rounded-lg bg-white/90 dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-[11px]">
                    Pode acompanhar o estado da verificação ou regularizar um eventual pedido de reenvio do Diretor na aba{' '}
                    <strong>"Consultar Estado da Inscrição"</strong> no ecrã de login.
                  </div>
                )}

                <div className="bg-white dark:bg-slate-800 p-4 rounded-lg border border-emerald-200 dark:border-emerald-800/60 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Nome Completo</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{reconfirmedMember.fullName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Nº de Matrícula</span>
                    <span className="font-mono font-black text-blue-900 dark:text-blue-300">{reconfirmedMember.manualNumber}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Estado Atual</span>
                    {reconfResultMeta?.feePendingTreasury && state.settings.enrollmentConfig?.enrollmentFeeRequired ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[10px]">
                        Aguarda Confirmação da Tesouraria
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold text-[10px]">
                        Ativo · Reconfirmado
                      </span>
                    )}
                  </div>
                  {reconfirmedMember.lastReconfirmedAt && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Data da Reconfirmação</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatDateTimeAO(reconfirmedMember.lastReconfirmedAt)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {(() => {
                    const matchedCert =
                      reconfResultMeta?.certificate ||
                      (state.enrollmentCertificates || [])
                        .filter((c) => c.type === 'reconfirmacao' && c.memberId === reconfirmedMember.id)
                        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''))[0];
                    if (!matchedCert) return null;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setPrintingCertificate(matchedCert)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-300 dark:border-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Imprimir Comprovativo</span>
                        </button>
                        {matchedCert.type !== 'inscricao' && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadEnrollmentCompletionCertificatePdf({
                                certificate: matchedCert,
                                settings: state.settings,
                                member: reconfirmedMember,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar Comprovativo ({matchedCert.certificateNumber})</span>
                          </button>
                        )}
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => {
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                      setEnrollmentModalTab('status');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-blue-900 dark:text-blue-300 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Consultar Estado da Inscrição
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Reconfirmar Outro Membro
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEnrollmentModalOpen(false);
                      setReconfirmedMember(null);
                      setReconfTargetMember(null);
                      setReconfResultMeta(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : reconfTargetMember ? (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setReconfTargetMember(null);
                      setReconfLookupError(null);
                    }}
                    className="text-[11px] font-semibold text-blue-900 dark:text-blue-300 hover:underline"
                  >
                    ← Localizar outro registo
                  </button>
                </div>
                <MemberReconfirmationForm
                  member={reconfTargetMember}
                  currentPeriodId={enrollmentAvailability.periodId}
                  onSubmit={async (formData) => {
                    const res = await submitMemberReconfirmation(reconfTargetMember.id, formData);
                    if (res.success) {
                      setReconfResultMeta({
                        feePendingTreasury: res.feePendingTreasury,
                        feePaymentMode: res.feePaymentMode,
                        certificate: res.certificate,
                      });
                      if (res.pendingReview && res.reviewRequest) {
                        setReconfPendingReview(res.reviewRequest);
                        setReconfirmedMember(null);
                      } else if (res.member) {
                        setReconfPendingReview(null);
                        setReconfirmedMember(res.member);
                        setReconfTargetMember(res.member);
                      }
                    }
                    return res;
                  }}
                  onCancel={() => {
                    setReconfTargetMember(null);
                    setIsEnrollmentModalOpen(false);
                  }}
                />
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Membros já registados ou com inscrição validada: introduza o seu{' '}
                  <strong className="text-slate-900 dark:text-white">Número do B.I. (ou Nº de Matrícula)</strong> e a sua{' '}
                  <strong className="text-slate-900 dark:text-white">Data de Nascimento</strong> para confirmar e atualizar os seus dados e documentos.
                </p>

                {reconfLookupError && (
                  <div
                    className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      reconfLookupAlreadyDone
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {reconfLookupAlreadyDone ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{reconfLookupError}</span>
                    </div>
                    {reconfLookupAlreadyDone && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusLookupBI(reconfLookupId);
                          setStatusLookupBirth(reconfLookupBirth);
                          const matchedLookup = lookupMemberOrEnrollmentStatus(
                            state.members || [],
                            state.enrollmentRequests || [],
                            reconfLookupId,
                            reconfLookupBirth
                          );
                          setLookupResult(matchedLookup || 'not_found');
                          setEnrollmentModalTab('status');
                        }}
                        className="px-3 py-1.5 text-[11px] font-bold bg-white dark:bg-slate-800 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-slate-700 rounded-lg shrink-0 cursor-pointer"
                      >
                        Consultar Estado / Comprovativo
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleLookupMemberForReconfirmation} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">Nº do B.I. ou Matrícula</label>
                    <input
                      type="text"
                      placeholder="007849312LA041 ou EBX-..."
                      value={reconfLookupId}
                      onChange={(e) => {
                        setReconfLookupId(e.target.value);
                        setReconfLookupError(null);
                        setReconfLookupAlreadyDone(false);
                      }}
                      className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded font-mono uppercase focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">Data de Nascimento</label>
                    <input
                      type="date"
                      value={reconfLookupBirth}
                      onChange={(e) => {
                        setReconfLookupBirth(e.target.value);
                        setReconfLookupError(null);
                        setReconfLookupAlreadyDone(false);
                      }}
                      className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingReconf}
                    className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg transition-colors disabled:opacity-50"
                  >
                    {isSearchingReconf ? 'A localizar...' : 'Localizar Registo'}
                  </button>
                </form>
              </div>
            )
          ) : (
            <div className="space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                Candidatos com inscrição submetida ou membros já registados na Secretaria: introduza o seu{' '}
                <strong className="text-slate-900 dark:text-white">Número do B.I. (ou Nº de Matrícula)</strong> e a sua{' '}
                <strong className="text-slate-900 dark:text-white">Data de Nascimento</strong> para consultar o estado da inscrição e verificar se está{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">Regularizado</strong> ou com <strong className="text-amber-700 dark:text-amber-400">Falta de Documento</strong>.
              </p>

              <form onSubmit={handleLookupEnrollmentStatus} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">Nº do B.I. ou Matrícula</label>
                  <input
                    type="text"
                    placeholder="007849312LA041 ou EBX-..."
                    value={statusLookupBI}
                    onChange={(e) => {
                      setStatusLookupBI(e.target.value);
                      setLookupResult(null);
                    }}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 rounded font-mono uppercase focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">Data de Nascimento</label>
                  <input
                    type="date"
                    value={statusLookupBirth}
                    onChange={(e) => {
                      setStatusLookupBirth(e.target.value);
                      setLookupResult(null);
                    }}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded focus:ring-1 focus:ring-blue-900 dark:focus:ring-blue-400"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-lg transition-colors"
                >
                  Consultar Estado
                </button>
              </form>

              {lookupResult === 'not_found' && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300">
                  Nenhum registo de membro ou solicitação de inscrição encontrado com estes dados.
                </div>
              )}

              {lookupResult && lookupResult !== 'not_found' && (
                <EnrollmentStatusCard
                  registeredMember={lookupResult.member}
                  request={lookupResult.request}
                  reconfirmationInfo={{
                    isReconfirmationOpen: enrollmentAvailability.isReconfirmationOpen,
                    periodId: enrollmentAvailability.periodId,
                    onStartReconfirmation: !evaluateMemberReconfirmationPeriodLock({
                      member: lookupResult.member,
                      enrollmentConfig: state.settings.enrollmentConfig,
                      reconfirmationRequests: state.reconfirmationRequests,
                    }).isLocked
                      ? (m) => {
                          setReconfTargetMember(m);
                          setReconfirmedMember(null);
                          setReconfLookupError(null);
                          setReconfLookupAlreadyDone(false);
                          setEnrollmentModalTab('reconfirmation');
                        }
                      : undefined,
                  }}
                  selfServiceAccount={{
                    users: state.users,
                    onCreateAccount: createSelfServiceMemberAccount,
                  }}
                />
              )}
            </div>
          )}
        </div>
      </Modal>

      <EnrollmentCertificatePrintModal
        certificate={printingCertificate}
        member={reconfirmedMember}
        onClose={() => setPrintingCertificate(null)}
      />
    </div>
  );
};

