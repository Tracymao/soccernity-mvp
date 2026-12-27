// SearchTrendingPage (Community — Search & Trending). Same conventions as
// GrassrootsPage.test.tsx / NewConversationPage.test.tsx: plain DOM
// assertions, mocks src/api/search.ts, session seeded into
// the in-memory session store. GET /search is a real merged endpoint — exercising it
// live is services/api's own e2e layer's job.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Link, useLocation } from "react-router";
import SearchTrendingPage from "./SearchTrendingPage";
import { SearchApiError, type SearchAllResult } from "../api/search";

vi.mock("../api/trending", async () => {
  const actual = await vi.importActual<typeof import("../api/trending")>("../api/trending");
  return { ...actual, getTrending: vi.fn() };
});

import { getTrending } from "../api/trending";

vi.mock("../api/blog", async () => {
  const actual = await vi.importActual<typeof import("../api/blog")>("../api/blog");
  return { ...actual, listArticles: vi.fn() };
});

vi.mock("../api/sports", async () => {
  const actual = await vi.importActual<typeof import("../api/sports")>("../api/sports");
  return { ...actual, listFixtures: vi.fn() };
});

vi.mock("../api/feed", async () => {
  const actual = await vi.importActual<typeof import("../api/feed")>("../api/feed");
  return { ...actual, getFeed: vi.fn(), recordPostView: vi.fn() };
});

import { getFeed } from "../api/feed";
import { listArticles } from "../api/blog";
import { listFixtures } from "../api/sports";

vi.mock("../api/users", async () => {
  const actual = await vi.importActual<typeof import("../api/users")>("../api/users");
  return { ...actual, getSuggestedUsers: vi.fn() };
});

import { getSuggestedUsers } from "../api/users";

vi.mock("../api/search", async () => {
  const actual = await vi.importActual<typeof import("../api/search")>("../api/search");
  return { ...actual, searchAll: vi.fn(), searchUsers: vi.fn(), searchClubs: vi.fn(), searchPosts: vi.fn(), searchTrendingPosts: vi.fn() };
});

import { searchAll, searchUsers, searchClubs, searchPosts, searchTrendingPosts } from "../api/search";
import { seedSession, clearSession } from "../test/session";
import { buildLoginLink } from "../lib/returnTo";

function base64UrlEncode(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fakeAccessToken(sub = "user-1"): string {
  return `${base64UrlEncode({ alg: "none" })}.${base64UrlEncode({ sub, role: "fan" })}.sig`;
}

function setViewport(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

function emptyResults(): SearchAllResult {
  return {
    users: { items: [], nextCursor: null },
    clubs: { items: [], nextCursor: null },
    posts: { items: [], nextCursor: null },
  };
}

afterEach(cleanup);
beforeEach(() => {
  clearSession();
  setViewport(1200);
  vi.mocked(searchAll).mockReset();
  vi.mocked(searchUsers).mockReset();
  vi.mocked(searchClubs).mockReset();
  vi.mocked(searchPosts).mockReset();
  vi.mocked(searchTrendingPosts).mockReset();
  vi.mocked(searchTrendingPosts).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(getTrending).mockReset();
  vi.mocked(getTrending).mockResolvedValue({ items: [] });
  vi.mocked(getFeed).mockReset();
  vi.mocked(getFeed).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(listArticles).mockReset();
  vi.mocked(listArticles).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(listFixtures).mockReset();
  vi.mocked(listFixtures).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(getSuggestedUsers).mockReset();
  vi.mocked(getSuggestedUsers).mockResolvedValue({ items: [] });
});

function renderPage(path = "/search") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SearchTrendingPage />
    </MemoryRouter>,
  );
}

describe("SearchTrendingPage", () => {
  it("shows a log-in prompt and never calls GET /search with no session", () => {
    renderPage();
    expect(screen.getByText(/log in to search soccernity/i)).not.toBeNull();
    expect(searchAll).not.toHaveBeenCalled();
  });

  it("shows the desktop filter chip set (For you/Trending/News/Sport)", () => {
    seedSession(fakeAccessToken());
    setViewport(1200);
    renderPage();

    expect(screen.getByRole("tab", { name: "For you" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Trending" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "News" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Sport" })).not.toBeNull();
  });

  it("shows the mobile filter chip set (For you/Trending/News, no Sport) — genuinely different, not reconciled", () => {
    seedSession(fakeAccessToken());
    setViewport(400);
    renderPage();

    expect(screen.getByRole("tab", { name: "For you" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Trending" })).not.toBeNull();
    expect(screen.getByRole("tab", { name: "News" })).not.toBeNull();
    expect(screen.queryByRole("tab", { name: "Sport" })).toBeNull();
  });

  it("marks the chosen tab as selected", () => {
    seedSession(fakeAccessToken());
    renderPage();

    const trendingTab = screen.getByRole("tab", { name: "Trending" });
    expect(trendingTab.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(trendingTab);

    expect(trendingTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "For you" }).getAttribute("aria-selected")).toBe("false");
  });

  it("renders all desktop side cards and the videos carousel as real components — no placeholder regions remain", () => {
    seedSession(fakeAccessToken());
    setViewport(1200);
    renderPage();

    expect(screen.getByRole("heading", { name: "Suggested" })).not.toBeNull();
    expect(screen.getByText("Videos from Leaderboard")).not.toBeNull();
    expect(screen.queryByText("Not built yet — coming in a follow-up PR.")).toBeNull();
    expect(screen.getByRole("heading", { name: "Trends for you" })).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Trending News" })).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Fixtures" })).not.toBeNull();
  });

  it("does not render the placeholder sidebars/carousel on mobile — they aren't in that Figma frame", () => {
    seedSession(fakeAccessToken());
    setViewport(400);
    renderPage();

    expect(screen.queryByText("Trending News")).toBeNull();
    expect(screen.queryByText("Suggested")).toBeNull();
    expect(screen.queryByText("Videos from Leaderboard")).toBeNull();
    expect(screen.queryByText("Fixtures")).toBeNull();
    // No trends sidebar in the mobile Figma frame (5780:8581): not rendered, and GET /trending is never called.
    expect(screen.queryByText("Trends for you")).toBeNull();
    expect(getTrending).not.toHaveBeenCalled();
    expect(getSuggestedUsers).not.toHaveBeenCalled();
    // ...nor a news or fixtures sidebar, so neither endpoint is called.
    expect(listArticles).not.toHaveBeenCalled();
    expect(listFixtures).not.toHaveBeenCalled();
    // ...nor a videos carousel, so the feed is never fetched for it.
    expect(getFeed).not.toHaveBeenCalled();
  });

  it("does not call GET /search for a query under 2 trimmed characters", async () => {
    seedSession(fakeAccessToken());
    renderPage();

    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: " a " } });

    await new Promise((r) => setTimeout(r, 350));
    expect(searchAll).not.toHaveBeenCalled();
    expect(screen.getByText(/search for players, clubs, or posts above/i)).not.toBeNull();
  });

  it("debounces (300ms) then calls the real GET /search and renders grouped results", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValueOnce({
      users: { items: [{ id: "u1", publicName: "Ada Obi" }], nextCursor: null },
      clubs: {
        items: [{ id: "c1", name: "Ikoyi Rovers FC", league: "Lagos Sunday League", country: "Nigeria", logoUrl: null, memberCount: 42 }],
        nextCursor: null,
      },
      posts: {
        items: [
          {
            id: "p1",
            contentText: "Great match today!",
            author: { id: "u2", publicName: "Bola Ade" },
            createdAt: new Date().toISOString(),
            likeCount: 5,
            commentCount: 2,
          },
        ],
        nextCursor: null,
      },
    });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "chelsea" } });

    await waitFor(() => expect(searchAll).toHaveBeenCalledWith("chelsea"));

    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(screen.getByText("Ikoyi Rovers FC")).not.toBeNull();
    expect(screen.getByRole("link", { name: /Ikoyi Rovers FC/ }).getAttribute("href")).toBe("/clubs/c1");
    expect(screen.getByText("Great match today!")).not.toBeNull();
    expect(screen.getByText("Bola Ade")).not.toBeNull();
  });

  it("shows an empty-group message for a group with no matches, alongside another group's real results", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValueOnce({
      ...emptyResults(),
      users: { items: [{ id: "u1", publicName: "Ada Obi" }], nextCursor: null },
    });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ada" } });

    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(screen.getByText("No clubs found.")).not.toBeNull();
    expect(screen.getByText("No posts found.")).not.toBeNull();
  });

  it("shows a single 'no results' message when all three groups are empty", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValueOnce(emptyResults());

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "zzzzz" } });

    expect(await screen.findByText(/no results for/i)).not.toBeNull();
  });

  it("fetches the next page for a single group when its own Load more is clicked", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValueOnce({
      ...emptyResults(),
      users: { items: [{ id: "u1", publicName: "Ada Obi" }], nextCursor: "cursor-1" },
    });
    vi.mocked(searchUsers).mockResolvedValueOnce({ items: [{ id: "u2", publicName: "Bola Ade" }], nextCursor: null });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ad" } });

    await screen.findByText("Ada Obi");
    fireEvent.click(screen.getByRole("button", { name: /load more people/i }));

    await waitFor(() => expect(searchUsers).toHaveBeenCalledWith("ad", "cursor-1"));
    expect(await screen.findByText("Bola Ade")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /load more people/i })).toBeNull();
  });

  describe("People results link to the person's profile", () => {
    function Where() {
      return <div data-testid="where">{useLocation().pathname}</div>;
    }
    function renderWithWhere() {
      render(
        <MemoryRouter initialEntries={["/search"]}>
          <Where />
          <SearchTrendingPage />
        </MemoryRouter>,
      );
    }

    it("each row's avatar and name are one link to /users/<id>; clicking the name navigates; focus reaches it", async () => {
      seedSession(fakeAccessToken("me"));
      vi.mocked(searchAll).mockResolvedValueOnce({
        ...emptyResults(),
        users: { items: [{ id: "u1", publicName: "Ada Obi" }, { id: "u2", publicName: "Bola Ade" }], nextCursor: null },
      });
      renderWithWhere();
      fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ad" } });

      const link = await screen.findByRole("link", { name: "Ada Obi" });
      expect(link.getAttribute("href")).toBe("/users/u1");
      expect(screen.getByRole("link", { name: "Bola Ade" }).getAttribute("href")).toBe("/users/u2");
      expect(link.className).toBe("search-page__user-link");
      expect(link.querySelector(".search-page__avatar[aria-hidden='true'] svg.sn-default-avatar")).not.toBeNull();

      link.focus();
      expect(document.activeElement).toBe(link);

      expect(screen.getByTestId("where").textContent).toBe("/search");
      fireEvent.click(screen.getByText("Ada Obi"));
      expect(screen.getByTestId("where").textContent).toBe("/users/u1");
    });

    it("the signed-in person's own row is plain text, not a link (as PostCard shows its own name)", async () => {
      seedSession(fakeAccessToken("me"));
      vi.mocked(searchAll).mockResolvedValueOnce({
        ...emptyResults(),
        users: { items: [{ id: "me", publicName: "Me Myself" }, { id: "u2", publicName: "Bola Ade" }], nextCursor: null },
      });
      renderWithWhere();
      fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "me" } });

      expect(await screen.findByText("Me Myself")).not.toBeNull();
      expect(screen.queryByRole("link", { name: "Me Myself" })).toBeNull();
      expect(screen.getByText("Me Myself").closest("a")).toBeNull();
      expect(screen.getByRole("link", { name: "Bola Ade" }).getAttribute("href")).toBe("/users/u2");
    });

    it("rows added by Load more are linked too", async () => {
      seedSession(fakeAccessToken("me"));
      vi.mocked(searchAll).mockResolvedValueOnce({
        ...emptyResults(),
        users: { items: [{ id: "u1", publicName: "Ada Obi" }], nextCursor: "cursor-1" },
      });
      vi.mocked(searchUsers).mockResolvedValueOnce({ items: [{ id: "u2", publicName: "Bola Ade" }], nextCursor: null });
      renderWithWhere();
      fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ad" } });

      await screen.findByText("Ada Obi");
      fireEvent.click(screen.getByRole("button", { name: /load more people/i }));
      expect((await screen.findByRole("link", { name: "Bola Ade" })).getAttribute("href")).toBe("/users/u2");
    });
  });

  it("shows the server's own error message rather than a generic failure", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockRejectedValueOnce(new SearchApiError("q must be at least 2 characters", { status: 400 }));

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ok" } });

    expect(await screen.findByRole("alert")).not.toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/q must be at least 2 characters/i);
  });

  it('a failed search offers "Try again", which runs the same search and shows the results', async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll)
      .mockRejectedValueOnce(new SearchApiError("Couldn't search (500).", { status: 500 }))
      .mockResolvedValueOnce({
        users: { items: [{ id: "u9", publicName: "Ada Obi" }], nextCursor: null },
        clubs: { items: [], nextCursor: null },
        posts: { items: [], nextCursor: null },
      });

    renderPage();
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ada" } });
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(vi.mocked(searchAll).mock.calls.slice(-2)).toEqual([["ada"], ["ada"]]);
  });
});

// Decision Log #568 (code-only): the page reads the q URL parameter.
// Each filter tab changes what is shown (Decision Log #996). Phone width keeps the side cards, which call
// the same endpoints, out of the way.
describe("SearchTrendingPage -- filter tabs", () => {
  const post = {
    id: "p9",
    contentText: "Derby goal of the season",
    author: { id: "u2", publicName: "Bola Ade" },
    createdAt: new Date().toISOString(),
    likeCount: 40,
    commentCount: 9,
  };
  const article = {
    id: "a1",
    title: "Derby preview",
    excerpt: "Both sides are unbeaten.",
    publishedAt: "2026-12-01T10:00:00.000Z",
    category: { id: "cat1", name: "Grassroots", slug: "grassroots" },
    author: "Jane Editor",
    coverImage: null,
  };
  function match(id: string, home: string, away: string, competition: string) {
    return {
      id,
      competition,
      league: { id: "l1", name: competition, season: null, round: null },
      venue: null,
      kickoffTime: "2026-12-27T15:00:00.000Z",
      status: "scheduled",
      homeScore: null,
      awayScore: null,
      homeTeam: { id: `${id}-h`, name: home, logo: null },
      awayTeam: { id: `${id}-a`, name: away, logo: null },
    } as never;
  }

  function open(tab: string, path = "/search") {
    renderPage(path);
    fireEvent.click(screen.getByRole("tab", { name: tab }));
  }

  beforeEach(() => {
    seedSession(fakeAccessToken());
    setViewport(400);
    vi.mocked(searchAll).mockResolvedValue(emptyResults());
  });

  it("Trending with nothing searched lists the trending topics; choosing one searches for it", async () => {
    vi.mocked(getTrending).mockResolvedValue({ items: [{ tag: "derby", postCount: 3, score: 2 }] });
    open("Trending");

    fireEvent.click(await screen.findByRole("button", { name: /#derby/ }));

    await waitFor(() => expect(searchTrendingPosts).toHaveBeenCalledWith("#derby"));
    expect((screen.getByLabelText(/search players, clubs, posts/i) as HTMLInputElement).value).toBe("#derby");
    expect(searchAll).not.toHaveBeenCalled();
  });

  it("Trending with a search shows the trending posts, not the people and clubs", async () => {
    vi.mocked(searchTrendingPosts).mockResolvedValue({ items: [post], nextCursor: null });
    open("Trending", "/search?q=derby");

    expect(await screen.findByText("Derby goal of the season")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "People" })).toBeNull();
    expect(searchTrendingPosts).toHaveBeenCalledWith("derby");
  });

  it("News lists articles, and searches them for the typed words", async () => {
    vi.mocked(listArticles).mockResolvedValue({ items: [article], nextCursor: null });
    open("News");

    expect((await screen.findByRole("link", { name: /Derby preview/ })).getAttribute("href")).toBe("/blog/a1");
    expect(listArticles).toHaveBeenCalledWith(undefined);

    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "derby" } });

    await waitFor(() => expect(listArticles).toHaveBeenCalledWith({ q: "derby" }));
    await new Promise((r) => setTimeout(r, 350));
    // Typing on News does not run the people/clubs/posts search.
    expect(searchAll).not.toHaveBeenCalled();
  });

  it("News searches a chosen topic by its word, without the #", async () => {
    open("News", "/search?q=%23derby");
    await waitFor(() => expect(listArticles).toHaveBeenCalledWith({ q: "derby" }));
  });

  it("News says so when nothing matches", async () => {
    open("News", "/search?q=zzz");
    expect(await screen.findByText(/no news for/i)).not.toBeNull();
  });

  it("Sport (desktop) shows matching clubs and only the matching fixtures, ignoring accents", async () => {
    setViewport(1200);
    vi.mocked(listFixtures).mockResolvedValue({
      items: [match("m1", "São Paulo", "Santos", "Brasileirão"), match("m2", "Fulham", "Leeds", "Championship")],
      nextCursor: null,
    });
    vi.mocked(searchClubs).mockResolvedValue({
      items: [{ id: "c1", name: "Sao Paulo Lagos", league: null, country: null, logoUrl: null, memberCount: 1 }],
      nextCursor: null,
    });
    open("Sport", "/search?q=sao%20paulo");

    expect(await screen.findByRole("link", { name: /Sao Paulo Lagos/ })).not.toBeNull();
    const list = await waitFor(() => {
      const el = document.querySelector(".search-page__fixture-list");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(list.textContent).toContain("São Paulo");
    expect(list.textContent).not.toContain("Fulham");
    expect(searchClubs).toHaveBeenCalledWith("sao paulo");
  });

  it("Sport with nothing searched shows today's fixtures and no club search", async () => {
    setViewport(1200);
    open("Sport");
    await waitFor(() => expect(screen.getAllByText("No fixtures today.").length).toBeGreaterThan(0));
    expect(searchClubs).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "See all on Sports Hub" }).getAttribute("href")).toBe("/sports-hub");
  });

  it("For you searches again for words typed on another tab", async () => {
    vi.mocked(searchAll).mockResolvedValue({
      ...emptyResults(),
      users: { items: [{ id: "u1", publicName: "Ada Obi" }], nextCursor: null },
    });
    open("News");
    fireEvent.change(screen.getByLabelText(/search players, clubs, posts/i), { target: { value: "ada" } });
    await waitFor(() => expect(listArticles).toHaveBeenCalledWith({ q: "ada" }));
    expect(searchAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: "For you" }));

    expect(await screen.findByText("Ada Obi")).not.toBeNull();
    expect(searchAll).toHaveBeenCalledWith("ada");
  });
});

describe("SearchTrendingPage -- q URL parameter", () => {
  const field = () => screen.getByLabelText(/search players, clubs, posts/i) as HTMLInputElement;

  it("pre-fills the field from ?q= and runs the search once", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValue(emptyResults());
    renderPage("/search?q=salah");
    expect(field().value).toBe("salah");
    await waitFor(() => expect(searchAll).toHaveBeenCalledWith("salah"));
    await new Promise((r) => setTimeout(r, 400));
    expect(searchAll).toHaveBeenCalledTimes(1);
  });

  it("re-runs the search when q changes while mounted (a search from the header)", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValue(emptyResults());
    function Harness() {
      const loc = useLocation();
      return (
        <>
          <Link to="/search?q=kane">go</Link>
          <div data-testid="url">{loc.pathname + loc.search}</div>
          <SearchTrendingPage />
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={["/search?q=salah"]}>
        <Harness />
      </MemoryRouter>,
    );
    await waitFor(() => expect(searchAll).toHaveBeenCalledWith("salah"));
    fireEvent.click(screen.getByText("go"));
    await waitFor(() => expect(searchAll).toHaveBeenCalledWith("kane"));
    expect(field().value).toBe("kane");
    await new Promise((r) => setTimeout(r, 400));
    expect(searchAll).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("url").textContent).toBe("/search?q=kane");
  });

  it("writes typed queries back to the URL, and drops q for a short query", async () => {
    seedSession(fakeAccessToken());
    vi.mocked(searchAll).mockResolvedValue(emptyResults());
    function Probe() {
      const loc = useLocation();
      return <div data-testid="url">{loc.pathname + loc.search}</div>;
    }
    render(
      <MemoryRouter initialEntries={["/search"]}>
        <Probe />
        <SearchTrendingPage />
      </MemoryRouter>,
    );
    fireEvent.change(field(), { target: { value: "chelsea" } });
    await waitFor(() => expect(screen.getByTestId("url").textContent).toBe("/search?q=chelsea"));
    expect(field().value).toBe("chelsea");
    fireEvent.change(field(), { target: { value: "c" } });
    await waitFor(() => expect(screen.getByTestId("url").textContent).toBe("/search"));
    expect(searchAll).toHaveBeenCalledTimes(1);
  });

  it("logged out: the Log in link carries the current search (Decision Log #571)", async () => {
    renderPage("/search?q=man%20utd");
    const link = screen.getByRole("link", { name: "Log in" });
    expect(link.getAttribute("href")).toBe(buildLoginLink("/search?q=man%20utd"));
    expect(link.getAttribute("href")).toBe("/login?returnTo=%2Fsearch%3Fq%3Dman%2520utd");
    await new Promise((r) => setTimeout(r, 400));
    expect(searchAll).not.toHaveBeenCalled();
  });

  it("logged out on plain /search: the link carries /search", () => {
    renderPage("/search");
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe(buildLoginLink("/search"));
  });

  it("logged out with ?q= still shows the log-in prompt and makes no search call", async () => {
    renderPage("/search?q=salah");
    expect(screen.getByText(/log in to search soccernity/i)).not.toBeNull();
    await new Promise((r) => setTimeout(r, 400));
    expect(searchAll).not.toHaveBeenCalled();
  });
});
