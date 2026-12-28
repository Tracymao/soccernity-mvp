// A session that ends somewhere else must leave nothing private on screen, without a reload (staging, 2026-12-27:
// the Notifications list stayed readable in a second tab after Log out). Mounts the REAL route tree and posts to the
// session channel from a second BroadcastChannel, as another tab does. Only `fetch` is stubbed.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "./router";
import { KEEP_ON_SESSION_RESET } from "./sessionResetRoutes";
import { getSessionChannelName, initSessionChannel } from "../lib/session";
import { installSilentRefresh } from "../lib/silentRefresh";
import { heldAccessToken, seedSession, clearSession } from "../test/session";

const API = "http://localhost:3000";
const realFetch = window.fetch;

function base64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const token = (n = 1, sub = "user-1") => `${base64Url({ alg: "none" })}.${base64Url({ sub, role: "fan", n })}.sig`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// Turned on by the rejected-renewal case: every signed call, and the renewal, answer 401.
let rejected = false;

// Whose token the request carries: the second account sees its own notifications, not the first's.
const isSecondAccount = (init?: Parameters<typeof fetch>[1]) =>
  new Headers(init?.headers).get("Authorization") === `Bearer ${token(1, "user-9")}`;

async function backend(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> {
  const path = String(input).slice(API.length).split("?")[0];
  if (rejected) return json({ message: "Unauthorized" }, 401);
  if (path === "/notifications/unread-count") return json({ count: 1 });
  if (path === "/notifications") {
    return json({
      items: [
        {
          id: "n-follow",
          type: "follow",
          read: false,
          createdAt: "2026-12-27T10:00:00.000Z",
          payloadRefId: "actor-1",
          data: { actor: { id: "actor-1", publicName: isSecondAccount(init) ? "Second Friend" : "Jane Doe" } },
        },
      ],
      nextCursor: null,
    });
  }
  if (path === "/conversations") {
    return json({
      items: [
        {
          id: "convo-1",
          otherParticipant: { id: "user-2", publicName: "Ada Obi" },
          lastMessageAt: "2026-12-27T10:00:00.000Z",
          createdAt: "2026-12-01T00:00:00.000Z",
          lastMessage: { contentText: "See you at training", senderId: "user-2", sentAt: "2026-12-27T10:00:00.000Z" },
          unreadCount: 0,
        },
      ],
      nextCursor: null,
    });
  }
  if (path === "/conversations/convo-1/messages") {
    return json({
      items: [{ id: "m-1", senderId: "user-2", contentText: "Private hello", sentAt: "2026-12-27T10:00:00.000Z" }],
      nextCursor: null,
    });
  }
  if (path === "/auth/deactivate-account") return json({});
  return json({ message: "Not found" }, 404);
}

let otherTab: BroadcastChannel;

beforeEach(() => {
  clearSession();
  rejected = false;
  window.fetch = vi.fn(backend) as unknown as typeof fetch;
  initSessionChannel();
  otherTab = new BroadcastChannel(getSessionChannelName());
});

afterEach(() => {
  cleanup();
  otherTab.close();
  window.fetch = realFetch;
});

function renderAt(entry: string | { pathname: string; state?: unknown }) {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return router;
}

// Delivery is asynchronous: wait for this tab to have taken the message in.
async function fromOtherTab(message: { type: "signout" } | { type: "token"; accessToken: string }) {
  await act(async () => {
    otherTab.postMessage(message);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

describe("sign-out in another tab", () => {
  it("clears the Notifications list", async () => {
    seedSession(token());
    renderAt("/notifications");
    expect(await screen.findByText("Jane Doe")).not.toBeNull();

    await fromOtherTab({ type: "signout" });

    await waitFor(() => expect(screen.queryByText("Jane Doe")).toBeNull());
    expect(screen.getByRole("link", { name: "Login" })).not.toBeNull();
  });

  it("clears the Messages inbox", async () => {
    seedSession(token());
    renderAt("/messages");
    expect(await screen.findByText("See you at training")).not.toBeNull();

    await fromOtherTab({ type: "signout" });

    await waitFor(() => expect(screen.queryByText("See you at training")).toBeNull());
    expect(screen.queryByText("Ada Obi")).toBeNull();
    expect(screen.getByText(/log in to see your messages/i)).not.toBeNull();
  });

  it("clears an open conversation, its open dialog on document.body, and the name held in router state", async () => {
    seedSession(token());
    const router = renderAt({
      pathname: "/messages/convo-1",
      state: { otherParticipant: { id: "user-2", publicName: "Ada Obi" } },
    });
    expect(await screen.findByText("Private hello")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Conversation options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /delete chat/i }));
    expect(screen.getByRole("heading", { name: "Delete this chat?" })).not.toBeNull();

    await fromOtherTab({ type: "signout" });

    await waitFor(() => expect(document.body.textContent).not.toContain("Private hello"));
    expect(document.body.textContent).not.toContain("Ada Obi");
    expect(screen.queryByRole("heading", { name: "Delete this chat?" })).toBeNull();
    expect(router.state.location.state).toBeNull();
    expect(router.state.location.pathname).toBe("/messages/convo-1");
  });

  it("every exempt path is a real route", () => {
    const paths = routes[0].children!.flatMap((layout) => (layout.children ?? []).map((r) => `/${r.path}`));
    for (const path of KEEP_ON_SESSION_RESET) expect(paths).toContain(path);
  });

  it("leaves a tab that had no session alone, with what is typed in it", async () => {
    renderAt("/contact");
    const field = (await screen.findAllByRole("textbox"))[0] as HTMLInputElement;
    fireEvent.change(field, { target: { value: "half-written" } });

    await fromOtherTab({ type: "signout" });

    expect(screen.getByDisplayValue("half-written")).toBe(field);
  });

  it("leaves an emailed-link page alone, so its one-time token is not lost", async () => {
    seedSession(token());
    renderAt("/guardian-consent/reinstate?token=abc");
    await waitFor(() => expect(document.querySelector("main")).not.toBeNull());
    const page = document.querySelector("main")!.firstElementChild;

    await fromOtherTab({ type: "signout" });

    expect(heldAccessToken()).toBeNull();
    expect(document.querySelector("main")!.firstElementChild).toBe(page);
  });
});

describe("the tab that ends its own session", () => {
  it("keeps its confirmation screen", async () => {
    seedSession(token());
    renderAt("/settings/account/deactivate");
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse" } });
    const before = document.querySelector("main");

    fireEvent.click(screen.getByRole("button", { name: "Deactivate account" }));

    await waitFor(() => expect(heldAccessToken()).toBeNull());
    expect(await screen.findByText(/your account has been deactivated/i)).not.toBeNull();
    expect(document.querySelector("main")).toBe(before);
  });
});

describe("a renewed token", () => {
  it("from another tab rebuilds nothing: what is typed stays", async () => {
    seedSession(token(1));
    renderAt("/messages/convo-1");
    const box = (await screen.findByRole("textbox", { name: "Write a message" })) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Draft reply" } });

    await fromOtherTab({ type: "token", accessToken: token(2) });

    expect(heldAccessToken()).toBe(token(2));
    expect(screen.getByRole("textbox", { name: "Write a message" })).toBe(box);
    expect(box.value).toBe("Draft reply");
  });
});

describe("this tab's own renewal", () => {
  it("being rejected clears the screen", async () => {
    installSilentRefresh();
    seedSession(token());
    const router = renderAt("/notifications");
    expect(await screen.findByText("Jane Doe")).not.toBeNull();

    // The next call, on the way to Messages, is refused and so is the renewal.
    rejected = true;
    await act(async () => {
      await router.navigate("/messages");
    });

    await waitFor(() => expect(heldAccessToken()).toBeNull());
    expect(await screen.findByText(/log in to see your messages/i)).not.toBeNull();
  });
});

// Signing in as someone else in a second tab, without logging out first (the cookie is shared).
describe("another account signing in in another tab", () => {
  it("replaces the earlier account's notifications with the new account's", async () => {
    seedSession(token());
    renderAt("/notifications");
    expect(await screen.findByText("Jane Doe")).not.toBeNull();

    await fromOtherTab({ type: "token", accessToken: token(1, "user-9") });

    expect(await screen.findByText("Second Friend")).not.toBeNull();
    expect(screen.queryByText("Jane Doe")).toBeNull();
  });

  it("drops what was typed, the open dialog and the name held in router state", async () => {
    seedSession(token());
    const router = renderAt({
      pathname: "/messages/convo-1",
      state: { otherParticipant: { id: "user-2", publicName: "Ada Obi" } },
    });
    const box = (await screen.findByRole("textbox", { name: "Write a message" })) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Private draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Conversation options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /delete chat/i }));

    await fromOtherTab({ type: "token", accessToken: token(1, "user-9") });

    await waitFor(() => expect(screen.queryByRole("heading", { name: "Delete this chat?" })).toBeNull());
    expect(screen.queryByDisplayValue("Private draft")).toBeNull();
    expect(router.state.location.state).toBeNull();
  });
});
