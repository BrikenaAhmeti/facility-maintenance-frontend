import { z } from "zod";
import { userSchema } from "@/features/auth/api/auth-api";
import { pageSchema } from "@/lib/page-schema";

const personSchema = userSchema.extend({
  userId: z.uuid(),
  orgId: z.uuid().nullable(),
  active: z.boolean(),
  cityCodes: z.array(z.string()).default([]),
  allSkills: z.boolean().default(false),
  manageMaintenance: z.boolean().default(false),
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
> &
  Partial<TeamDetails>;

export type TeamDetails = Pick<Person, "cityCodes" | "skills" | "allSkills">;
export type TeamOptions = {
  cities: { code: string; name: string }[];
  skills: { code: string; name: string }[];
};

export const emptyTeamDetails: TeamDetails = {
  cityCodes: [],
  skills: [],
  allSkills: false,
};

const teamCode = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
export const teamDetailsSchema = z.object({
  cityCodes: z.array(teamCode),
  skills: z.array(teamCode),
  allSkills: z.boolean(),
});

export const teamDetailChanges = (
  details: TeamDetails,
  initial: TeamDetails = emptyTeamDetails,
) => ({
  ...(details.cityCodes.join() !== initial.cityCodes.join() && {
    cityCodes: details.cityCodes,
  }),
  ...(details.skills.join() !== initial.skills.join() && {
    skills: details.skills,
  }),
  ...(details.allSkills !== initial.allSkills && {
    allSkills: details.allSkills,
  }),
});
