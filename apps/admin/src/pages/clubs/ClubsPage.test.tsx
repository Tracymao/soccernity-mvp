import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import ClubsPage from "./ClubsPage";
import * as api from "../../api/adminClubs";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import RequireRoleAccess from "../../auth/RequireRoleAccess";

vi.mock("../../auth/AdminAuthContext", () => ({ useAdminAuth: vi.fn() }));
vi.mock("../../api/adminClubs", async (original) => ({
  ...(await original<typeof import("../../api/adminClubs")>()),
  listClubs: vi.fn(),
  getClubFilters: vi.fn(),
  createClub: vi.fn(),
  updateClub: vi.fn(),
  disableClub: vi.fn(),
  enableClub: vi.fn(),
}));

const club = (id: string, name: string, league: string, country: string, memberCount = 0, disabledAt: string | null = null): api.AdminClub => ({ id, name, league, country, memberCount, disabledAt });
const ARSENAL = club("c1", "Arsenal", "Premier League", "England", 4812);
const ENYIMBA = club("c2", "Enyimba", "Nigeria Premier Football League", "Nigeria", 1284);
const FILTERS: api.ClubFilters = {
  countries: ["England", "Nigeria"],
  leagues: [
    { name: "Championship", country: "England" },
    { name: "Premier League", country: "England" },
    { name: "Nigeria Premier Football League", country: "Nigeria" },
  ],
};

const as = (role: string) => vi.mocked(useAdminAuth).mockReturnValue({ admin: { role } } as ReturnType<typeof useAdminAuth>);
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/clubs"]}>
      <Routes>
        <Route path="/clubs" element={<ClubsPage />} />
      </Routes>
    </MemoryRouter>,
  );
const shown = () => screen.findByText("Arsenal");
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const dialog = () => screen.getByRole("dialog");

beforeEach(() => {
  as("editor");
  vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL, ENYIMBA], nextCursor: null });
  vi.mocked(api.getClubFilters).mockResolvedValue(FILTERS);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ClubsPage list", () => {
  it("renders the title, intro, toolbar and a row per club with thousands separators", async () => {
    renderPage();
    await shown();
    expect(screen.getByRole("heading", { name: "Clubs" })).not.toBeNull();
    screen.getByText("The clubs fans can pick. Add a club that is missing, or fix a name or league.");
    screen.getByText("4,812");
    expect(screen.getAllByText("Nigeria Premier Football League").length).toBeGreaterThan(1); // the League option and the row
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "League", "Country", "Members", ""]);
    expect(api.listClubs).toHaveBeenCalledWith({ country: undefined, league: undefined, limit: 20 });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows Loading… first, with no toolbar", () => {
    vi.mocked(api.listClubs).mockReturnValue(new Promise(() => {}));
    renderPage();
    screen.getByText("Loading…");
    expect(screen.queryByRole("button", { name: "Add club" })).toBeNull();
  });

  it("shows the load error with Try again, which loads again", async () => {
    vi.mocked(api.listClubs).mockRejectedValueOnce(new api.ClubRequestError());
    renderPage();
    await screen.findByText("Couldn't load this right now. Please try again.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await shown();
  });

  it("shows the empty state with the toolbar", async () => {
    vi.mocked(api.listClubs).mockResolvedValue({ items: [], nextCursor: null });
    renderPage();
    await screen.findByText("No clubs yet. Add the first club.");
    screen.getByRole("button", { name: "Add club" });
  });

  it("shows the filter-empty state when a filter is set", async () => {
    renderPage();
    await shown();
    vi.mocked(api.listClubs).mockResolvedValue({ items: [], nextCursor: null });
    change(screen.getByLabelText("Country"), "England");
    await screen.findByText("No clubs match those filters.");
  });

  it("Load more appends with the cursor and disappears at the end", async () => {
    vi.mocked(api.listClubs)
      .mockResolvedValueOnce({ items: [ARSENAL], nextCursor: "cur1" })
      .mockResolvedValueOnce({ items: [ENYIMBA], nextCursor: null });
    renderPage();
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Enyimba");
    screen.getByText("Arsenal");
    expect(api.listClubs).toHaveBeenLastCalledWith({ country: undefined, league: undefined, cursor: "cur1", limit: 20 });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("a failed Load more keeps the rows and offers a retry", async () => {
    vi.mocked(api.listClubs)
      .mockResolvedValueOnce({ items: [ARSENAL], nextCursor: "cur1" })
      .mockRejectedValueOnce(new api.ClubRequestError())
      .mockResolvedValueOnce({ items: [ENYIMBA], nextCursor: null });
    renderPage();
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Couldn't load this right now. Please try again.");
    screen.getByText("Arsenal");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Enyimba");
    expect(screen.queryByText("Couldn't load this right now. Please try again.")).toBeNull();
  });
});

describe("ClubsPage filters", () => {
  it("offers the filter values, narrows leagues to the country, and applies both together", async () => {
    renderPage();
    await shown();
    const leagueOptions = () => within(screen.getByLabelText("League")).getAllByRole("option").map((o) => o.textContent);
    expect(within(screen.getByLabelText("Country")).getAllByRole("option").map((o) => o.textContent)).toEqual(["All countries", "England", "Nigeria"]);
    expect(leagueOptions()).toEqual(["All leagues", "Championship", "Premier League", "Nigeria Premier Football League"]);

    change(screen.getByLabelText("Country"), "England");
    expect(leagueOptions()).toEqual(["All leagues", "Championship", "Premier League"]);
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: undefined, limit: 20 }));

    change(screen.getByLabelText("League"), "Premier League");
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: "Premier League", limit: 20 }));
  });

  it("resets a league that no longer fits the chosen country", async () => {
    renderPage();
    await shown();
    change(screen.getByLabelText("League"), "Premier League");
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: undefined, league: "Premier League", limit: 20 }));
    change(screen.getByLabelText("Country"), "Nigeria");
    expect((screen.getByLabelText("League") as HTMLSelectElement).value).toBe("");
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "Nigeria", league: undefined, limit: 20 }));
  });

  it("has no name search box on the page", async () => {
    renderPage();
    await shown();
    expect(screen.queryByRole("textbox", { name: /club/i })).toBeNull();
  });
});

describe("ClubsPage Add club", () => {
  const open = async () => {
    renderPage();
    await shown();
    const trigger = screen.getByRole("button", { name: "Add club" });
    trigger.focus(); // a real click focuses the button; jsdom's fireEvent.click does not
    fireEvent.click(trigger);
  };
  const fill = (name = "Surulere Rovers", league = "Lagos Sunday League", country = "Nigeria") => {
    change(within(dialog()).getByLabelText("Name"), name);
    change(within(dialog()).getByLabelText("League"), league);
    change(within(dialog()).getByLabelText("Country"), country);
  };
  const submit = () => within(dialog()).getByRole("button", { name: "Add club" }) as HTMLButtonElement;

  it("opens a dialog with focus on Name, helper text, datalists and Add club disabled until all three are filled", async () => {
    await open();
    within(dialog()).getByRole("heading", { name: "Add a club" });
    within(dialog()).getByText("Use the club’s official name, not a nickname.");
    expect(document.activeElement).toBe(within(dialog()).getByLabelText("Name"));
    expect(submit().disabled).toBe(true);
    const leagueList = within(dialog()).getByLabelText("League").getAttribute("list")!;
    expect([...document.getElementById(leagueList)!.querySelectorAll("option")].map((o) => o.getAttribute("value"))).toEqual(["Championship", "Premier League", "Nigeria Premier Football League"]);
    const countryList = within(dialog()).getByLabelText("Country").getAttribute("list")!;
    expect(document.getElementById(countryList)!.querySelectorAll("option")).toHaveLength(2);
    change(within(dialog()).getByLabelText("Name"), "X Club");
    change(within(dialog()).getByLabelText("League"), "  ");
    change(within(dialog()).getByLabelText("Country"), "Nigeria");
    expect(submit().disabled).toBe(true);
    fill();
    expect(submit().disabled).toBe(false);
  });

  it("Escape and Cancel close it, and focus returns to the Add club button", async () => {
    await open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    const trigger = screen.getByRole("button", { name: "Add club" });
    expect(document.activeElement).toBe(trigger);
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a click on the scrim does not discard what was typed", async () => {
    await open();
    fill();
    fireEvent.click(dialog().parentElement!);
    expect((within(dialog()).getByLabelText("Name") as HTMLInputElement).value).toBe("Surulere Rovers");
  });

  it("saves trimmed values, closes, says Club added., reloads from the first page and refreshes the filters", async () => {
    vi.mocked(api.createClub).mockResolvedValue(club("c3", "Surulere Rovers", "Lagos Sunday League", "Nigeria"));
    await open();
    fill("  Surulere Rovers ", " Lagos Sunday League", "Nigeria ");
    fireEvent.click(submit());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.createClub).toHaveBeenCalledWith({ name: "Surulere Rovers", league: "Lagos Sunday League", country: "Nigeria" });
    expect(screen.getByRole("status").textContent).toBe("Club added.");
    await waitFor(() => expect(api.listClubs).toHaveBeenCalledTimes(2));
    expect(api.getClubFilters).toHaveBeenCalledTimes(2);
    expect(api.listClubs).toHaveBeenLastCalledWith({ country: undefined, league: undefined, limit: 20 });
  });

  it("shows the server's 409 sentence inline and keeps the dialog open", async () => {
    const sentence = "A club with that name already exists in Premier League, England.";
    vi.mocked(api.createClub).mockRejectedValue(new api.ClubNameTakenError(sentence));
    await open();
    fill("Arsenal", "Premier League", "England");
    fireEvent.click(submit());
    expect((await within(dialog()).findByRole("alert")).textContent).toBe(sentence);
    expect((within(dialog()).getByLabelText("Name") as HTMLInputElement).value).toBe("Arsenal");
  });

  it("shows the generic error for anything else", async () => {
    vi.mocked(api.createClub).mockRejectedValue(new api.ClubRequestError());
    await open();
    fill();
    fireEvent.click(submit());
    expect((await within(dialog()).findByRole("alert")).textContent).toBe("Something went wrong. Please try again.");
  });

  it("the status line clears on the next filter change and the next dialog open", async () => {
    vi.mocked(api.createClub).mockResolvedValue(club("c3", "Surulere Rovers", "Lagos Sunday League", "Nigeria"));
    await open();
    fill();
    fireEvent.click(submit());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Club added."));
    change(screen.getByLabelText("Country"), "England");
    expect(screen.getByRole("status").textContent).toBe("");
  });
});

describe("ClubsPage Edit club", () => {
  const open = async () => {
    renderPage();
    await shown();
    const trigger = screen.getByRole("button", { name: "Edit Enyimba" });
    trigger.focus();
    fireEvent.click(trigger);
  };
  const save = () => within(dialog()).getByRole("button", { name: "Save changes" }) as HTMLButtonElement;

  it("is prefilled, shows Members with the note, and Save changes is disabled until something differs", async () => {
    await open();
    within(dialog()).getByRole("heading", { name: "Edit club" });
    expect((within(dialog()).getByLabelText("Name") as HTMLInputElement).value).toBe("Enyimba");
    expect((within(dialog()).getByLabelText("League") as HTMLInputElement).value).toBe("Nigeria Premier Football League");
    within(dialog()).getByText("Members: 1,284");
    within(dialog()).getByText("Members can’t be changed here.");
    expect(save().disabled).toBe(true);
    change(within(dialog()).getByLabelText("Name"), "Enyimba FC");
    expect(save().disabled).toBe(false);
    change(within(dialog()).getByLabelText("Name"), " Enyimba ");
    expect(save().disabled).toBe(true);
  });

  it("sends only the changed fields, closes, says Club saved. and updates the row in place", async () => {
    vi.mocked(api.updateClub).mockResolvedValue({ ...ENYIMBA, name: "Enyimba FC" });
    await open();
    change(within(dialog()).getByLabelText("Name"), "Enyimba FC");
    fireEvent.click(save());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.updateClub).toHaveBeenCalledWith("c2", { name: "Enyimba FC" });
    expect(screen.getByRole("status").textContent).toBe("Club saved.");
    screen.getByText("Enyimba FC");
    expect(api.listClubs).toHaveBeenCalledTimes(1);
    expect(api.getClubFilters).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Enyimba FC" })));
  });

  it("shows the 409 sentence and the generic error inline", async () => {
    await open();
    change(within(dialog()).getByLabelText("League"), "Premier League");
    vi.mocked(api.updateClub).mockRejectedValueOnce(new api.ClubNameTakenError("A club with that name already exists in Premier League, Nigeria."));
    fireEvent.click(save());
    expect((await within(dialog()).findByRole("alert")).textContent).toBe("A club with that name already exists in Premier League, Nigeria.");
    vi.mocked(api.updateClub).mockRejectedValueOnce(new api.ClubRequestError());
    fireEvent.click(save());
    await waitFor(() => expect(within(dialog()).getByRole("alert").textContent).toBe("Something went wrong. Please try again."));
  });
});

describe.each([["moderator"], ["tournament_coordinator"]])("ClubsPage for a %s", (role) => {
  it("lists clubs with no Add club, no Edit and an empty Actions column", async () => {
    as(role);
    renderPage();
    await shown();
    expect(screen.queryByRole("button", { name: "Add club" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Edit/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Disable|Enable)/ })).toBeNull();
    expect(screen.getAllByRole("cell").filter((c) => c.className.includes("cb-actions")).every((c) => c.textContent === "")).toBe(true);
    screen.getByLabelText("Country");
  });
});

describe.each([["admin"], ["superadmin"], ["editor"]])("ClubsPage for a %s", (role) => {
  it("offers Add club and Edit", async () => {
    as(role);
    renderPage();
    await shown();
    screen.getByRole("button", { name: "Add club" });
    expect(screen.getAllByRole("button", { name: /^Edit / })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Disable / })).toHaveLength(2);
  });
});

const DISABLED_AT = "2026-12-16T10:00:00.000Z";
const BODY = (name: string) =>
  `Fans will no longer see ${name} in the club lists, search or pickers, and nobody can join it. People who already belong keep it. You can enable it again at any time.`;

describe("ClubsPage Disable and Enable (CH-H57)", () => {
  const opened = async (name = "Disable Enyimba") => {
    renderPage();
    await shown();
    const trigger = screen.getByRole("button", { name });
    trigger.focus();
    fireEvent.click(trigger);
    return trigger;
  };

  it("Disable opens the confirm with the agreed words, and Cancel closes it with nothing sent and focus back on the row's button", async () => {
    const trigger = await opened();
    expect(within(dialog()).getByRole("heading", { name: "Disable this club?" })).not.toBeNull();
    within(dialog()).getByText(BODY("Enyimba"));
    expect(document.activeElement).toBe(within(dialog()).getByRole("button", { name: "Cancel" }));
    fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.disableClub).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByText("Club disabled.")).toBeNull();
  });

  it("Escape closes it without sending anything", async () => {
    await opened();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.disableClub).not.toHaveBeenCalled();
  });

  it("Disable club sends the call, closes, says Club disabled., shows the Disabled tag and swaps the button, with no reload and focus kept", async () => {
    vi.mocked(api.disableClub).mockResolvedValue({ ...ENYIMBA, disabledAt: DISABLED_AT });
    const trigger = await opened();
    expect(screen.queryByText("Disabled", { selector: ".cb-tag" })).toBeNull();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Disable club" }));
    await screen.findByText("Club disabled.");
    expect(api.disableClub).toHaveBeenCalledWith("c2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByText("Disabled", { selector: ".cb-tag" })).toHaveLength(1);
    const button = screen.getByRole("button", { name: "Enable Enyimba" });
    expect(button.textContent).toBe("Enable");
    expect(button).toBe(trigger); // the same button, so keyboard focus stays on it
    await waitFor(() => expect(document.activeElement).toBe(button));
    screen.getByText("1,284"); // Members is unchanged
    expect(screen.getByRole("button", { name: "Disable Arsenal" })).not.toBeNull();
    expect(api.listClubs).toHaveBeenCalledTimes(1); // no reload
  });

  it("a failed disable keeps the confirm open with the page's load-error wording and sends nothing else", async () => {
    vi.mocked(api.disableClub).mockRejectedValue(new api.ClubRequestError());
    await opened();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Disable club" }));
    await within(dialog()).findByText("Couldn't load this right now. Please try again.");
    expect(screen.queryByText("Club disabled.")).toBeNull();
    expect(screen.queryByText("Disabled", { selector: ".cb-tag" })).toBeNull();
    expect((within(dialog()).getByRole("button", { name: "Disable club" }) as HTMLButtonElement).disabled).toBe(false);
  });

  describe("a disabled club", () => {
    const DISABLED_ENYIMBA = { ...ENYIMBA, disabledAt: DISABLED_AT };
    beforeEach(() => vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL, DISABLED_ENYIMBA], nextCursor: null }));

    it("shows the word Disabled after the name, keeps Members, and offers Enable and Edit (not Disable)", async () => {
      renderPage();
      await shown();
      const tag = screen.getByText("Disabled", { selector: ".cb-tag" });
      expect(tag.previousElementSibling?.textContent).toBe("Enyimba");
      screen.getByText("1,284");
      screen.getByRole("button", { name: "Enable Enyimba" });
      screen.getByRole("button", { name: "Edit Enyimba" });
      expect(screen.queryByRole("button", { name: "Disable Enyimba" })).toBeNull();
    });

    it("Enable acts at once (no dialog), says Club enabled., drops the tag and puts Disable back, focus kept", async () => {
      vi.mocked(api.enableClub).mockResolvedValue(ENYIMBA);
      renderPage();
      await shown();
      const button = screen.getByRole("button", { name: "Enable Enyimba" });
      button.focus();
      fireEvent.click(button);
      await screen.findByText("Club enabled.");
      expect(api.enableClub).toHaveBeenCalledWith("c2");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByText("Disabled", { selector: ".cb-tag" })).toBeNull();
      expect(screen.getByRole("button", { name: "Disable Enyimba" })).toBe(button);
      expect(document.activeElement).toBe(button);
      expect(api.listClubs).toHaveBeenCalledTimes(1);
    });

    it("a failed enable says the load-error sentence and leaves the club disabled", async () => {
      vi.mocked(api.enableClub).mockRejectedValue(new api.ClubRequestError());
      renderPage();
      await shown();
      fireEvent.click(screen.getByRole("button", { name: "Enable Enyimba" }));
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Couldn't load this right now. Please try again."));
      screen.getByText("Disabled", { selector: ".cb-tag" });
      screen.getByRole("button", { name: "Enable Enyimba" });
    });

    it("a second click while Enable is in flight sends one call", async () => {
      let resolve: (c: api.AdminClub) => void = () => undefined;
      vi.mocked(api.enableClub).mockReturnValue(new Promise((r) => (resolve = r)));
      renderPage();
      await shown();
      const button = screen.getByRole("button", { name: "Enable Enyimba" });
      fireEvent.click(button);
      fireEvent.click(button);
      expect(api.enableClub).toHaveBeenCalledTimes(1);
      resolve(ENYIMBA);
      await screen.findByText("Club enabled.");
    });
  });

  it("a disabled club can still be edited", async () => {
    vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL, { ...ENYIMBA, disabledAt: DISABLED_AT }], nextCursor: null });
    renderPage();
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Edit Enyimba" }));
    expect(within(dialog()).getByRole("heading", { name: "Edit club" })).not.toBeNull();
  });
});

describe("ClubsPage Status filter (CH-H57)", () => {
  it("offers All, Active and Disabled beside Country and League, defaulting to All, and sends no status for All", async () => {
    renderPage();
    await shown();
    const select = screen.getByLabelText("Status") as HTMLSelectElement;
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["All", "Active", "Disabled"]);
    expect(select.value).toBe("all");
    expect(vi.mocked(api.listClubs).mock.calls[0][0]).not.toHaveProperty("status", "all");
    expect(vi.mocked(api.listClubs).mock.calls[0][0]?.status).toBeUndefined();
  });

  it("sends the chosen status together with the other filters, says so in the empty state, and Load more keeps it", async () => {
    vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL], nextCursor: "next-1" });
    renderPage();
    await shown();
    change(screen.getByLabelText("Country"), "England");
    change(screen.getByLabelText("Status"), "disabled");
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: undefined, status: "disabled", limit: 20 }));
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: undefined, status: "disabled", cursor: "next-1", limit: 20 }));
    vi.mocked(api.listClubs).mockResolvedValue({ items: [], nextCursor: null });
    change(screen.getByLabelText("Status"), "active");
    await screen.findByText("No clubs match those filters.");
    expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: undefined, status: "active", limit: 20 });
  });

  it("is shown to the view-only roles too", async () => {
    as("moderator");
    renderPage();
    await shown();
    screen.getByLabelText("Status");
  });
});

describe("a coordinator on /clubs through the route fence", () => {
  const routes = (
    <Routes>
      <Route element={<RequireRoleAccess />}>
        <Route path="/clubs" element={<ClubsPage />} />
        <Route path="/users" element={<div>USERS PAGE</div>} />
        <Route path="/tournaments" element={<div>TOURNAMENTS PAGE</div>} />
      </Route>
    </Routes>
  );

  it("opens /clubs", async () => {
    as("tournament_coordinator");
    render(<MemoryRouter initialEntries={["/clubs"]}>{routes}</MemoryRouter>);
    await shown();
  });

  it("is refused another staff screen", () => {
    as("tournament_coordinator");
    render(<MemoryRouter initialEntries={["/users"]}>{routes}</MemoryRouter>);
    expect(screen.queryByText("USERS PAGE")).toBeNull();
    screen.getByTestId("no-access");
  });
});

describe("ClubsPage Refresh (CH-H60)", () => {
  const ARSENAL_NOW = { ...ARSENAL, memberCount: 4900 };
  const refreshButton = () => screen.getByRole("button", { name: /^Refresh/ });
  const deferred = () => {
    let resolve!: (page: api.ClubPage) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<api.ClubPage>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  it.each([["moderator"], ["tournament_coordinator"], ["editor"], ["admin"]])("is shown for a %s", async (role) => {
    as(role);
    renderPage();
    await shown();
    expect(refreshButton().textContent).toBe("Refresh");
    expect(refreshButton().getAttribute("aria-busy")).toBe("false");
  });

  it("sits before Add club in the toolbar", async () => {
    renderPage();
    await shown();
    const buttons = within(document.querySelector(".cb-toolbar") as HTMLElement).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Refresh", "Add club"]);
  });

  it("asks for the first page again with the current filters and shows the new Members number", async () => {
    renderPage();
    await shown();
    change(screen.getByLabelText("Country"), "England");
    change(screen.getByLabelText("Status"), "active");
    await waitFor(() => expect(api.listClubs).toHaveBeenLastCalledWith({ country: "England", league: undefined, status: "active", limit: 20 }));
    screen.getByText("4,812");
    vi.mocked(api.listClubs).mockClear();
    vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL_NOW], nextCursor: null });
    fireEvent.click(refreshButton());
    await screen.findByText("4,900");
    expect(api.listClubs).toHaveBeenCalledTimes(1);
    expect(api.listClubs).toHaveBeenCalledWith({ country: "England", league: undefined, status: "active", limit: 20 });
    expect(screen.queryByText("4,812")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Updated.");
    expect(refreshButton().textContent).toBe("Refresh");
  });

  it("keeps the rows, shows the busy label and keeps focus on the button while it loads", async () => {
    renderPage();
    await shown();
    const pending = deferred();
    vi.mocked(api.listClubs).mockReturnValue(pending.promise);
    const button = refreshButton();
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(button.textContent).toBe("Refreshing…"));
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(button);
    screen.getByText("Arsenal");
    screen.getByText("Enyimba");
    expect(screen.queryByText("Loading…")).toBeNull();
    pending.resolve({ items: [ARSENAL_NOW, ENYIMBA], nextCursor: null });
    await screen.findByText("4,900");
    expect(button.getAttribute("aria-busy")).toBe("false");
    expect(button.getAttribute("aria-disabled")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("a failed reload shows the load error, keeps the old rows and frees the button", async () => {
    renderPage();
    await shown();
    vi.mocked(api.listClubs).mockRejectedValue(new api.ClubRequestError());
    fireEvent.click(refreshButton());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Couldn't load this right now. Please try again."));
    screen.getByText("Arsenal");
    screen.getByText("4,812");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(refreshButton().textContent).toBe("Refresh");
    expect(refreshButton().getAttribute("aria-disabled")).toBeNull();
    vi.mocked(api.listClubs).mockResolvedValue({ items: [ARSENAL_NOW], nextCursor: null });
    fireEvent.click(refreshButton());
    await screen.findByText("4,900");
    expect(screen.getByRole("status").textContent).toBe("Updated.");
  });

  it("ignores a second press while a reload is running", async () => {
    renderPage();
    await shown();
    const pending = deferred();
    vi.mocked(api.listClubs).mockClear();
    vi.mocked(api.listClubs).mockReturnValue(pending.promise);
    fireEvent.click(refreshButton());
    await waitFor(() => expect(refreshButton().textContent).toBe("Refreshing…"));
    fireEvent.click(refreshButton());
    fireEvent.click(refreshButton());
    expect(api.listClubs).toHaveBeenCalledTimes(1);
    pending.resolve({ items: [ARSENAL_NOW], nextCursor: null });
    await screen.findByText("4,900");
    expect(api.listClubs).toHaveBeenCalledTimes(1);
  });

  it("only the newest answer counts when a filter changes during a reload", async () => {
    renderPage();
    await shown();
    const slow = deferred();
    vi.mocked(api.listClubs).mockReturnValueOnce(slow.promise).mockResolvedValue({ items: [ENYIMBA], nextCursor: null });
    fireEvent.click(refreshButton());
    await waitFor(() => expect(refreshButton().textContent).toBe("Refreshing…"));
    change(screen.getByLabelText("Country"), "Nigeria");
    await screen.findByText("1,284");
    await waitFor(() => expect(refreshButton().textContent).toBe("Refresh"));
    slow.resolve({ items: [ARSENAL_NOW], nextCursor: null });
    await Promise.resolve();
    expect(screen.queryByText("4,900")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("clears Updated. when a filter changes", async () => {
    renderPage();
    await shown();
    fireEvent.click(refreshButton());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Updated."));
    change(screen.getByLabelText("Country"), "England");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("after Load more, Refresh brings back the first page only", async () => {
    vi.mocked(api.listClubs)
      .mockResolvedValueOnce({ items: [ARSENAL], nextCursor: "cur1" })
      .mockResolvedValueOnce({ items: [ENYIMBA], nextCursor: "cur2" })
      .mockResolvedValueOnce({ items: [ARSENAL_NOW], nextCursor: "cur1b" })
      .mockResolvedValueOnce({ items: [ENYIMBA], nextCursor: null });
    renderPage();
    await shown();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Enyimba");
    fireEvent.click(refreshButton());
    await screen.findByText("4,900");
    expect(api.listClubs).toHaveBeenLastCalledWith({ country: undefined, league: undefined, limit: 20 });
    expect(screen.queryByText("Enyimba")).toBeNull();
    // Load more carries on from the new first page.
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByText("Enyimba");
    expect(api.listClubs).toHaveBeenLastCalledWith({ country: undefined, league: undefined, cursor: "cur1b", limit: 20 });
  });
});
