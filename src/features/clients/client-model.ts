import { z } from "zod";
import {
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
  businessNumber: z.string().nullable(),
  buildingName: z.string().nullable(),
  unitCount: z.number().int().nonnegative().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const clientPageSchema = pageSchema(clientSchema);
export type Client = z.output<typeof clientSchema>;
export type ClientDetails = Pick<Client, "name" | "type"> &
  Partial<Pick<Client, "businessNumber" | "buildingName" | "unitCount">>;
export type CreateClient = ClientDetails & {
  maintenanceMode: Client["maintenanceMode"];
  admin: Omit<InvitePerson, "role">;
};
