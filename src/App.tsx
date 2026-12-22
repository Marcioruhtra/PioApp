/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ClubProvider, useClub } from './context/ClubContext';
import { ModuleName } from './types';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileNav } from './components/layout/MobileNav';
import { LoginScreen } from './components/layout/LoginScreen';
import { NotificationCenterModal } from './components/common/NotificationCenterModal';
import { ToastContainer, ToastMessage } from './components/common/ToastContainer';
import { logOutUser } from './firebase';
import {
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_MS,
  isSessionInactive,
} from './utils/inactivity';
import {
  clearRememberedLogin,
  isAdminAccount,
  isRememberedSessionStored,
  shouldEnforceInactivityTimeout,
} from './utils/rememberedLogin';
import {
  hasMemberPortalAccess,
  isInstitutionalAccountRecord,
  resolveLinkedMember,
} from './services/accountSyncService';
import { getAccountLoginBlockReason } from './services/enrollmentService';
import { requestPushPermission } from './services/pushService';

// Módulos
import { DashboardModule } from './components/modules/DashboardModule';
import { MembersModule } from './components/modules/MembersModule';
import { TreasuryModule } from './components/modules/TreasuryModule';
import { ActivitiesModule } from './components/modules/ActivitiesModule';
import { TrainingModule } from './components/modules/TrainingModule';
import { DocumentsModule } from './components/modules/DocumentsModule';
import { MemberPortalModule } from './components/modules/MemberPortalModule';
import { CircularsModule } from './components/modules/CircularsModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { AuditAndAdminModule } from './components/modules/AuditAndAdminModule';
import { ChaplaincyModule } from './components/modules/ChaplaincyModule';
import { SuggestionsModule } from './components/modules/SuggestionsModule';
import { MessagingModule } from './components/modules/MessagingModule';
import { AssociateDirectorModule } from './components/modules/AssociateDirectorModule';
import { MusicModule } from './components/modules/MusicModule';
import { MyTeamModule } from './components/modules/MyTeamModule';

const LAST_ACTIVITY_STORAGE_KEY = 'pioapp_last_activity_at';
const INACTIVITY_LOGOUT_MESSAGE =
  'A sua sessão foi encerrada automaticamente após 5 minutos de inatividade por motivos de segurança.';

const MainAppContent: React.FC = () => {
  const { state, can, currentUser, isQuotaExceeded, isCloudLoading, toasts, dismissToast, addToast } = useClub();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (
      sessionStorage.getItem('pioapp_authenticated_session') ||
      sessionStorage.getItem('pioapp_current_user')
    ) {
      return true;
    }
    const localUserRaw = localStorage.getItem('pioapp_current_user');
    if (localUserRaw) {
      try {
        const parsed = JSON.parse(localUserRaw);
        if (isAdminAccount(parsed)) {
          localStorage.removeItem('pioapp_authenticated_session');
          localStorage.removeItem('pioapp_current_user');
          clearRememberedLogin();
          return false;
        }
        return true;
      } catch {
        localStorage.removeItem('pioapp_authenticated_session');
        localStorage.removeItem('pioapp_current_user');
        return false;
      }
    }
    return Boolean(localStorage.getItem('pioapp_authenticated_session'));
  });
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleName>('dashboard');
  const [navigationIntent, setNavigationIntent] = useState<{
    module: ModuleName;
    tab: string;
    ts: number;
  } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const lastActivityRef = React.useRef<number>(Date.now());
  const lastThrottleRef = React.useRef<number>(0);
  const inactivityWarningShownRef = React.useRef<boolean>(false);

  const performLogout = React.useCallback(async (expiredReason?: string) => {
    await logOutUser();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('pioapp_authenticated_session');
      localStorage.removeItem('pioapp_current_user');
      localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      sessionStorage.removeItem('pioapp_authenticated_session');
      sessionStorage.removeItem('pioapp_current_user');
      sessionStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
    }
    inactivityWarningShownRef.current = false;
    setSessionExpiredMessage(expiredReason || null);
    setIsAuthenticated(false);
  }, []);

  // Garante que uma sessão guardada é validada em tempo real contra os utilizadores vivos da nuvem
  React.useEffect(() => {
    if (!isCloudLoading && isAuthenticated && currentUser && currentUser.id !== 'INST-001' && state.users.length > 0) {
      const liveUser = state.users.find(
        (u) =>
          u.id === currentUser.id ||
          (u.linkedMemberId && currentUser.linkedMemberId && u.linkedMemberId === currentUser.linkedMemberId) ||
          (u.email && currentUser.email && u.email.toLowerCase() === currentUser.email.toLowerCase())
      );
      if (!liveUser) {
        performLogout('A sua conta de utilizador foi removida ou já não se encontra registada no sistema.');
        return;
      }
      const resolvedMember = isInstitutionalAccountRecord(liveUser)
        ? undefined
        : resolveLinkedMember(liveUser, state.members);
      const blockReason = getAccountLoginBlockReason({
        user: liveUser,
        resolvedMember,
        enrollmentConfig: state.settings.enrollmentConfig,
        genericErrorMessage:
          'A sua conta de utilizador encontra-se desativada. Contacte a Direção ou o Administrador.',
      });
      if (blockReason) {
        performLogout(blockReason);
      }
    }
  }, [
    isCloudLoading,
    isAuthenticated,
    currentUser,
    state.users,
    state.members,
    state.settings.enrollmentConfig,
    performLogout,
  ]);

  // Função global de encerramento automático por inatividade (5 minutos)
  // Contas de administrador permanecem sempre com limite de 5 minutos.
  // Contas não-administrativas com "Lembrar credenciais" ativo não expiram em 5 minutos.
  React.useEffect(() => {
    if (!isAuthenticated || isCloudLoading || typeof window === 'undefined') {
      return;
    }

    const hasRememberedSession = isRememberedSessionStored(window.localStorage);
    if (!shouldEnforceInactivityTimeout(currentUser, hasRememberedSession)) {
      sessionStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      inactivityWarningShownRef.current = false;
      return;
    }

    const now = Date.now();
    const storedLastRaw = sessionStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    const storedLast = storedLastRaw ? Number(storedLastRaw) : NaN;

    if (Number.isFinite(storedLast) && isSessionInactive(storedLast, now, INACTIVITY_TIMEOUT_MS)) {
      performLogout(INACTIVITY_LOGOUT_MESSAGE);
      return;
    }

    lastActivityRef.current = now;
    lastThrottleRef.current = now;
    inactivityWarningShownRef.current = false;
    sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));

    const registerActivity = () => {
      const currentNow = Date.now();
      // Se já expirou antes deste evento (ex: separador em suspensão), encerra imediatamente
      if (isSessionInactive(lastActivityRef.current, currentNow, INACTIVITY_TIMEOUT_MS)) {
        performLogout(INACTIVITY_LOGOUT_MESSAGE);
        return;
      }
      if (currentNow - lastThrottleRef.current < 1000) {
        return;
      }
      lastThrottleRef.current = currentNow;
      lastActivityRef.current = currentNow;
      inactivityWarningShownRef.current = false;
      try {
        sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(currentNow));
      } catch {
        // Ignorado em ambientes restritos
      }
    };

    const checkInactivity = () => {
      const currentNow = Date.now();
      const elapsed = currentNow - lastActivityRef.current;

      if (isSessionInactive(lastActivityRef.current, currentNow, INACTIVITY_TIMEOUT_MS)) {
        performLogout(INACTIVITY_LOGOUT_MESSAGE);
        return;
      }

      if (elapsed >= INACTIVITY_WARNING_MS && !inactivityWarningShownRef.current) {
        inactivityWarningShownRef.current = true;
        addToast(
          'Aviso de Segurança da Sessão',
          'Sessão prestes a encerrar por inatividade (menos de 1 minuto restante). Interaja para continuar autenticado.',
          'warning'
        );
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      checkInactivity();
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'mousedown',
      'mousemove',
      'keydown',
      'scroll',
      'touchstart',
      'pointerdown',
      'click',
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, registerActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const intervalId = window.setInterval(checkInactivity, 10000);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, registerActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, isCloudLoading, currentUser?.id, currentUser?.role, performLogout, addToast]);

  const canAccessMemberPortal = React.useMemo(
    () => hasMemberPortalAccess(currentUser, state.members) && can('member_portal', 'VIEW'),
    [currentUser, state.members, state.settings.permissionsMatrix]
  );

  const canAccessModule = React.useCallback(
    (mod: ModuleName): boolean => {
      if (mod === 'member_portal') return hasMemberPortalAccess(currentUser, state.members) && can('member_portal', 'VIEW');
      if (mod === 'treasury') {
        return can('treasury', 'VIEW') || can('treasury', 'CONFIGURE_QUOTAS') || can('treasury', 'WAIVE_QUOTA_DEBT');
      }
      if (mod === 'suggestions') {
        return can('suggestions', 'VIEW') || currentUser.role === 'diretor' || currentUser.role === 'admin_tecnico';
      }
      return can(mod, 'VIEW');
    },
    [currentUser, state.members, can]
  );

  const navigateToModule = React.useCallback(
    (mod: ModuleName, tab?: string) => {
      if (mod === 'member_portal' && !hasMemberPortalAccess(currentUser, state.members)) {
        addToast(
          'Acesso Negado ao Portal do Membro',
          'Esta conta de utilizador não está vinculada a uma ficha de membro.',
          'warning'
        );
        return;
      }
      if (!canAccessModule(mod)) {
        addToast(
          'Acesso Restrito',
          'O seu perfil não possui permissão de visualização para este módulo.',
          'warning'
        );
        return;
      }
      if (tab) {
        setNavigationIntent({ module: mod, tab, ts: Date.now() });
      } else {
        setNavigationIntent(null);
      }
      setActiveModule(mod);
    },
    [currentUser, state.members, addToast, canAccessModule]
  );

  React.useEffect(() => {
    if (isAuthenticated && !isCloudLoading && currentUser) {
      const fallbackModules: ModuleName[] = [
        'members',
        'treasury',
        'activities',
        'training',
        'documents',
        'my_team',
        'requests',
        'chaplaincy',
        'suggestions',
        'messaging',
        'music',
        'reports',
        'settings',
        'audit',
      ];
      const path = typeof window !== 'undefined' ? window.location.pathname : '';
      let initialMod: ModuleName = canAccessMemberPortal
        ? 'member_portal'
        : canAccessModule('dashboard')
        ? 'dashboard'
        : fallbackModules.find((m) => canAccessModule(m)) || 'dashboard';

      if (path.includes('/portal') && canAccessMemberPortal) {
        initialMod = 'member_portal';
      } else if (path.includes('/tesouraria') && canAccessModule('treasury')) {
        initialMod = 'treasury';
      } else if (path.includes('/painel') && canAccessModule('dashboard')) {
        initialMod = 'dashboard';
      }

      setActiveModule(initialMod);
      // Apenas regista subscrição de push se o utilizador já tiver concedido permissão expressa no navegador
      try {
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          requestPushPermission(currentUser.id).catch(() => {});
        }
      } catch {
        // Ignorado em caso de iframe restrito
      }
    }
  }, [isAuthenticated, isCloudLoading, currentUser?.id]);

  // Se o utilizador estiver no Portal do Membro e perder a vinculação em tempo real, redireciona de imediato
  React.useEffect(() => {
    if (isAuthenticated && !isCloudLoading && activeModule === 'member_portal' && !canAccessMemberPortal) {
      setActiveModule(canAccessModule('dashboard') ? 'dashboard' : 'my_team');
    }
  }, [isAuthenticated, isCloudLoading, activeModule, canAccessMemberPortal, canAccessModule]);

  if (isCloudLoading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-slate-900 text-white p-6">
        <img src="/assets/aistudio/logo.png" alt="PioApp" className="w-20 h-20 object-contain mb-4 animate-pulse" />
        <h1 className="text-xl font-black tracking-tight mb-1">PioApp</h1>
        <p className="text-xs text-slate-300 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>A sincronizar dados em tempo real com a nuvem...</span>
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        sessionExpiredMessage={sessionExpiredMessage}
        onClearSessionExpiredMessage={() => setSessionExpiredMessage(null)}
        onLogin={() => {
          const now = Date.now();
          lastActivityRef.current = now;
          lastThrottleRef.current = now;
          inactivityWarningShownRef.current = false;
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
          }
          setSessionExpiredMessage(null);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  const handleLogout = () => performLogout();

  return (
    <div className="min-h-screen pt-16 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col font-sans selection:bg-blue-900 selection:text-white w-full max-w-full overflow-x-clip min-w-0">
      {/* Topo Institucional Fixo */}
      <Navbar
        onToggleSidebar={() => setIsMobileOpen(!isMobileOpen)}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      {/* Notificação informativa de cota diária do Firebase */}
      {isQuotaExceeded && (
        <div className="bg-sky-50 border-b border-sky-200 px-4 py-1.5 text-xs text-sky-900 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500"></span>
            <strong>Limite Temporário de Escritas:</strong> A cota diária gratuita de escritas do Firebase foi atingida. As alterações desta sessão aguardam o próximo ciclo de sincronização.
          </span>
        </div>
      )}

      {/* Layout com Sidebar e Área de Conteúdo */}
      <div className="flex-1 flex w-full max-w-full min-w-0 overflow-x-clip">
        {/* Barra Lateral de Navegação */}
        <Sidebar
          activeModule={activeModule}
          onSelectModule={navigateToModule}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          isMobileOpen={isMobileOpen}
          onCloseMobile={() => setIsMobileOpen(false)}
          onLogout={handleLogout}
        />

        {/* Área Principal de Trabalho */}
        <main
          className={`flex-1 min-w-0 w-full max-w-full overflow-x-hidden transition-all duration-200 p-3 sm:p-6 lg:p-8 pb-20 lg:pb-8 ${
            sidebarCollapsed ? 'lg:ml-20' : 'lg:ml-64'
          }`}
        >
          <div className="w-full max-w-7xl mx-auto min-w-0">
            {activeModule === 'dashboard' && canAccessModule('dashboard') && (
              <DashboardModule onNavigate={navigateToModule} />
            )}
            {activeModule === 'associate_director' && canAccessModule('associate_director') && (
              <AssociateDirectorModule
                onNavigate={navigateToModule}
                requestedTab={navigationIntent?.module === 'associate_director' ? navigationIntent : null}
              />
            )}
            {activeModule === 'members' && canAccessModule('members') && (
              <MembersModule
                requestedTab={navigationIntent?.module === 'members' ? navigationIntent : null}
              />
            )}
            {activeModule === 'treasury' && canAccessModule('treasury') && (
              <TreasuryModule
                requestedTab={navigationIntent?.module === 'treasury' ? navigationIntent : null}
              />
            )}
            {activeModule === 'activities' && canAccessModule('activities') && (
              <ActivitiesModule
                requestedTab={navigationIntent?.module === 'activities' ? navigationIntent : null}
              />
            )}
            {activeModule === 'training' && canAccessModule('training') && (
              <TrainingModule
                requestedTab={navigationIntent?.module === 'training' ? navigationIntent : null}
              />
            )}
            {activeModule === 'documents' && canAccessModule('documents') && <DocumentsModule />}
            {activeModule === 'member_portal' && canAccessModule('member_portal') && (
              <MemberPortalModule
                requestedTab={navigationIntent?.module === 'member_portal' ? navigationIntent : null}
              />
            )}
            {activeModule === 'requests' && canAccessModule('requests') && <CircularsModule />}
            {activeModule === 'reports' && canAccessModule('reports') && <ReportsModule />}
            {activeModule === 'settings' && canAccessModule('settings') && <SettingsModule />}
            {activeModule === 'audit' && canAccessModule('audit') && (
              <AuditAndAdminModule
                requestedTab={navigationIntent?.module === 'audit' ? navigationIntent : null}
              />
            )}
            {activeModule === 'chaplaincy' && canAccessModule('chaplaincy') && (
              <ChaplaincyModule
                requestedTab={navigationIntent?.module === 'chaplaincy' ? navigationIntent : null}
              />
            )}
            {activeModule === 'suggestions' && canAccessModule('suggestions') && <SuggestionsModule />}
            {activeModule === 'messaging' && canAccessModule('messaging') && <MessagingModule />}
            {activeModule === 'music' && canAccessModule('music') && <MusicModule />}
            {activeModule === 'my_team' && canAccessModule('my_team') && (
              <MyTeamModule
                requestedTab={navigationIntent?.module === 'my_team' ? navigationIntent : null}
              />
            )}
          </div>
        </main>
      </div>

      {/* Navegação Inferior Móvel para Telemóveis */}
      <MobileNav
        activeModule={activeModule}
        onSelectModule={navigateToModule}
        onOpenSidebar={() => setIsMobileOpen(true)}
      />

      {/* Centro de Notificações Modal */}
      <NotificationCenterModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onNavigate={navigateToModule}
      />

      {/* Contentor de Toasts Flutuantes */}
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
      />
    </div>
  );
};

export default function App() {
  return (
    <ClubProvider>
      <MainAppContent />
    </ClubProvider>
  );
}
