import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLinkToken, scrubLinkTokenFromAddressBar, useLinkToken } from "./useLinkToken";

// W1-C: a guardian's link token is read once, from the fragment (new emails) or ?token= (links already sent), and then
// removed from the address bar.

function Probe() {
  const token = useLinkToken();
  return <p data-testid="token">{token || "none"}</p>;
}

describe("readLinkToken", () => {
  it("reads the fragment", () => {
    expect(readLinkToken({ search: "", hash: "#token=abc_DEF-123" })).toBe("abc_DEF-123");
  });
  it("reads the query string, for links sent before the change", () => {
    expect(readLinkToken({ search: "?token=old-uuid", hash: "" })).toBe("old-uuid");
  });
  it("prefers the fragment when both are present", () => {
    expect(readLinkToken({ search: "?token=q", hash: "#token=f" })).toBe("f");
  });
  it("is empty with no token, and ignores other parameters", () => {
    expect(readLinkToken({ search: "?other=1", hash: "#x=2" })).toBe("");
    expect(readLinkToken({ search: "", hash: "" })).toBe("");
  });
});

describe("another key name", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
  });

  function InviteProbe() {
    const code = useLinkToken("invite");
    return <p data-testid="token">{code || "none"}</p>;
  }

  it("reads the fragment first and ? second", () => {
    expect(readLinkToken({ search: "?invite=q", hash: "#invite=f" }, "invite")).toBe("f");
    expect(readLinkToken({ search: "?invite=q", hash: "" }, "invite")).toBe("q");
    expect(readLinkToken({ search: "?token=q", hash: "#token=f" }, "invite")).toBe("");
  });

  it("takes only that key out of the address, keeping every other part", () => {
    window.history.replaceState(null, "", "/signup?lang=en&token=stays#invite=code&section=a");
    scrubLinkTokenFromAddressBar("invite");
    expect(window.location.pathname).toBe("/signup");
    expect(window.location.search).toBe("?lang=en&token=stays");
    expect(window.location.hash).toBe("#section=a");
  });

  it("gives the page the code and clears the address bar", () => {
    window.history.replaceState(null, "", "/signup#invite=invite-code");
    render(
      <MemoryRouter initialEntries={["/signup#invite=invite-code"]}>
        <InviteProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("token").textContent).toBe("invite-code");
    expect(window.location.href).not.toContain("invite-code");
  });
});

describe("scrubLinkTokenFromAddressBar", () => {
  let replaceState: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    replaceState = vi.spyOn(window.history, "replaceState");
  });
  afterEach(() => {
    replaceState.mockRestore();
    window.history.replaceState(null, "", "/");
  });

  it("removes a fragment token and keeps the path", () => {
    window.history.replaceState(null, "", "/guardian-consent/confirm#token=secret");
    replaceState.mockClear();
    scrubLinkTokenFromAddressBar();
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/guardian-consent/confirm");
    expect(window.location.href).not.toContain("secret");
    expect(window.location.hash).toBe("");
  });

  it("removes a query token but keeps the other parameters", () => {
    window.history.replaceState(null, "", "/guardian-consent/confirm?token=secret&lang=en");
    replaceState.mockClear();
    scrubLinkTokenFromAddressBar();
    expect(window.location.href).not.toContain("secret");
    expect(window.location.search).toBe("?lang=en");
  });

  it("does nothing when there is no token", () => {
    window.history.replaceState(null, "", "/guardian-consent/confirm?lang=en");
    replaceState.mockClear();
    scrubLinkTokenFromAddressBar();
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe("useLinkToken", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
  });

  it("gives the page the token from the fragment, then clears the address bar once", () => {
    window.history.replaceState(null, "", "/guardian-consent/confirm#token=frag-token");
    render(
      <MemoryRouter initialEntries={["/guardian-consent/confirm#token=frag-token"]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("token").textContent).toBe("frag-token");
    expect(window.location.href).not.toContain("frag-token");
  });

  it("gives the page the token from ?token= and clears it", () => {
    window.history.replaceState(null, "", "/guardian-consent/withdraw?token=query-token");
    render(
      <MemoryRouter initialEntries={["/guardian-consent/withdraw?token=query-token"]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("token").textContent).toBe("query-token");
    expect(window.location.href).not.toContain("query-token");
  });

  it("keeps the token for the page after the address bar has been cleared", () => {
    window.history.replaceState(null, "", "/guardian-consent/confirm#token=kept");
    const { rerender } = render(
      <MemoryRouter initialEntries={["/guardian-consent/confirm#token=kept"]}>
        <Probe />
      </MemoryRouter>,
    );
    rerender(
      <MemoryRouter initialEntries={["/guardian-consent/confirm#token=kept"]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("token").textContent).toBe("kept");
  });

  it("is empty with no token", () => {
    render(
      <MemoryRouter initialEntries={["/guardian-consent/confirm"]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("token").textContent).toBe("none");
  });
});
