import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import AdminPageHeader from "./AdminPageHeader";
import SectionTitle from "./SectionTitle";

afterEach(cleanup);

it("names the tab after the page and its section, with one main heading, and goes back to the site name afterwards", () => {
  const { unmount, rerender } = render(
    <MemoryRouter>
      <AdminPageHeader title="Tournaments" />
      <SectionTitle>Entries</SectionTitle>
    </MemoryRouter>,
  );
  expect(document.title).toBe("Entries | Tournaments | Soccernity Admin");
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  rerender(
    <MemoryRouter>
      <AdminPageHeader title="Cycle History" />
      <SectionTitle>Cycle History</SectionTitle>
    </MemoryRouter>,
  );
  expect(document.title).toBe("Cycle History | Soccernity Admin");
  unmount();
  expect(document.title).toBe("Soccernity Admin");
});
