// CH-H53 (Decision Log #862): the Daily point caps screen against GET / PUT /admin/settings/points-caps.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminApiError } from "../../api/adminClient";

vi.mock("../../api/adminSettings", () => ({ getPointsCaps: vi.fn(), savePointsCaps: vi.fn() }));
import { getPointsCaps, savePointsCaps, type PointsCapsSetting } from "../../api/adminSettings";
import PointsCapsPage from "./PointsCapsPage";

const get = vi.mocked(getPointsCaps);
const save = vi.mocked(savePointsCaps);

const SETTING: PointsCapsSetting = { given: 40, received: 20, defaultGiven: 40, defaultReceived: 20, min: 1, max: 1000 };

beforeEach(() => {
  get.mockReset();
  save.mockReset();
  get.mockResolvedValue(SETTING);
});
afterEach(cleanup);

function renderPage() {
  return render(
    <MemoryRouter>
      <PointsCapsPage />
    </MemoryRouter>,
  );
}

const givenInput = () => screen.getByLabelText(/points a person can give per day/i) as HTMLInputElement;
const receivedInput = () => screen.getByLabelText(/points a person can receive per day/i) as HTMLInputElement;

describe("PointsCapsPage", () => {
  it("loads the current caps with a one-line explanation of each", async () => {
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    expect(receivedInput().value).toBe("20");
    expect(screen.getByText(/by liking and commenting on other people’s posts/i)).not.toBeNull();
    expect(screen.getByText(/from likes and comments on their own posts/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: /← Roles/ })).not.toBeNull();
  });

  it("shows the server's message when the caps cannot be read (for example a 403 for a non-superadmin)", async () => {
    get.mockRejectedValueOnce(new AdminApiError(403, "Forbidden resource"));
    renderPage();
    expect((await screen.findByRole("alert")).textContent).toBe("Forbidden resource");
  });

  it("offers Try again when the caps fail to load, and it loads them", async () => {
    get.mockRejectedValueOnce(new AdminApiError(500, "Server error"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(givenInput().value).toBe("40"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it.each([["0"], ["1001"], ["2.5"], ["-3"], [""], ["abc"]])("refuses %j without calling the server", async (bad) => {
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.change(givenInput(), { target: { value: bad } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/whole numbers from 1 to 1000/i);
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();
  });

  it("says nothing changed when the numbers are the same", async () => {
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Nothing has changed.")).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("asks to confirm with the old and new values, then saves and shows the success note", async () => {
    save.mockResolvedValueOnce({ ...SETTING, given: 60, received: 25 });
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.change(givenInput(), { target: { value: "60" } });
    fireEvent.change(receivedInput(), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/Given: 40 → 60\. Received: 20 → 25\./)).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(save).toHaveBeenCalledWith({ given: 60, received: 25 }));
    expect(await screen.findByText("Caps saved")).not.toBeNull();
    expect(screen.getByText(/Now 60 points given and 25 points received per day/)).not.toBeNull();
    expect(givenInput().value).toBe("60");
  });

  it("Cancel on the confirm step saves nothing", async () => {
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.change(givenInput(), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save" })).not.toBeNull();
  });

  it.each([["Escape"], ["Cancel"]])("the confirm step takes focus, and %s saves nothing and gives it back to Save", async (close) => {
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.change(givenInput(), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm.contains(document.activeElement)).toBe(true);
    if (close === "Escape") fireEvent.keyDown(document, { key: "Escape" });
    else fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save" }));
    expect(save).not.toHaveBeenCalled();
  });

  it("shows the server's error and keeps the form when the save fails", async () => {
    save.mockRejectedValueOnce(new AdminApiError(500, "Server exploded"));
    renderPage();
    await waitFor(() => expect(givenInput().value).toBe("40"));
    fireEvent.change(givenInput(), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Server exploded");
    expect(givenInput().value).toBe("50");
  });
});
