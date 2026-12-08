// R134: the Clubs client builds the right requests and maps a 409 to the typed duplicate error, everything else to the generic one.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./adminClient", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./adminClient")>();
  return { ...actual, adminFetch: vi.fn().mockResolvedValue({}) };
});
import { AdminApiError, adminFetch } from "./adminClient";
import { ClubNameTakenError, ClubRequestError, createClub, getClubFilters, listClubs, updateClub } from "./adminClubs";

const fetchMock = vi.mocked(adminFetch);
beforeEach(() => fetchMock.mockReset().mockResolvedValue({}));

describe("admin clubs client", () => {
  it("lists with no query string when nothing is set", async () => {
    await listClubs();
    expect(fetchMock).toHaveBeenCalledWith("/admin/clubs");
  });

  it("sends only the filters that are set, with the cursor and limit", async () => {
    await listClubs({ country: "England", league: "", cursor: "abc", limit: 20 });
    expect(fetchMock).toHaveBeenCalledWith("/admin/clubs?country=England&cursor=abc&limit=20");
  });

  it("reads the filters", async () => {
    await getClubFilters();
    expect(fetchMock).toHaveBeenCalledWith("/admin/clubs/filters");
  });

  it("creates with POST and edits with PATCH", async () => {
    await createClub({ name: "Arsenal", league: "Premier League", country: "England" });
    expect(fetchMock).toHaveBeenCalledWith("/admin/clubs", { method: "POST", body: { name: "Arsenal", league: "Premier League", country: "England" } });
    await updateClub("c 1", { name: "Arsenal FC" });
    expect(fetchMock).toHaveBeenCalledWith("/admin/clubs/c%201", { method: "PATCH", body: { name: "Arsenal FC" } });
  });

  it("maps a 409 to a typed error carrying the server's sentence", async () => {
    const sentence = "A club with that name already exists in Premier League, England.";
    fetchMock.mockRejectedValueOnce(new AdminApiError(409, sentence));
    const err = await createClub({ name: "Arsenal", league: "Premier League", country: "England" }).catch((e) => e);
    expect(err).toBeInstanceOf(ClubNameTakenError);
    expect(err.message).toBe(sentence);
  });

  it.each([400, 403, 404, 500])("maps a %s to the generic error", async (status) => {
    fetchMock.mockRejectedValueOnce(new AdminApiError(status, "Internal detail"));
    const err = await updateClub("c1", { name: "X" }).catch((e) => e);
    expect(err).toBeInstanceOf(ClubRequestError);
    expect(err.message).toBe("Something went wrong. Please try again.");
  });

  it("maps a network failure to the generic error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(listClubs()).rejects.toBeInstanceOf(ClubRequestError);
  });
});
