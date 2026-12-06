// AuthChrome + AuthTopBar (Decision Log #172): the core auth routes get a
// logo-only Top Bar, NOT the full site Header. Plain DOM assertions only,
// following AgeGateStep.test.tsx's established pattern.
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import AuthChrome from "./AuthChrome";
import { focusableIn } from "../lib/useFocusTrap";

afterEach(cleanup);

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <AuthChrome />,
        children: [
          { path: "login", element: <div data-testid="stub-login">login screen</div> },
          { path: "signup", element: <div data-testid="stub-signup">signup screen</div> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

describe("AuthChrome", () => {
  it("renders the logo-only Top Bar (logo links home, no content nav, no auth cluster)", () => {
    renderAt("/login");

    const home = screen.getByRole("link", { name: "Soccernity home" });
    expect(home.getAttribute("href")).toBe("/");
    expect(screen.getByText("Soccernity")).toBeTruthy();

    // The full site Header's primary nav / Login button must not be here.
    expect(screen.queryByRole("navigation", { name: "Primary" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  });

  it("renders the routed auth screen below the Top Bar", () => {
    renderAt("/signup");
    expect(screen.getByTestId("stub-signup")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Soccernity home" })).toBeTruthy();
  });

  // Decision Log #772
  it("starts with the skip link, ahead of the logo, and its target <main id=main> exists", () => {
    renderAt("/login");
    const first = focusableIn(document.body)[0];
    expect(first.textContent).toBe("Skip to main content");
    expect(first.getAttribute("href")).toBe("#main");
    const main = document.getElementById("main");
    expect(main?.tagName).toBe("MAIN");
    expect(main?.getAttribute("tabindex")).toBe("-1");
  });

  it("moves focus to the main landmark when the skip link is activated", () => {
    Element.prototype.scrollIntoView = () => {};
    renderAt("/login");
    fireEvent.click(screen.getByRole("link", { name: "Skip to main content" }));
    expect(document.activeElement).toBe(document.getElementById("main"));
  });
});
