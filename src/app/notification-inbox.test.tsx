import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw/http";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/app/app";
import type { CurrentUser } from "@/features/auth/api/auth-api";
import { setAccessToken } from "@/lib/api-client";
import { i18n } from "@/lib/i18n";
import { server } from "@/test/setup";

const endpoint = (path: string) => new URL(path, location.origin).href;
const timestamp = "2026-01-01T10:00:00.000Z";

const user = (userId: string, fullName: string): CurrentUser => ({
  userId,
  fullName,
  orgId: crypto.randomUUID(),
  email: `${userId}@example.test`,
  role: "client_user",
  phone: null,
  skills: [],
  unitIds: [],
  active: true,
  language: "en",
});

const token = (userId: string, version = 1) =>
  `header.${btoa(JSON.stringify({ sub: userId, version })).replace(/=+$/, "")}.signature`;

type Socket = {
  url: string;
  protocols: string[];
  onopen?: () => void;
  onclose?: (event: { code: number; reason: string }) => void;
  onmessage?: (event: { data: string }) => void;
  close: ReturnType<typeof vi.fn>;
};

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("refetches inbox and replies on reconnect and drops events from the previous account", async () => {
  vi.stubEnv("VITE_IDENTITY_URL", "");
  vi.stubEnv("VITE_MAINTENANCE_URL", "");
  vi.stubEnv(
    "VITE_NOTIFICATIONS_URL",
    "https://notifications.example.test/api/v1",
  );
  await i18n.changeLanguage("en");

  const sockets: Socket[] = [];
  vi.stubGlobal(
    "WebSocket",
    new Proxy(WebSocket, {
      construct: (_target, [url, protocols]: [string, string[]]) => {
        const socket: Socket = { url, protocols, close: vi.fn() };
        sockets.push(socket);
        return socket;
      },
    }),
  );
  const connection = async (accessToken: string) => {
    const find = () =>
      sockets
        .filter((socket) => socket.protocols[1] === `bearer.${accessToken}`)
        .at(-1);
    await waitFor(() => expect(find()?.onopen).toBeTypeOf("function"));
    const socket = find()!;
    expect(socket.url).toBe("wss://notifications.example.test/ws");
    expect(socket.protocols[0]).toBe("notifications");
    return socket;
  };

  const first = user("first-customer", "First Customer");
  const second = user("second-customer", "Second Customer");
  const firstToken = token(first.userId);
  const rotatedToken = token(first.userId, 2);
  const secondToken = token(second.userId);
  const notification = (title: string) => ({
    id: crypto.randomUUID().replace(/-/g, "").repeat(2),
    title,
    message: title,
    createdAt: timestamp,
    readAt: null as string | null,
  });
  const firstInbox = [
    notification("First private alert"),
    notification("Another first alert"),
  ];
  const secondInbox = [notification("Second private alert")];
  const unreadCount = (rows: typeof firstInbox) =>
    rows.filter(({ readAt }) => !readAt).length;
  const rowsFor = ({ request }: { request: Request }) =>
    request.headers.get("Authorization") === `Bearer ${secondToken}`
      ? secondInbox
      : firstInbox;
  const notifyApi = "https://notifications.example.test/api/v1/notifications";
  const headers = {
    "Access-Control-Allow-Origin": location.origin,
    "Access-Control-Allow-Credentials": "true",
  };
  const preflight = () =>
    new HttpResponse(null, {
      status: 204,
      headers: {
        ...headers,
        "Access-Control-Allow-Methods": "GET, PATCH",
        "Access-Control-Allow-Headers": "Authorization, Accept-Language",
      },
    });
  let refreshes = 0;
  const order = {
    id: crypto.randomUUID(),
    number: "WO-2026-00057",
    title: "Inspect the entrance light",
    description: "The light is out.",
    priority: "normal",
    status: "assigned",
    locationPath: [{ name: "Entrance" }],
    clientId: first.orgId,
    reporterId: first.userId,
    assigneeId: crypto.randomUUID(),
    team: "platform",
    dueAt: timestamp,
    acknowledgedAt: timestamp,
    history: [],
  };
  const replies: {
    id: string;
    workOrderId: string;
    authorId: string;
    clientMessageId: string;
    text: string;
    createdAt: string;
  }[] = [];
  const addReply = (text: string) =>
    replies.unshift({
      id: crypto.randomUUID(),
      workOrderId: order.id,
      authorId: order.assigneeId,
      clientMessageId: crypto.randomUUID(),
      text,
      createdAt: timestamp,
    });
  const orderApi = endpoint(`/api/maintenance/work-orders/${order.id}`);
  const unread = vi.fn(({ request }: { request: Request }) =>
    HttpResponse.json(
      { unreadCount: unreadCount(rowsFor({ request })) },
      { headers },
    ),
  );
  server.use(
    http.post(endpoint("/api/v1/auth/refresh"), () =>
      HttpResponse.json({
        accessToken: ++refreshes === 1 ? firstToken : rotatedToken,
      }),
    ),
    http.post(
      endpoint("/api/v1/auth/logout"),
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.post(endpoint("/api/v1/auth/login"), async ({ request }) => {
      expect(await request.json()).toMatchObject({
        email: second.email,
        client: "web",
      });
      return HttpResponse.json({ accessToken: secondToken });
    }),
    http.get(endpoint("/api/v1/users/me"), ({ request }) => {
      const auth = request.headers.get("Authorization");
      expect([
        `Bearer ${firstToken}`,
        `Bearer ${rotatedToken}`,
        `Bearer ${secondToken}`,
      ]).toContain(auth);
      return HttpResponse.json(
        auth === `Bearer ${secondToken}` ? second : first,
      );
    }),
    http.get(orderApi, () => HttpResponse.json(order)),
    http.get(`${orderApi}/messages`, () =>
      HttpResponse.json({
        data: replies,
        meta: {
          page: 1,
          pageSize: 20,
          total: replies.length,
          totalPages: replies.length ? 1 : 0,
        },
      }),
    ),
    http.options(notifyApi, preflight),
    http.options(`${notifyApi}/*`, preflight),
    http.get(`${notifyApi}/unread-count`, unread),
    http.get(notifyApi, ({ request }) => {
      const rows = rowsFor({ request });
      return HttpResponse.json(
        {
          data: rows,
          meta: { page: 1, pageSize: 10, total: rows.length, totalPages: 1 },
        },
        { headers },
      );
    }),
    http.patch(`${notifyApi}/:id/read`, ({ request, params }) => {
      const rows = rowsFor({ request });
      const match = rows.find(({ id }) => id === params.id);
      expect(match).toBeDefined();
      if (match) match.readAt = timestamp;
      return HttpResponse.json({ unreadCount: unreadCount(rows) }, { headers });
    }),
    http.patch(`${notifyApi}/read-all`, ({ request }) => {
      for (const row of rowsFor({ request })) row.readAt = timestamp;
      return HttpResponse.json({ unreadCount: 0 }, { headers });
    }),
  );

  window.history.replaceState(null, "", `/work-orders/${order.id}`);
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await screen.findByText("No replies yet.");
  const firstSocket = await connection(firstToken);
  fireEvent.click(
    await screen.findByRole("button", { name: "Inbox, 2 unread alerts" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Inbox" });
  const firstAlert = (
    await within(dialog).findByRole("heading", { name: "First private alert" })
  ).closest("li")!;
  fireEvent.click(
    within(firstAlert).getByRole("button", { name: "Mark as read" }),
  );
  await waitFor(() =>
    expect(
      within(firstAlert).queryByRole("button", { name: "Mark as read" }),
    ).toBeNull(),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Mark all as read" }),
  );
  await waitFor(() =>
    expect(
      within(dialog).queryByRole("button", { name: "Mark all as read" }),
    ).toBeNull(),
  );

  firstInbox.unshift(notification("Alert during disconnect"));
  addReply("I will bring a replacement light.");
  act(() => firstSocket.onclose?.({ code: 1008, reason: "Access expired" }));
  const rotated = await connection(rotatedToken);
  act(() => rotated.onopen?.());
  await within(dialog).findByRole("heading", {
    name: "Alert during disconnect",
  });
  await screen.findByText("I will bring a replacement light.");
  expect(refreshes).toBe(2);

  addReply("I have arrived.");
  act(() =>
    rotated.onmessage?.({
      data: JSON.stringify({ type: "notifications.updated" }),
    }),
  );
  await screen.findByText("I have arrived.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByLabelText("Account menu for First Customer"));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(rotated.close).toHaveBeenCalledOnce();

  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: second.email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "second-account-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Client workspace" });
  await connection(secondToken);
  fireEvent.click(
    await screen.findByRole("button", { name: "Inbox, 1 unread alert" }),
  );
  const newDialog = within(
    await screen.findByRole("dialog", { name: "Inbox" }),
  );
  await newDialog.findByRole("heading", { name: "Second private alert" });
  expect(
    newDialog.queryByRole("heading", { name: "First private alert" }),
  ).toBeNull();
  expect(screen.queryByText("I have arrived.")).toBeNull();
  const countRequests = unread.mock.calls.length;
  act(() =>
    rotated.onmessage?.({
      data: JSON.stringify({ type: "notifications.updated" }),
    }),
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(unread).toHaveBeenCalledTimes(countRequests);
});
