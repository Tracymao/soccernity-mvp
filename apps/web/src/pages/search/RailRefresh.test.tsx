// The shared refresh behaviour of the four Search & Trending rail cards (RailRefresh.tsx): each card is run through
// the same cases so they cannot drift. Fake timers: the spin lasts at least MIN_SPIN_MS.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import TrendsForYou from "./TrendsForYou";
import SuggestedPeoplePanel from "./SuggestedPeoplePanel";
import FixturesPanel from "./FixturesPanel";
import TrendingNewsPanel from "./TrendingNewsPanel";
import { MIN_SPIN_MS } from "./RailRefresh";

vi.mock("../../api/trending", async () => {
  const actual = await vi.importActual<typeof import("../../api/trending")>("../../api/trending");
  return { ...actual, getTrending: vi.fn() };
});
vi.mock("../../api/users", async () => {
  const actual = await vi.importActual<typeof import("../../api/users")>("../../api/users");
  return { ...actual, getSuggestedUsers: vi.fn() };
});
vi.mock("../../api/sports", async () => {
  const actual = await vi.importActual<typeof import("../../api/sports")>("../../api/sports");
  return { ...actual, listFixtures: vi.fn() };
});
vi.mock("../../api/blog", async () => {
  const actual = await vi.importActual<typeof import("../../api/blog")>("../../api/blog");
  return { ...actual, listArticles: vi.fn() };
});

import { getTrending } from "../../api/trending";
import { getSuggestedUsers } from "../../api/users";
import { listFixtures } from "../../api/sports";
import { listArticles } from "../../api/blog";

interface Card {
  name: string;
  button: string;
  row: string;
  loading: RegExp;
  error: string;
  api: ReturnType<typeof vi.fn>;
  ok: () => unknown;
  ui: () => ReactElement;
}

const CARDS: Card[] = [
  {
    name: "Trends for you",
    button: "Refresh trends",
    row: "#tag1",
    loading: /Loading trends/,
    error: "Couldn't load trends right now.",
    api: vi.mocked(getTrending) as unknown as ReturnType<typeof vi.fn>,
    ok: () => ({ items: [{ tag: "tag1", postCount: 5, score: 1 }] }),
    ui: () => <TrendsForYou />,
  },
  {
    name: "Suggested",
    button: "Refresh suggestions",
    row: "Person 1",
    loading: /Loading suggestions/,
    error: "Couldn't load suggestions right now.",
    api: vi.mocked(getSuggestedUsers) as unknown as ReturnType<typeof vi.fn>,
    ok: () => ({ items: [{ id: "u1", publicName: "Person 1" }] }),
    ui: () => (
      <MemoryRouter>
        <SuggestedPeoplePanel accessToken="tok" currentUserId="me" />
      </MemoryRouter>
    ),
  },
  {
    name: "Fixtures",
    button: "Refresh fixtures",
    row: "Home 1",
    loading: /Loading fixtures/,
    error: "Couldn't load fixtures right now.",
    api: vi.mocked(listFixtures) as unknown as ReturnType<typeof vi.fn>,
    ok: () => ({
      items: [
        {
          id: "m1",
          competition: "PL",
          league: { id: "l1", name: "PL", season: "2026", round: null },
          venue: null,
          kickoffTime: "2026-09-26T15:30:00.000Z",
          status: "scheduled",
          statusDetail: null,
          homeTeam: { id: "h1", name: "Home 1", logo: null },
          awayTeam: { id: "w1", name: "Away 1", logo: null },
          homeScore: null,
          awayScore: null,
          score: null,
        },
      ],
      nextCursor: null,
    }),
    ui: () => (
      <MemoryRouter>
        <FixturesPanel />
      </MemoryRouter>
    ),
  },
  {
    name: "Trending news",
    button: "Refresh news",
    row: "Headline 1",
    loading: /Loading news/,
    error: "Couldn't load news right now.",
    api: vi.mocked(listArticles) as unknown as ReturnType<typeof vi.fn>,
    ok: () => ({
      items: [
        {
          id: "a1",
          title: "Headline 1",
          excerpt: "Excerpt 1",
          publishedAt: "2026-09-20T10:00:00.000Z",
          category: { id: "c1", name: "Premier League", slug: "premier-league" },
          author: "Admin",
          coverImage: null,
        },
      ],
      nextCursor: null,
    }),
    ui: () => (
      <MemoryRouter>
        <TrendingNewsPanel />
      </MemoryRouter>
    ),
  },
];

const updated = () => document.querySelector(".trends-card__updated")?.textContent ?? null;
const at = (h: number, m: number) => new Date(2026, 11, 10, h, m, 0);
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function deferred() {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function mount(card: Card) {
  card.api.mockReset();
  card.api.mockResolvedValue(card.ok());
  render(card.ui());
  await advance(0);
  expect(screen.getByText(card.row)).not.toBeNull();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(at(14, 32));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(CARDS)("$name refresh", (card) => {
  it("spins and is busy while refreshing, keeps its rows, and stays busy for at least 600ms", async () => {
    await mount(card);
    const button = screen.getByRole("button", { name: card.button });
    expect(button.getAttribute("aria-busy")).toBeNull();

    card.api.mockResolvedValueOnce(card.ok());
    fireEvent.click(button);
    await advance(0);

    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.querySelector("img")?.getAttribute("class")).toContain("trends-card__refresh-icon--spin");
    expect(screen.getByText(card.row)).not.toBeNull();
    expect(screen.queryByText(card.loading)).toBeNull();

    // The answer is already back, but the spin lasts MIN_SPIN_MS.
    await advance(MIN_SPIN_MS - 100);
    expect(button.getAttribute("aria-busy")).toBe("true");
    await advance(100);
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(button.querySelector("img")?.getAttribute("class")).not.toContain("--spin");
    expect(screen.getByText(card.row)).not.toBeNull();
  });

  it("shows 'Updated HH:MM' (24-hour) and changes it after a successful refresh, announced politely", async () => {
    await mount(card);
    expect(updated()).toBe("Updated 14:32");
    const live = screen.getByTestId("rail-updated-live");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("Updated 14:32");

    vi.setSystemTime(at(14, 45));
    fireEvent.click(screen.getByRole("button", { name: card.button }));
    await advance(MIN_SPIN_MS);

    expect(updated()).toBe("Updated 14:45");
    expect(updated()).not.toBe("Updated 14:32");
    expect(live.textContent).toBe("Updated 14:45");
  });

  it("keeps the rows when a refresh fails, shows the error above them, and the button retries", async () => {
    await mount(card);
    card.api.mockRejectedValueOnce(new Error("boom"));
    fireEvent.click(screen.getByRole("button", { name: card.button }));
    await advance(MIN_SPIN_MS);

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(card.error);
    expect(screen.getByText(card.row)).not.toBeNull();
    // The old time stays: nothing new was fetched.
    expect(updated()).toBe("Updated 14:32");
    // Error above the rows.
    const list = screen.getByRole("list");
    expect(alert.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const button = screen.getByRole("button", { name: card.button });
    expect(button.getAttribute("aria-busy")).toBeNull();

    card.api.mockResolvedValueOnce(card.ok());
    fireEvent.click(button);
    await advance(MIN_SPIN_MS);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(card.row)).not.toBeNull();
  });

  it("sends one request for a double click", async () => {
    await mount(card);
    const before = card.api.mock.calls.length;
    const d = deferred();
    card.api.mockImplementationOnce(() => d.promise);
    const button = screen.getByRole("button", { name: card.button });
    fireEvent.click(button);
    fireEvent.click(button);
    await advance(0);
    fireEvent.click(button);
    expect(card.api.mock.calls.length).toBe(before + 1);
    await act(async () => {
      d.resolve(card.ok());
    });
    await advance(MIN_SPIN_MS);
    expect(button.getAttribute("aria-busy")).toBeNull();
  });

  it("does not spin under reduced motion (still busy for assistive tech)", async () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query.includes("prefers-reduced-motion"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
        }) as unknown as MediaQueryList,
    );
    await mount(card);
    card.api.mockResolvedValueOnce(card.ok());
    const button = screen.getByRole("button", { name: card.button });
    fireEvent.click(button);
    await advance(0);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.querySelector("img")?.getAttribute("class")).not.toContain("--spin");
    await advance(MIN_SPIN_MS);
  });

  it("shows only the error (no rows) when the first load fails, and the button retries", async () => {
    card.api.mockReset();
    card.api.mockRejectedValueOnce(new Error("boom"));
    render(card.ui());
    await advance(0);
    expect(within(screen.getByRole("alert")).queryByText(card.error)).not.toBeNull();
    expect(screen.queryByText(card.row)).toBeNull();
    card.api.mockResolvedValueOnce(card.ok());
    fireEvent.click(screen.getByRole("button", { name: card.button }));
    await advance(MIN_SPIN_MS);
    expect(screen.getByText(card.row)).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
