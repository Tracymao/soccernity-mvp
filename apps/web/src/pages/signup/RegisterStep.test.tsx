// B-074 (Decision Log #367): Register shows a read-only date of birth and sends the Age Gate country.
// W2-A: on success it starts NO session; it shows the "check your email" page with the typed address.
import type { ComponentProps } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import RegisterStep from "./RegisterStep";

vi.mock("../../api/auth", async () => {
  const actual = await vi.importActual<typeof import("../../api/auth")>("../../api/auth");
  return { ...actual, registerUser: vi.fn() };
});
import { AuthApiError, registerUser } from "../../api/auth";
import { clearSession, heldAccessToken } from "../../test/session";
import { useLocation } from "react-router";

beforeEach(() => {
  clearSession();
  vi.mocked(registerUser).mockReset();
});
afterEach(cleanup);

const DOB = { day: "4", month: "9", year: "2011" };

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Tobi" } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Ade" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "tobi@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "longenough1" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

function registered() {
  return { message: "Check your email to finish creating your account." } as Awaited<ReturnType<typeof registerUser>>;
}

// Shows where Register sent the person and the address it handed over.
function PromptProbe() {
  const location = useLocation();
  return <p>prompt page for {(location.state as { email?: string } | null)?.email ?? "nobody"}</p>;
}

function renderStep(props: Partial<ComponentProps<typeof RegisterStep>> = {}) {
  return render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<RegisterStep dob={DOB} country="GB" isMinor={false} guardianDetails={null} {...props} />} />
        <Route path="/verify-email/prompt" element={<PromptProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RegisterStep", () => {
  it("shows the date of birth read-only, with no date picker", () => {
    renderStep();
    const dob = screen.getByLabelText("Date of Birth") as HTMLInputElement;
    expect(dob.value).toBe("04 / 09 / 2011");
    expect(dob.readOnly).toBe(true);
    expect(screen.queryByRole("button", { name: /calendar|date picker/i })).toBeNull();
  });

  it("has no Apple button", () => {
    renderStep();
    expect(screen.queryByText(/apple/i)).toBeNull();
  });

  it("sends the Age Gate country for an adult, starts no session, and shows the check-your-email page with the typed address", async () => {
    vi.mocked(registerUser).mockResolvedValue(registered());
    renderStep({ dob: { day: "1", month: "1", year: "1990" }, country: "NG" });
    fillAndSubmit();

    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    const payload = vi.mocked(registerUser).mock.calls[0][0];
    expect(payload).toMatchObject({ dateOfBirth: "1990-01-01", countryCode: "NG" });
    expect(payload.guardian).toBeUndefined();
    expect(await screen.findByText("prompt page for tobi@example.com")).toBeTruthy();
    expect(heldAccessToken()).toBeNull();
  });

  it("sends the single guardian name and the country for a minor", async () => {
    vi.mocked(registerUser).mockResolvedValue(registered());
    renderStep({
      country: "US",
      isMinor: true,
      guardianDetails: { name: "Ada Okafor", email: "ada@example.com", relationship: "Parent" },
    });
    fillAndSubmit();

    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    expect(vi.mocked(registerUser).mock.calls[0][0]).toMatchObject({
      countryCode: "US",
      guardian: { name: "Ada Okafor", email: "ada@example.com", relationship: "Parent" },
    });
  });

  // CH-H41
  it("sends the typed relationship with Other, and none for another option", async () => {
    vi.mocked(registerUser).mockResolvedValue(registered());
    renderStep({
      isMinor: true,
      guardianDetails: { name: "Ada Okafor", email: "ada@example.com", relationship: "Other", relationshipOther: " aunt " },
    });
    fillAndSubmit();
    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    expect(vi.mocked(registerUser).mock.calls[0][0].guardian).toEqual({
      name: "Ada Okafor",
      email: "ada@example.com",
      relationship: "Other",
      relationshipOther: "aunt",
    });
    cleanup();
    vi.mocked(registerUser).mockClear();
    renderStep({
      isMinor: true,
      guardianDetails: { name: "Ada Okafor", email: "ada@example.com", relationship: "Parent", relationshipOther: "aunt" },
    });
    fillAndSubmit();
    await waitFor(() => expect(registerUser).toHaveBeenCalled());
    expect(vi.mocked(registerUser).mock.calls[0][0].guardian).toEqual({
      name: "Ada Okafor",
      email: "ada@example.com",
      relationship: "Parent",
    });
  });

  // CH-H45: the API refuses the typed relationship; the person is sent back to the field.
  describe("refusal of the typed relationship (CH-H45)", () => {
    const NOT_ALLOWED = "That wording is not available for their relationship to you. Please try something else.";
    const other = {
      isMinor: true,
      guardianDetails: { name: "Ada Okafor", email: "ada@example.com", relationship: "Other" as const, relationshipOther: "aunt" },
    };
    const refusal = (messages: string[]) =>
      new AuthApiError(messages[0], { status: 400, messages });

    it("calls onGuardianRefusal with the API's message and shows no error here", async () => {
      vi.mocked(registerUser).mockRejectedValue(refusal([NOT_ALLOWED]));
      const onGuardianRefusal = vi.fn();
      renderStep({ ...other, onGuardianRefusal });
      fillAndSubmit();

      await waitFor(() => expect(onGuardianRefusal).toHaveBeenCalledWith(NOT_ALLOWED));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(heldAccessToken()).toBeNull();
    });

    it("also hands back the shape and required refusals, matched whole", async () => {
      vi.mocked(registerUser).mockRejectedValue(refusal(["Use letters, spaces, hyphens and apostrophes only."]));
      const onGuardianRefusal = vi.fn();
      renderStep({ ...other, onGuardianRefusal });
      fillAndSubmit();
      await waitFor(() => expect(onGuardianRefusal).toHaveBeenCalledWith("Use letters, spaces, hyphens and apostrophes only."));
    });

    it("keeps any other registration error on this step", async () => {
      vi.mocked(registerUser).mockRejectedValue(new AuthApiError("Email already in use", { status: 409, messages: ["Email already in use"] }));
      const onGuardianRefusal = vi.fn();
      renderStep({ ...other, onGuardianRefusal });
      fillAndSubmit();

      await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/already in use/i));
      expect(onGuardianRefusal).not.toHaveBeenCalled();
    });

    it("does not match a message that only contains the refusal text", async () => {
      vi.mocked(registerUser).mockRejectedValue(refusal([`Error: ${NOT_ALLOWED}`]));
      const onGuardianRefusal = vi.fn();
      renderStep({ ...other, onGuardianRefusal });
      fillAndSubmit();

      await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
      expect(onGuardianRefusal).not.toHaveBeenCalled();
    });

    it("shows the message here when no handler is given", async () => {
      vi.mocked(registerUser).mockRejectedValue(refusal([NOT_ALLOWED]));
      renderStep(other);
      fillAndSubmit();
      await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(NOT_ALLOWED));
    });
  });

  it("does not store a session when registration fails", async () => {
    vi.mocked(registerUser).mockRejectedValue(new AuthApiError("Email already in use", { status: 409 }));
    renderStep();
    fillAndSubmit();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/already in use/i));
    expect(heldAccessToken()).toBeNull();
  });

  // W2-A: where a fresh sign-up goes does not depend on the account (there is none yet, and the answer is the same
  // whether or not the address has one): always the "check your email" page, for an adult and a minor alike.
  describe("where it goes after asking to sign up (W2-A)", () => {
    function renderWithRoutes(props: Partial<ComponentProps<typeof RegisterStep>> = {}) {
      return render(
        <MemoryRouter initialEntries={["/signup"]}>
          <Routes>
            <Route
              path="/signup"
              element={<RegisterStep dob={DOB} country="GB" isMinor={false} guardianDetails={null} {...props} />}
            />
            <Route path="/guardian-consent" element={<p>restricted pending page</p>} />
            <Route path="/verify-email/prompt" element={<p>verify prompt page</p>} />
            <Route path="/create-profile" element={<p>create profile page</p>} />
            <Route path="/community" element={<p>community page</p>} />
            <Route path="/signup/clubs" element={<p>club picker page</p>} />
          </Routes>
        </MemoryRouter>,
      );
    }

    it("sends an adult to the check-your-email page, not to profile, clubs or home", async () => {
      vi.mocked(registerUser).mockResolvedValue(registered());
      renderWithRoutes();
      fillAndSubmit();

      expect(await screen.findByText("verify prompt page")).not.toBeNull();
      expect(screen.queryByText("create profile page")).toBeNull();
      expect(screen.queryByText("community page")).toBeNull();
    });

    it("sends a minor to the same page, never to the restricted-pending page or a club picker", async () => {
      vi.mocked(registerUser).mockResolvedValue(registered());
      renderWithRoutes({
        isMinor: true,
        guardianDetails: { name: "Ada Okafor", email: "ada@example.com", relationship: "Parent" },
      });
      fillAndSubmit();

      expect(await screen.findByText("verify prompt page")).not.toBeNull();
      expect(screen.queryByText("restricted pending page")).toBeNull();
      expect(screen.queryByText("club picker page")).toBeNull();
    });
  });
});
