import { z } from "zod";
import {
  billingId,
  recoveryTokenSchema,
} from "@/features/billing/billing-model";

const key = "facility-maintenance.renewal-recovery";
const proofSchema = z.object({
  id: billingId,
  token: recoveryTokenSchema,
  expiresAt: z.number(),
});
let proof: z.infer<typeof proofSchema> | undefined;

export const saveRecoveryLink = (id: string, token: string) => {
  proof = { id, token, expiresAt: Date.now() + 15 * 60_000 };
  try {
    sessionStorage.setItem(key, JSON.stringify(proof));
  } catch {
    return;
  }
};

export const readRecoveryLink = (id: string) => {
  let current = proof;
  if (!current) {
    try {
      current = proofSchema.safeParse(
        JSON.parse(sessionStorage.getItem(key) ?? "null"),
      ).data;
    } catch {
      return;
    }
  }
  if (current?.id === id && current.expiresAt > Date.now())
    return current.token;
};

export const clearRecoveryLink = () => {
  proof = undefined;
  try {
    sessionStorage.removeItem(key);
  } catch {
    return;
  }
};
