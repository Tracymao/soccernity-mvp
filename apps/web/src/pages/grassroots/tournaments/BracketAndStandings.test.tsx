// The bracket and the standings tables, web (TRN-4D). Both components only DRAW what the API sent, so the specs hand them
// API-shaped fixtures: brackets for fields of 4, 5, 8 and 13 (the odd ones carry byes the way the API sends them: no bye
// match, the team simply sits in the next round), and tables for 3, 8 and 20 teams, a 2-group and a 6-group stage, with
// points of 3/1/0 and 2/1/0. Nothing here is a number the page knows: every count below comes from the fixture.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import BracketView from "./BracketView";
import StandingsTables from "./StandingsTables";
import { mergeTables } from "./TournamentStagePage";
import { bracketFor, standingsOf, tableOf } from "./matchTestData";

afterEach(cleanup);

describe("Bracket", () => {
  const rounds = (n: number) => Math.ceil(Math.log2(n));

  it.each([4, 5, 8, 13])("draws a field of %i as the API sent it, with no pairing worked out by the page", (field) => {
    const { bracket, teams, byes } = bracketFor(field);
    render(<BracketView bracket={bracket} />);

    // One section per round the API sent, in order, each named by the API's own label.
    const sections = screen.getAllByRole("region");
    expect(sections).toHaveLength(rounds(field));
    expect(sections.map((s) => s.getAttribute("aria-label"))).toEqual(bracket.rounds.map((r) => r.roundLabel));

    // The number of ties in each round is the number the API sent.
    bracket.rounds.forEach((round, i) => {
      expect(within(sections[i]).getAllByRole("listitem")).toHaveLength(round.ties.length);
    });

    // Every team is drawn, once, in the first round it appears in.
    for (const name of teams) expect(screen.getAllByText(name)).toHaveLength(1);

    // A team with a bye is in the second round, not the first, and no "Bye" card exists anywhere.
    for (const name of byes) {
      expect(within(sections[1]).getByText(name)).toBeTruthy();
      expect(within(sections[0]).queryByText(name)).toBeNull();
    }
    expect(screen.queryByText(/^Bye$/)).toBeNull();

    // An undecided place shows the API's own sentence.
    if (rounds(field) > 1) expect(screen.getAllByText(/^Winner of match \d+$/).length).toBeGreaterThan(0);
  });

  it("a field that is a power of two has no byes and starts with every team", () => {
    const { bracket, teams } = bracketFor(8);
    render(<BracketView bracket={bracket} />);
    const first = screen.getAllByRole("region")[0];
    for (const name of teams) expect(within(first).getByText(name)).toBeTruthy();
  });

  it("explains a bye once, in a sentence, rather than drawing one", () => {
    render(<BracketView bracket={bracketFor(5).bracket} />);
    expect(screen.getAllByText(/Teams with a bye go straight to the next round/)).toHaveLength(1);
  });

  it("shows a score, penalties and the winner the API named, and does not name a winner it was not given", () => {
    const { bracket } = bracketFor(4);
    const tie = bracket.rounds[0].ties[0];
    tie.legs[0].status = "finished";
    tie.legs[0].result = { type: "played", homeScore: 1, awayScore: 1, homePenalties: 5, awayPenalties: 4, winner: "home" };
    tie.winner = "home";
    render(<BracketView bracket={bracket} />);
    expect(screen.getByText("Penalties 5–4")).toBeTruthy();
    expect(screen.getAllByText(/^Winner: /)).toHaveLength(1);
    expect(screen.getByText(`Winner: ${tie.legs[0].home.teamName}`)).toBeTruthy();
  });

  it("labels the legs of a two-legged tie", () => {
    const { bracket } = bracketFor(4);
    const tie = bracket.rounds[0].ties[0];
    tie.legs = [
      { ...tie.legs[0], id: "l1", leg: 1 },
      { ...tie.legs[0], id: "l2", leg: 2, matchNumber: 90 },
    ];
    render(<BracketView bracket={{ ...bracket, twoLegs: true }} />);
    expect(screen.getByText(/Leg 1/)).toBeTruthy();
    expect(screen.getByText(/Leg 2/)).toBeTruthy();
  });
});

describe("Standings", () => {
  const P321 = { win: 3, draw: 1, loss: 0 };
  const P210 = { win: 2, draw: 1, loss: 0 };

  it.each([3, 8, 20])("draws every row of a table of %i teams, with the points the API sent", (size) => {
    const table = tableOf("Group A", size, P321);
    render(<StandingsTables standings={standingsOf([table], P321)} />);
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    // The header row, then one row per team.
    expect(rows).toHaveLength(size + 1);
    table.rows.forEach((r, i) => {
      const cells = within(rows[i + 1]).getAllByRole("cell");
      expect(cells[1].textContent).toContain(r.teamName);
      expect(cells[9].textContent).toBe(String(r.points));
    });
    expect(screen.getByText("Points: win 3, draw 1, loss 0.")).toBeTruthy();
  });

  it("states a stage with 2 points for a win in the stage's own words", () => {
    render(<StandingsTables standings={standingsOf([tableOf("Group A", 4, P210)], P210)} />);
    expect(screen.getByText("Points: win 2, draw 1, loss 0.")).toBeTruthy();
    expect(screen.queryByText(/win 3/)).toBeNull();
  });

  it.each([
    { groups: 2, sizes: [4, 5] },
    { groups: 6, sizes: [3, 4, 4, 5, 3, 6] },
  ])("draws a table per group for a stage of $groups groups, each with its own heading and size", ({ groups, sizes }) => {
    const labels = Array.from({ length: groups }, (_, i) => `Pool ${i + 1}`);
    const tables = labels.map((label, i) => tableOf(label, sizes[i], P321, "Side"));
    render(<StandingsTables standings={standingsOf(tables, P321)} />);
    expect(screen.getAllByRole("table")).toHaveLength(groups);
    labels.forEach((label, i) => {
      const card = screen.getByRole("region", { name: label });
      expect(within(card).getAllByRole("row")).toHaveLength(sizes[i] + 1);
    });
    // One points line for the whole stage, not one per group.
    expect(screen.getAllByText(/^Points: win/)).toHaveLength(1);
  });

  it("a stage with one table uses a heading level above the group headings", () => {
    const { rerender } = render(<StandingsTables standings={standingsOf([tableOf("Group A", 3, P321)], P321)} />);
    expect(screen.getByRole("heading", { level: 2, name: "Group A" })).toBeTruthy();
    rerender(<StandingsTables standings={standingsOf([tableOf("Group A", 3, P321), tableOf("Group B", 3, P321)], P321)} />);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(2);
  });

  it("names a table with no group label, and says what 'level' means only when the API flags it", () => {
    const table = tableOf(null, 3, P321);
    const { rerender } = render(<StandingsTables standings={standingsOf([table], P321)} />);
    expect(screen.getByRole("heading", { name: "Table" })).toBeTruthy();
    expect(screen.queryByText(/Level on every tie-break/)).toBeNull();
    table.rows[0].tiedUnresolved = true;
    table.rows[1].tiedUnresolved = true;
    rerender(<StandingsTables standings={standingsOf([table], P321)} />);
    expect(screen.getAllByText(/Level on every tie-break/)).toHaveLength(2);
    expect(screen.getByText(/Teams that are level on every tie-break share a position/)).toBeTruthy();
  });

  it("gives form letters words for a screen reader and shows a signed goal difference", () => {
    const table = tableOf("Group A", 3, P321);
    table.rows[0].goalDifference = 14;
    table.rows[2].goalDifference = -9;
    render(<StandingsTables standings={standingsOf([table], P321)} />);
    expect(screen.getByText("+14")).toBeTruthy();
    expect(screen.getByText("-9")).toBeTruthy();
    expect(screen.getAllByLabelText("Won").length).toBeGreaterThan(0);
  });
});

describe("mergeTables (a page of standings that ends in the middle of a group)", () => {
  it("joins the rest of a group onto its card and starts a new card for a new group", () => {
    const a = tableOf("Group A", 4, { win: 3, draw: 1, loss: 0 });
    const aFirst = { ...a, rows: a.rows.slice(0, 2) };
    const aRest = { ...a, rows: a.rows.slice(2) };
    const b = tableOf("Group B", 3, { win: 3, draw: 1, loss: 0 });
    const merged = mergeTables([aFirst], [aRest, b]);
    expect(merged.map((t) => t.groupLabel)).toEqual(["Group A", "Group B"]);
    expect(merged[0].rows.map((r) => r.position)).toEqual([1, 2, 3, 4]);
    expect(merged[1].rows).toHaveLength(3);
  });

  it("does not change what it was given", () => {
    const a = tableOf("Group A", 2, { win: 3, draw: 1, loss: 0 });
    const current = [{ ...a, rows: a.rows.slice(0, 1) }];
    mergeTables(current, [{ ...a, rows: a.rows.slice(1) }]);
    expect(current[0].rows).toHaveLength(1);
  });
});
