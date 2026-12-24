// B-125 interim Create Profile (see CreateProfilePage.tsx's header comment).
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import CreateProfilePage from "./CreateProfilePage";
import { UsersApiError } from "../api/users";
import type { ClubSummary } from "../api/clubs";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getUser: vi.fn(), updateUser: vi.fn() };
});
vi.mock("../api/clubs", async () => {
  const actual = await vi.importActual<typeof import("../api/clubs")>("../api/clubs");
  return { ...actual, listClubs: vi.fn() };
});
import { getUser, updateUser } from "../api/users";
import { listClubs, ClubsApiError } from "../api/clubs";
import { seedSession, clearSession, heldAccessToken } from "../test/session";

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeToken(sub = "user-1"): string {
  return `${b64({ alg: "none" })}.${b64({ sub, role: "fan" })}.sig`;
}

const IKOYI: ClubSummary = { id: "c1", name: "Ikoyi Rovers", league: "Lagos League", country: "Nigeria", logoUrl: null, memberCount: 12, joined: false };

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  vi.mocked(getUser).mockReset();
  vi.mocked(updateUser).mockReset();
  vi.mocked(listClubs).mockReset();
});

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/create-profile"]}>
      <Routes>
        <Route path="/create-profile" element={<CreateProfilePage />} />
        <Route path="/signup/clubs" element={<p>club picker page</p>} />
        <Route path="/guardian-consent" element={<p>restricted pending page</p>} />
        <Route path="/verify-email/prompt" element={<p>verify prompt page</p>} />
        <Route path="/login" element={<p>login page</p>} />
        <Route path="/" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("CreateProfilePage", () => {
  it("sends a visitor with no session to /login and calls nothing", () => {
    renderPage();
    expect(screen.getByText("login page")).not.toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });

  const PROFILE = {
    nextStep: "create_profile",
    displayName: "Ade Bello",
    username: null,
    dateOfBirth: "2011-09-04T00:00:00.000Z",
    profileCountry: null,
    bio: null,
    preferredClub: null,
    avatar: null,
    cover: null,
  } as unknown as Awaited<ReturnType<typeof getUser>>;

  function continueButton() {
    return screen.getByRole("button", { name: "Continue" });
  }

  // The form is drawn empty at once and filled when the profile read returns: wait for that before reading or typing.
  async function formFilled() {
    await waitFor(() => expect((screen.getByLabelText("First name") as HTMLInputElement).value).toBe("Ade"));
  }

  it("renders every field: picture, cover, name, username, read-only date of birth, blank optional country, bio and club", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    renderPage();

    await formFilled();
    expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Bello");
    const dob = screen.getByLabelText("Date of Birth") as HTMLInputElement;
    expect(dob.readOnly).toBe(true);
    expect(dob.value).toBe("04 / 09 / 2011");
    // Country is optional, editable and BLANK at first (Decision Log #403 item 17).
    const country = screen.getByLabelText(/Country/) as HTMLSelectElement;
    expect(country.value).toBe("");
    expect(country.disabled).toBe(false);
    expect(screen.getByLabelText(/Bio/)).not.toBeNull();
    // Preferred Club is a catalogue picker (Decision Log #910), not a text box.
    expect(screen.getByRole("group", { name: /Preferred Club/ })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Choose a club" })).not.toBeNull();
    expect(screen.queryByPlaceholderText("Enter your preferred club")).toBeNull();
    expect(screen.getAllByText(/profile picture/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/cover photo/i).length).toBeGreaterThan(0);
  });

  it("D-18: a slow profile read never wipes what was typed, but still fills untouched fields", async () => {
    seedSession(fakeToken("user-1"));
    let resolveUser: (value: typeof PROFILE) => void = () => undefined;
    vi.mocked(getUser).mockReturnValue(new Promise((resolve) => (resolveUser = resolve)));
    renderPage();

    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "typed_before_load" } });
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: "typed bio" } });
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Typed" } });

    resolveUser({ ...PROFILE, username: "from_server", bio: "server bio", preferredClub: "Server FC" });

    // An untouched field is filled from the server...
    // (the old free text a person saved before the picker existed is shown, never sent)
    expect(await screen.findByText("Current: Server FC")).not.toBeNull();
    expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Bello");
    // ...and the touched ones keep what the person typed.
    expect((screen.getByLabelText(/^Username/) as HTMLInputElement).value).toBe("typed_before_load");
    expect((screen.getByLabelText(/Bio/) as HTMLTextAreaElement).value).toBe("typed bio");
    expect((screen.getByLabelText("First name") as HTMLInputElement).value).toBe("Typed");
  });

  it("saves the profile (username required), then goes to the Club Picker", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    vi.mocked(updateUser).mockResolvedValue({} as Awaited<ReturnType<typeof updateUser>>);
    vi.mocked(listClubs).mockResolvedValue({ items: [IKOYI], nextCursor: null });
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    fireEvent.change(screen.getByLabelText(/Country/), { target: { value: "NG" } });
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: "Winger from Lagos" } });
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    fireEvent.click(await screen.findByRole("button", { name: "Choose Ikoyi Rovers" }));
    expect(screen.getByTestId("preferred-club-chosen").textContent).toContain("Ikoyi Rovers");
    fireEvent.click(continueButton());

    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0]).toEqual([
      expect.any(String),
      "user-1",
      {
        displayName: "Ade Bello",
        username: "tobi_9",
        profileCountry: "NG",
        bio: "Winger from Lagos",
        preferredClubId: "c1",
      },
    ]);
    // The old free-text field is never sent (Decision Log #910).
    expect(vi.mocked(updateUser).mock.calls[0][2]).not.toHaveProperty("preferredClub");
    expect(await screen.findByText("club picker page")).not.toBeNull();
  });

  it("a brand-new account that skips the club sends no club field at all", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    vi.mocked(updateUser).mockResolvedValue({} as Awaited<ReturnType<typeof updateUser>>);
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    fireEvent.click(continueButton());

    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    const body = vi.mocked(updateUser).mock.calls[0][2];
    expect(body).not.toHaveProperty("preferredClub");
    expect(body).not.toHaveProperty("preferredClubId");
    expect(listClubs).not.toHaveBeenCalled(); // the catalogue is only fetched when the picker opens
    expect(await screen.findByText("club picker page")).not.toBeNull();
  });

  it("a catalogue that fails to load shows Try again and never blocks finishing: Cancel, then Continue", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    vi.mocked(updateUser).mockResolvedValue({} as Awaited<ReturnType<typeof updateUser>>);
    vi.mocked(listClubs).mockRejectedValue(new ClubsApiError("Couldn't load clubs.", { status: 500 }));
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    fireEvent.click(screen.getByRole("button", { name: "Choose a club" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load clubs.");
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    // Retrying asks the catalogue again.
    vi.mocked(listClubs).mockResolvedValue({ items: [], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No clubs available yet.")).not.toBeNull();
    // Skip: close the picker and carry on.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("preferred-club-picker")).toBeNull();
    fireEvent.click(continueButton());
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).not.toHaveProperty("preferredClubId");
    expect(await screen.findByText("club picker page")).not.toBeNull();
  });

  it("a person who comes back with a club already saved sees it and it is kept", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue({ ...PROFILE, preferredClubPage: { id: "c1", name: "Ikoyi Rovers", logoUrl: null } } as never);
    vi.mocked(updateUser).mockResolvedValue({} as Awaited<ReturnType<typeof updateUser>>);
    renderPage();

    expect((await screen.findByTestId("preferred-club-chosen")).textContent).toContain("Ikoyi Rovers");
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    // Untouched, a saved club is left alone: nothing is sent about it.
    fireEvent.click(continueButton());
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).toHaveProperty("preferredClubId", "c1");
  });

  it("Remove on a saved club sends preferredClubId null", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockResolvedValue({ ...PROFILE, preferredClubPage: { id: "c1", name: "Ikoyi Rovers", logoUrl: null } } as never);
    vi.mocked(updateUser).mockResolvedValue({} as Awaited<ReturnType<typeof updateUser>>);
    renderPage();

    await screen.findByTestId("preferred-club-chosen");
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.click(continueButton());
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateUser).mock.calls[0][2]).toHaveProperty("preferredClubId", null);
  });

  it("rejects a malformed username locally and never calls the API", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "no spaces!" } });
    fireEvent.click(continueButton());

    expect((await screen.findByRole("alert")).textContent).toMatch(/3-30 characters/i);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("shows the server's own message when the username is refused", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    vi.mocked(updateUser).mockRejectedValue(new UsersApiError("That username isn't available.", { status: 409 }));
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "taken_name" } });
    fireEvent.click(continueButton());

    expect((await screen.findByRole("alert")).textContent).toBe("That username isn't available.");
    expect(screen.queryByText("club picker page")).toBeNull();
  });

  it("a flagged bio shows 'Please rephrase', keeps the typed text and has no override", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue(PROFILE);
    vi.mocked(updateUser).mockRejectedValue(
      new UsersApiError("Please rephrase.", {
        status: 422,
        code: "sensitive_content_rephrase_required",
        flaggedFields: [{ field: "bio", categories: ["health"] }],
      }),
    );
    renderPage();

    await formFilled();
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: "tobi_9" } });
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: "my typed bio" } });
    fireEvent.click(continueButton());

    expect(await screen.findByText("Please rephrase")).not.toBeNull();
    expect((screen.getByLabelText(/Bio/) as HTMLTextAreaElement).value).toBe("my typed bio");
    expect(screen.queryByRole("button", { name: /anyway|override|confirm/i })).toBeNull();
    expect(screen.queryByText("club picker page")).toBeNull();

    // Editing the flagged field clears its flag; the next save is screened again by the server.
    fireEvent.change(screen.getByLabelText(/Bio/), { target: { value: "a different bio" } });
    expect(screen.queryByText("Please rephrase")).toBeNull();
  });

  it("sends a restricted-pending account back to /guardian-consent instead of showing the form", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue({ nextStep: "restricted_pending" } as Awaited<ReturnType<typeof getUser>>);
    renderPage();
    expect(await screen.findByText("restricted pending page")).not.toBeNull();
  });

  it("sends an unverified account back to the verify prompt", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue({ nextStep: "verify_email" } as Awaited<ReturnType<typeof getUser>>);
    renderPage();
    expect(await screen.findByText("verify prompt page")).not.toBeNull();
  });

  it("moves an account whose profile is already complete on to the Club Picker", async () => {
    seedSession(fakeToken());
    vi.mocked(getUser).mockResolvedValue({ nextStep: "none" } as Awaited<ReturnType<typeof getUser>>);
    renderPage();
    expect(await screen.findByText("club picker page")).not.toBeNull();
  });
});

describe("CreateProfilePage: Sign out", () => {
  it("ends this session and goes to the homepage", async () => {
    seedSession(fakeToken("user-1"));
    vi.mocked(getUser).mockReturnValue(new Promise(() => {}));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByText("home page")).not.toBeNull();
    expect(heldAccessToken()).toBeNull();
  });
});
