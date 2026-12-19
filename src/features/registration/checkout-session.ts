import { checkoutSessionSchema, type CheckoutSession } from "./checkout-model";

const sessions = new Map<string, CheckoutSession>();
const storageKey = (id: string) => "facility-maintenance.checkout." + id;

export const saveCheckoutSession = (session: CheckoutSession) => {
  sessions.set(session.id, session);
  try {
    sessionStorage.setItem(storageKey(session.id), JSON.stringify(session));
  } catch {
    return;
  }
};

export const clearCheckoutSession = (id: string) => {
  sessions.delete(id);
  try {
    sessionStorage.removeItem(storageKey(id));
  } catch {
    return;
  }
};

export const readCheckoutSession = (id: string) => {
  let session = sessions.get(id);
  if (!session) {
    try {
      const value = sessionStorage.getItem(storageKey(id));
      if (value)
        session = checkoutSessionSchema.safeParse(JSON.parse(value)).data;
    } catch {
      clearCheckoutSession(id);
    }
  }

  if (
    session?.id === id &&
    Date.parse(session.checkoutExpiresAt) > Date.now()
  ) {
    return session;
  }

  clearCheckoutSession(id);
};
