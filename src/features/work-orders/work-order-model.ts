import { z } from "zod";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { isMaintenanceSupervisor } from "@/features/auth/roles";
import type { PersonRole } from "@/features/people/people-model";
import { pageSchema } from "@/lib/page-schema";

export const workOrderPriorities = ["low", "normal", "high", "urgent"] as const;
export const workOrderStatuses = [
  "reported",
  "assigned",
  "en_route",
  "in_progress",
  "waiting_parts",
  "done",
  "confirmed",
  "reopened",
  "cancelled",
] as const;

export const workOrderId = z.uuid();
const dateTime = z.iso.datetime({ offset: true });

export const reportedWorkOrderSchema = z.object({
  id: workOrderId,
  number: z.string().min(1),
});

export const workOrderOffersSchema = z.array(
  reportedWorkOrderSchema.extend({
    title: z.string(),
    category: z.string(),
    priority: z.enum(workOrderPriorities),
  }),
);

export const sharedWorkOrdersSchema = z.array(
  reportedWorkOrderSchema.pick({ number: true }).extend({
    place: z.string(),
    category: z.string(),
    status: z.enum(workOrderStatuses),
  }),
);
export type SharedWorkOrder = z.output<typeof sharedWorkOrdersSchema>[number];

export const workOrderSchema = reportedWorkOrderSchema.extend({
  title: z.string(),
  description: z.string(),
  priority: z.enum(workOrderPriorities),
  status: z.enum(workOrderStatuses),
  locationPath: z.array(z.object({ name: z.string() })),
  clientId: z.string(),
  reporterId: z.string(),
  assigneeId: z.string().nullable(),
  team: z.enum(["client", "platform"]),
  dueAt: dateTime,
  acknowledgedAt: dateTime.nullable(),
  createdAt: dateTime.optional(),
  category: z.string().optional(),
  city: z.string().nullish(),
  siteRef: z.uuid().nullish(),
  elapsedMinutes: z.number().nonnegative().nullish(),
});

const historySchema = z.object({
  id: z.uuid(),
  action: z.enum([
    "reported",
    "assigned",
    "acknowledged",
    "status_changed",
    "confirmed",
    "reopened",
    "cancelled",
  ]),
  toStatus: z.enum(workOrderStatuses),
  actorId: z.string(),
  assigneeId: z.string().nullable(),
  reason: z.string().nullable(),
  etaMinMinutes: z.number().int().nonnegative().nullish(),
  etaMaxMinutes: z.number().int().nonnegative().nullish(),
  note: z.string().nullish(),
  workSummary: z.string().nullish(),
  occurredAt: dateTime,
});

const entrySchema = z.object({ id: z.uuid(), createdAt: dateTime });
const logSchema = entrySchema.extend({
  authorId: z.string(),
  minutes: z.number().int().positive(),
  note: z.string(),
});
const partSchema = entrySchema.extend({
  name: z.string(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
});
const attachmentSchema = entrySchema.extend({
  kind: z.enum(["report", "before", "after"]),
  downloadUrl: z.url({ protocol: /^https?$/ }),
});

export const maxWorkOrderMessageLength = 2000;
export const workOrderReplyText = (error: string) =>
  z
    .string()
    .trim()
    .min(1, error)
    .max(maxWorkOrderMessageLength, error)
    .refine(
      (text) =>
        !/[\p{Cc}\p{Cs}]/u.test(text.replace(/[\t\r\n]/g, "")) &&
        !/<(?:\/?[a-z][\w:-]*(?:\s[^<>]*|\/)?>|!|\?)/iu.test(text),
      error,
    );

export const workOrderMessagePageSchema = pageSchema(
  entrySchema.extend({
    workOrderId,
    authorId: z.string(),
    clientMessageId: z.uuid(),
    text: z.string(),
  }),
);

export const workOrderPageSchema = pageSchema(workOrderSchema);
export const workOrderDetailSchema = workOrderSchema.extend({
  history: z.array(historySchema),
  logs: z.array(logSchema).default([]),
  parts: z.array(partSchema).default([]),
  attachments: z.array(attachmentSchema).default([]),
});

export const suggestedTechniciansSchema = z.array(
  z.object({
    userId: z.uuid(),
    openJobs: z.number().int().nonnegative(),
  }),
);

export type ReportedWorkOrder = z.output<typeof reportedWorkOrderSchema>;
export type WorkOrder = z.output<typeof workOrderSchema>;
export type WorkOrderDetail = z.output<typeof workOrderDetailSchema>;
export const dispatchNoticesSchema = z.array(
  z.object({
    id: z.uuid(),
    number: z.string(),
    title: z.string(),
    outcome: z.enum([
      "offered",
      "uncovered_shift",
      "service_hours_unavailable",
    ]),
  }),
);
export type SuggestedTechnician = z.output<
  typeof suggestedTechniciansSchema
>[number];
export type WorkOrderStatus = WorkOrder["status"];
export type TechnicianStatus =
  "en_route" | "in_progress" | "waiting_parts" | "done";

export const openWorkOrderStatuses: ReadonlySet<WorkOrderStatus> = new Set([
  "reported",
  "assigned",
  "en_route",
  "in_progress",
  "waiting_parts",
  "reopened",
]);

export const isOverdueWorkOrder = (
  order: Pick<WorkOrder, "status" | "dueAt">,
  now: number,
) => openWorkOrderStatuses.has(order.status) && Date.parse(order.dueAt) < now;

export const workOrderStatusTones = {
  reported: "info",
  assigned: "info",
  en_route: "info",
  in_progress: "info",
  waiting_parts: "warning",
  done: "success",
  confirmed: "success",
  reopened: "warning",
  cancelled: "neutral",
} as const satisfies Record<WorkOrderStatus, string>;

const technicianTransitions: Partial<
  Record<WorkOrderStatus, readonly TechnicianStatus[]>
> = {
  assigned: ["en_route", "in_progress"],
  en_route: ["in_progress"],
  in_progress: ["waiting_parts", "done"],
  waiting_parts: ["in_progress", "done"],
};

export const workOrderPermissions = (order: WorkOrder, user: CurrentUser) => {
  const clientAdmin =
    user.role === "client_admin" && user.orgId === order.clientId;
  const reviewer = user.userId === order.reporterId || clientAdmin;
  const assignee =
    user.userId === order.assigneeId &&
    (order.team === "platform"
      ? user.role === "our_technician"
      : user.role === "client_technician" && user.orgId === order.clientId);
  const canCancelStatus =
    order.status === "reported" || order.status === "assigned";

  return {
    checkAssignment:
      (user.role === "dispatcher" ||
        clientAdmin ||
        (isMaintenanceSupervisor(user) &&
          user.orgId === order.clientId &&
          order.team === "client")) &&
      (canCancelStatus || order.status === "reopened"),
    cancel:
      canCancelStatus &&
      (reviewer ||
        user.role === "dispatcher" ||
        user.role === "platform_admin"),
    review: reviewer && order.status === "done",
    acknowledge:
      assignee && order.status === "assigned" && !order.acknowledgedAt,
    technicianStatuses: assignee
      ? (technicianTransitions[order.status] ?? [])
      : [],
    addEntries: assignee,
    reply: reviewer || assignee,
  };
};

export const orderDateFormatter = (language?: string) =>
  new Intl.DateTimeFormat(
    language,
    language === "sq"
      ? {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }
      : { dateStyle: "medium", timeStyle: "short" },
  );

export const formatOrderPath = ({ locationPath }: WorkOrder) =>
  locationPath.map(({ name }) => name).join(" / ");

const directoryRoles = {
  platform_admin: ["our_technician", "client_technician"],
  dispatcher: ["our_technician"],
  our_technician: ["our_technician"],
  client_admin: ["client_technician"],
  client_user: [],
  client_technician: [],
} as const satisfies Record<CurrentUser["role"], readonly PersonRole[]>;

export const workOrderDirectoryRoles = (
  user: CurrentUser,
): readonly PersonRole[] =>
  isMaintenanceSupervisor(user)
    ? directoryRoles.client_admin
    : directoryRoles[user.role];
