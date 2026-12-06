export interface Identity {
  actorId: string;
  businessId: string;
}

const SESSION_KEY = 'nexus.operator.identity.v1';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Only non-secret identity hints survive a reload. The credential is kept in
 * memory for the tab's lifetime and must be entered again, because storing it
 * in localStorage would leave the secret on disk and survive sign-out.
 */
export function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Identity>;
    if (isNonEmptyString(parsed.actorId) && isNonEmptyString(parsed.businessId)) {
      return { actorId: parsed.actorId.trim(), businessId: parsed.businessId.trim() };
    }
  } catch {
    // Corrupt or unavailable storage: start at sign-in.
  }
  return null;
}

export function saveIdentity(identity: Identity): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ actorId: identity.actorId, businessId: identity.businessId })
  );
}

export function clearIdentity(): void {
  localStorage.removeItem(SESSION_KEY);
}
