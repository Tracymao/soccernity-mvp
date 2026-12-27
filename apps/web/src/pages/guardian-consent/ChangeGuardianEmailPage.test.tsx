// Same conventions as GuardianConsentPage.test.tsx: mock src/api/auth.ts,
// seed a real, well-formed (unsigned) JWT into the in-memory session store, plain DOM
// assertions.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import ChangeGuardianEmailPage from "./ChangeGuardianEmailPage";
import { AuthApiError } from "../../api/auth";

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, getGuardianConsentStatus: vi.fn(), changeGuardianEmail: vi.fn() };
});

import { changeGuardianEmail, getGuardianConsentStatus } from "../../api/auth";
import { seedSession, clearSession } from "../../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const fakeToken = () => `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "minor-1", role: "fan" })}.sig`;

const PENDING = {
  consentStatus: "pending",
  guardianEmail: "sarah.bello@example.com",
  canResend: true,
  consentTimestamp: null,
};

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getGuardianConsentStatus).mockReset();
  vi.mocked(changeGuardianEmail).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/guardian-consent/change-email"]}>
      <Routes>
        <Route path="/guardian-consent/change-email" element={<ChangeGuardianEmailPage />} />
        <Route path="/guardian-consent" element={<div>STATUS PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fill(over: { name?: string; email?: string; relationship?: string } = {}) {
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: over.name ?? "Auntie Ada" } });
  fireEvent.change(screen.getByLabelText(/new guardian email/i), {
    target: { value: over.email ?? "ada@example.com" },
  });
  // CH-H41: once "Other" is chosen a second control carries the same label text, so the select is found by role.
  fireEvent.change(screen.getByRole("combobox", { name: /relationship to you/i }), {
    target: { value: over.relationship ?? "Parent" },
  });
}

describe("ChangeGuardianEmailPage", () => {
  it("prompts to log in and never calls the API when there is no session", () => {
    renderPage();
    expect(screen.getByText(/log in to change your guardian/i)).not.toBeNull();
    expect(getGuardianConsentStatus).not.toHaveBeenCalled();
  });

  it("shows the current guardian email and the notice before submitting", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce(PENDING);
    renderPage();

    await waitFor(() => expect(screen.getByTestId("change-guardian-email")).not.toBeNull());
    expect(screen.getByText("sarah.bello@example.com")).not.toBeNull();
    expect(
      screen.getByText("Sending a new email asks the new guardian to approve. Earlier declines still count."),
    ).not.toBeNull();
    expect(screen.queryByText(/from scratch/i)).toBeNull();
    expect(screen.getByText(/current approval link stops working/i)).not.toBeNull();
  });

  it("submits name, email and relationship with the caller's token, then lands on the status page", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce(PENDING);
    vi.mocked(changeGuardianEmail).mockResolvedValueOnce({ message: "ok" });
    renderPage();
    await waitFor(() => screen.getByTestId("change-guardian-email"));

    fill();
    fireEvent.click(screen.getByRole("button", { name: /send new request/i }));

    await waitFor(() => expect(screen.getByText("STATUS PAGE")).not.toBeNull());
    expect(changeGuardianEmail).toHaveBeenCalledWith(fakeToken(), {
      name: "Auntie Ada",
      email: "ada@example.com",
      relationship: "Parent",
    });
  });

  // CH-H41: "Other" reveals a text box for the minor's own words.
  describe("relationship \"Other\" text box (CH-H41)", () => {
    async function openForm() {
      seedSession(fakeToken());
      vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce(PENDING);
      renderPage();
      await waitFor(() => screen.getByTestId("change-guardian-email"));
    }
    const box = () => screen.queryByRole("textbox", { name: /in your words/i }) as HTMLInputElement | null;
    const submit = () => fireEvent.click(screen.getByRole("button", { name: /send new request/i }));

    it("appears only when Other is chosen, is labelled, required, limited to 40 and has no autofill, and takes focus", async () => {
      await openForm();
      expect(box()).toBeNull();
      fill({ relationship: "Other" });
      const input = box() as HTMLInputElement;
      expect(input).not.toBeNull();
      expect(input.required).toBe(true);
      expect(input.maxLength).toBe(40);
      expect(input.getAttribute("autocomplete")).toBe("off");
      expect(document.activeElement).toBe(input);
      expect(screen.getByText("For example: aunt, older sister, family friend.")).not.toBeNull();
    });

    it("is removed and its value cleared when another option is chosen", async () => {
      await openForm();
      fill({ relationship: "Other" });
      fireEvent.change(box() as HTMLInputElement, { target: { value: "aunt" } });
      fill({ relationship: "Parent" });
      expect(box()).toBeNull();
      fill({ relationship: "Other" });
      expect((box() as HTMLInputElement).value).toBe("");
    });

    it("sends the typed text (trimmed) with Other", async () => {
      await openForm();
      vi.mocked(changeGuardianEmail).mockResolvedValueOnce({ message: "ok" });
      fill({ relationship: "Other" });
      fireEvent.change(box() as HTMLInputElement, { target: { value: "  aunt " } });
      submit();
      await waitFor(() => expect(screen.getByText("STATUS PAGE")).not.toBeNull());
      expect(changeGuardianEmail).toHaveBeenCalledWith(fakeToken(), {
        name: "Auntie Ada",
        email: "ada@example.com",
        relationship: "Other",
        relationshipOther: "aunt",
      });
    });

    it("never sends relationshipOther for another option", async () => {
      await openForm();
      vi.mocked(changeGuardianEmail).mockResolvedValueOnce({ message: "ok" });
      fill({ relationship: "Other" });
      fireEvent.change(box() as HTMLInputElement, { target: { value: "aunt" } });
      fill({ relationship: "Grandparent" });
      submit();
      await waitFor(() => expect(changeGuardianEmail).toHaveBeenCalled());
      expect(vi.mocked(changeGuardianEmail).mock.calls[0][1]).toEqual({
        name: "Auntie Ada",
        email: "ada@example.com",
        relationship: "Grandparent",
      });
    });

    it.each([
      ["", /enter their relationship to you/i],
      ["a", /2 to 40 characters/i],
      ["aunt2", /letters, spaces, hyphens and apostrophes only/i],
      ["me@example.com", /letters, spaces, hyphens and apostrophes only/i],
      ["see example.com", /letters, spaces, hyphens and apostrophes only/i],
    ])("announces a plain error for %j and sends nothing", async (text, message) => {
      await openForm();
      fill({ relationship: "Other" });
      fireEvent.change(box() as HTMLInputElement, { target: { value: text } });
      submit();
      expect((await screen.findByRole("alert")).textContent).toMatch(message);
      expect(box()?.getAttribute("aria-invalid")).toBe("true");
      expect(changeGuardianEmail).not.toHaveBeenCalled();
    });
  });

  it("validates client-side and calls nothing for a missing name, bad email, or missing relationship", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce(PENDING);
    renderPage();
    await waitFor(() => screen.getByTestId("change-guardian-email"));
    const submit = () => fireEvent.click(screen.getByRole("button", { name: /send new request/i }));

    fill({ name: "  " });
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/full name/i);

    fill({ email: "not-an-email" });
    submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/valid email/i));

    fill({ relationship: "" });
    submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/relationship/i));

    expect(changeGuardianEmail).not.toHaveBeenCalled();
  });

  it("shows the server's message verbatim (e.g. own email, too many changes) and stays on the form", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce(PENDING);
    vi.mocked(changeGuardianEmail).mockRejectedValueOnce(
      new AuthApiError("The guardian email can't be your own email address.", { status: 400 }),
    );
    renderPage();
    await waitFor(() => screen.getByTestId("change-guardian-email"));

    fill();
    fireEvent.click(screen.getByRole("button", { name: /send new request/i }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/can't be your own email/i);
    expect(screen.queryByText("STATUS PAGE")).toBeNull();
    expect((screen.getByRole("button", { name: /send new request/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("offers the form for a declined request (declines 1 and 2) and restarts it (QA D-04)", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({ ...PENDING, consentStatus: "declined" });
    vi.mocked(changeGuardianEmail).mockResolvedValueOnce({ message: "ok" });
    renderPage();

    await waitFor(() => expect(screen.getByTestId("change-guardian-email")).not.toBeNull());
    expect(screen.queryByTestId("change-guardian-email-unavailable")).toBeNull();

    fill();
    fireEvent.click(screen.getByRole("button", { name: /send new request/i }));
    await waitFor(() => expect(screen.getByText("STATUS PAGE")).not.toBeNull());
    expect(changeGuardianEmail).toHaveBeenCalledTimes(1);
  });

  it("does not offer the form once consent is already confirmed", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockResolvedValueOnce({ ...PENDING, consentStatus: "confirmed" });
    renderPage();

    await waitFor(() => expect(screen.getByTestId("change-guardian-email-unavailable")).not.toBeNull());
    expect(screen.queryByLabelText(/new guardian email/i)).toBeNull();
    expect(screen.getByText(/already approved/i)).not.toBeNull();
  });

  it("explains itself for a non-minor (404)", async () => {
    seedSession(fakeToken());
    vi.mocked(getGuardianConsentStatus).mockRejectedValueOnce(new AuthApiError("nope", { status: 404 }));
    renderPage();

    await waitFor(() => expect(screen.getByText(/only applies to accounts registered as under 18/i)).not.toBeNull());
  });
});
