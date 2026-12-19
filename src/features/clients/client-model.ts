import { z } from "zod";
import {
  billingPeriod,
  clientTypes,
  maintenanceModes,
} from "@/features/registration/registration-model";
import { pageSchema } from "@/lib/page-schema";
import type { InvitePerson } from "@/features/people/people-model";

export const clientId = z.uuid();

export const clientSchema = z.object({
  id: clientId,
  name: z.string(),
  type: z.enum(clientTypes),
  maintenanceMode: z.enum(maintenanceModes),
  status: z.enum(["active", "suspended"]),
  manualHold: z.boolean().optional(),
  billingSuspendedAt: z.iso.datetime({ offset: true }).nullish(),
  businessNumber: z.string().nullable(),
  buildingName: z.string().nullable(),
  unitCount: z.number().int().nonnegative().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const clientPageSchema = pageSchema(clientSchema);
export const createdClientSchema = z.union([
  clientSchema,
  z.object({
    id: clientId,
    status: z.literal("awaiting_payment"),
    subscriptionId: clientId,
    invoiceId: clientId,
  }),
]);
export type Client = z.output<typeof clientSchema>;
export type CreatedClient = z.output<typeof createdClientSchema>;
export type ClientDetails = Pick<Client, "name" | "type"> &
  Partial<Pick<Client, "businessNumber" | "buildingName" | "unitCount">>;
export type CreateClient = ClientDetails & {
  maintenanceMode: Client["maintenanceMode"];
  admin: Omit<InvitePerson, "role">;
} & (
    | { quoteId: string; billingPeriod: z.infer<typeof billingPeriod> }
    | { grant: { validThrough: string; reason: string } }
  );
