export const REMEMBERED_LOGIN_STORAGE_KEY = 'pioapp_remembered_login';
export const INSTITUTIONAL_ADMIN_IDENTIFIER = '123456789001';
export const INSTITUTIONAL_ADMIN_ID = 'INST-001';

export interface RememberedLoginData {
  identifier: string;
  remember: true;
}

export interface SessionIdentityLike {
  id?: string | null;
  role?: string | null;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const getDefaultStorage = (): KeyValueStorage | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const isAdminAccount = (user?: SessionIdentityLike | null): boolean => {
  if (!user) return false;
  return user.role === 'admin_tecnico' || user.id === INSTITUTIONAL_ADMIN_ID;
};

export const canRememberCredentials = (user?: SessionIdentityLike | null): boolean => {
  return !isAdminAccount(user);
};

export const isRememberedSessionStored = (
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage()
): boolean => {
  if (!storage) return false;
  try {
    return Boolean(
      storage.getItem('pioapp_authenticated_session') || storage.getItem('pioapp_current_user')
    );
  } catch {
    return false;
  }
};

export const shouldEnforceInactivityTimeout = (
  user?: SessionIdentityLike | null,
  hasRememberedSession: boolean = false
): boolean => {
  // Contas de administrador permanecem SEMPRE limitadas a 5 minutos de inatividade.
  if (isAdminAccount(user)) {
    return true;
  }
  // Contas não-administrativas com "Lembrar credenciais" ativo não expiram em 5 minutos.
  if (hasRememberedSession) {
    return false;
  }
  return true;
};

export const loadRememberedLogin = (
  storage: KeyValueStorage | null = getDefaultStorage()
): RememberedLoginData | null => {
  if (!storage) return null;
  try {
    const raw = storage.getItem(REMEMBERED_LOGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.remember === true &&
      typeof parsed.identifier === 'string' &&
      parsed.identifier.trim().length > 0
    ) {
      const cleanId = parsed.identifier.trim();
      if (cleanId === INSTITUTIONAL_ADMIN_IDENTIFIER) {
        storage.removeItem(REMEMBERED_LOGIN_STORAGE_KEY);
        return null;
      }
      return {
        identifier: cleanId,
        remember: true,
      };
    }
    return null;
  } catch {
    return null;
  }
};

export const saveRememberedLogin = (
  identifier: string,
  remember: boolean,
  storage: KeyValueStorage | null = getDefaultStorage()
): void => {
  if (!storage) return;
  try {
    const cleanId = identifier.trim();
    if (remember && cleanId && cleanId !== INSTITUTIONAL_ADMIN_IDENTIFIER) {
      const payload: RememberedLoginData = {
        identifier: cleanId,
        remember: true,
      };
      storage.setItem(REMEMBERED_LOGIN_STORAGE_KEY, JSON.stringify(payload));
    } else {
      storage.removeItem(REMEMBERED_LOGIN_STORAGE_KEY);
    }
  } catch {
    // Ignorado em ambientes restritos
  }
};

export const clearRememberedLogin = (
  storage: KeyValueStorage | null = getDefaultStorage()
): void => {
  if (!storage) return;
  try {
    storage.removeItem(REMEMBERED_LOGIN_STORAGE_KEY);
  } catch {
    // Ignorado em ambientes restritos
  }
};
