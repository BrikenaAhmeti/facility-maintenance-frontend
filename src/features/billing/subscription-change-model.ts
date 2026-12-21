import { z } from "zod";
import {
  maintenanceModes,
  registrationSiteSchema,
} from "@/features/registration/registration-model";
import {
  quotePricingSchema,
  siteAddressKey,
  type QuoteInput,
  type RegistrationSiteValues,
} from "@/features/registration/registration-quote";

const cents = z.int().nonnegative();
const timestamp = z.iso.datetime({ offset: true });
const subscriptionPricing = quotePricingSchema.extend({
  snapshot: quotePricingSchema.shape.snapshot.extend({
    maintenanceMode: z.enum(maintenanceModes),
    segmentCode: z.string(),
  }),
});

export const subscriptionSelectionSchema = z.object({
  sites: z.array(registrationSiteSchema).min(1),
  pricing: subscriptionPricing,
});

export const subscriptionChangeSchema = z.object({
  id: z.uuid(),
  subscriptionId: z.uuid(),
  planVersionId: z.uuid(),
  timing: z.enum(["payment", "renewal"]),
  state: z.enum([
    "quoted",
    "awaiting_payment",
    "scheduled",
    "applied",
    "blocked",
    "superseded",
  ]),
  selection: subscriptionSelectionSchema,
  termEndsAt: timestamp,
  expiresAt: timestamp,
  proration: z
    .object({
      termDays: cents,
      remainingDays: cents,
      termDifferenceCents: cents,
      prepaidDifferenceCents: cents,
      amountCents: cents,
    })
    .nullable(),
  invoiceId: z.uuid().nullable(),
  blockedReason: z.string().nullish(),
});

export type SubscriptionSelection = z.output<
  typeof subscriptionSelectionSchema
>;
export type SubscriptionChange = z.output<typeof subscriptionChangeSchema>;
export type SubscriptionChangeInput = Pick<
  QuoteInput,
  "planVersionId" | "segmentCode"
> & {
  sites: (QuoteInput["sites"][number] & { name: string })[];
};

export const locationDrafts = (
  selection: SubscriptionSelection,
): RegistrationSiteValues[] => {
  const prices = new Map(
    selection.pricing.snapshot.sites.map((site) => [
      siteAddressKey(site),
      site,
    ]),
  );
  return selection.sites.map((site): RegistrationSiteValues => {
    const price = prices.get(siteAddressKey(site));
    const extras = new Map(
      price?.extras.map(({ code, quantity }) => [code, quantity]),
    );
    return {
      id: site.ref,
      scope: site.scope,
      name: site.name,
      city: site.city,
      address: site.address,
      coveredUnitCount: price?.coveredUnitCount?.toString() ?? "",
      staffCount: price?.staffCount?.toString() ?? "",
      heating: extras.has("heating"),
      elevatorCoordination: extras.has("elevator_coordination"),
      extraAcUnits: extras.get("extra_ac")?.toString() ?? "",
      urgency: extras.has("round_the_clock")
        ? "roundTheClock"
        : extras.has("urgent")
          ? "urgent"
          : "",
    };
  });
};
