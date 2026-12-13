import { z } from "zod";
import { userSchema } from "@/features/auth/api/auth-api";
import { pageSchema } from "@/lib/page-schema";

const personSchema = userSchema.extend({
  userId: z.uuid(),
  orgId: z.uuid().nullable(),
  active: z.boolean(),
  status: z.enum(["invited", "active", "deactivated"]),
  createdAt: z.iso.datetime({ offset: true }),
});

export const peoplePageSchema = pageSchema(personSchema);
export const teamRoles = ["dispatcher", "our_technician"] as const;

export type Person = z.output<typeof personSchema>;
export type PersonRole = Person["role"];
export type InvitePerson = Pick<
  Person,
  "email" | "fullName" | "phone" | "language" | "role"
>;
