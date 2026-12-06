import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiClient } from '../api/client';
import {
  clearIdentity,
  loadIdentity,
  saveIdentity,
  type Identity,
} from './session';

interface AuthContextValue {
  actorId: string;
  businessId: string;
  controlKey: string;
  signedIn: boolean;
  error: string | null;
  pending: boolean;
  signIn: (actorId: string, credential: string, businessId: string) => Promise<boolean>;
  signOut: () => void;
  setControlKey: (key: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_IDENTITY: Identity = { actorId: 'nx:human:bootstrap', businessId: 'default' };

function validate(actorId: string, credential: string, businessId: string): string | null {
  if (!actorId) return 'Actor ID is required.';
  if (!/^[\w:.-]+$/.test(actorId)) return 'Actor ID contains invalid characters.';
  if (actorId.length > 128) return 'Actor ID is too long (max 128 characters).';
  if (!credential) return 'Credential is required.';
  if (credential.length > 512) return 'Credential is too long (max 512 characters).';
  if (!/^[\w.-]+$/.test(businessId)) return 'Business ID contains invalid characters.';
  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [identity, setIdentity] = useState<Identity>(() => loadIdentity() ?? DEFAULT_IDENTITY);
  const [signedIn, setSignedIn] = useState(false);
  const [controlKey, setControlKeyState] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const signIn = useCallback(async (actorId: string, credential: string, businessId: string) => {
    const clean = {
      actorId: actorId.trim(),
      credential: credential.trim(),
      businessId: businessId.trim() || 'default',
    };
    const invalid = validate(clean.actorId, clean.credential, clean.businessId);
    if (invalid) {
      setError(invalid);
      return false;
    }

    setPending(true);
    setError(null);
    apiClient.setAuth(clean.actorId, clean.credential);
    try {
      await apiClient.verifyCredentials(clean.businessId);
      const next = { actorId: clean.actorId, businessId: clean.businessId };
      saveIdentity(next);
      setIdentity(next);
      setSignedIn(true);
      return true;
    } catch (cause) {
      apiClient.clearAuth();
      const status = (cause as { status?: number }).status;
      setError(
        status === 401 || status === 403
          ? 'The backend rejected that actor or credential.'
          : 'Unable to reach NEXUS. Is the backend running?'
      );
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  const signOut = useCallback(() => {
    apiClient.clearAuth();
    clearIdentity();
    setIdentity(DEFAULT_IDENTITY);
    setSignedIn(false);
    setControlKeyState('');
    setError(null);
  }, []);

  const setControlKey = useCallback((key: string) => {
    apiClient.setControlKey(key.trim());
    setControlKeyState(key.trim());
  }, []);

  return (
    <AuthContext.Provider
      value={{
        actorId: identity.actorId,
        businessId: identity.businessId,
        controlKey,
        signedIn,
        error,
        pending,
        signIn,
        signOut,
        setControlKey,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
