// B-075 (Decision Log #393 (a), Option A): one "Guardian's full name" field,
// no country select.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import GuardianDetailsStep from "./GuardianDetailsStep";
import type { GuardianDetailsValues } from "./types";

afterEach(cleanup);

const EMPTY: GuardianDetailsValues = { name: "", email: "", relationship: "" };

function renderStep() {
  const onContinue = vi.fn();
  render(
    <MemoryRouter>
      <GuardianDetailsStep
        dob={{ day: "4", month: "9", year: "2011" }}
        age={14}
        initialValues={EMPTY}
        onBack={vi.fn()}
        onContinue={onContinue}
      />
    </MemoryRouter>,
  );
  return { onContinue };
}

describe("GuardianDetailsStep", () => {
  it("has one full-name field and no country select", () => {
    renderStep();
    expect(screen.getByLabelText(/full name/i)).not.toBeNull();
    expect(screen.queryByLabelText(/first name/i)).toBeNull();
    expect(screen.queryByLabelText(/last name/i)).toBeNull();
    expect(screen.queryByLabelText(/country/i)).toBeNull();
  });

  it("continues with a single trimmed name, email and relationship", () => {
    const { onContinue } = renderStep();
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "  Ada Okafor " } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/relationship to you/i), { target: { value: "Parent" } });
    fireEvent.click(screen.getByRole("button", { name: "Send approval request" }));

    expect(onContinue).toHaveBeenCalledWith({
      name: "Ada Okafor",
      email: "ada@example.com",
      relationship: "Parent",
      relationshipOther: "",
    });
  });

  // CH-H41: "Other" reveals a text box for the minor's own words.
  describe("relationship \"Other\" text box (CH-H41)", () => {
    const select = () => screen.getByRole("combobox", { name: /relationship to you/i });
    const box = () => screen.queryByRole("textbox", { name: /relationship to you/i }) as HTMLInputElement | null;
    const pick = (value: string) => fireEvent.change(select(), { target: { value } });
    const submit = () => fireEvent.click(screen.getByRole("button", { name: "Send approval request" }));
    function fillRest() {
      fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "Ada Okafor" } });
      fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "ada@example.com" } });
    }

    it("appears only when Other is chosen, is labelled, required, limited to 40 and has no autofill, and takes focus", () => {
      renderStep();
      expect(box()).toBeNull();
      pick("Other");
      const input = box() as HTMLInputElement;
      expect(input).not.toBeNull();
      expect(input.required).toBe(true);
      expect(input.maxLength).toBe(40);
      expect(input.getAttribute("autocomplete")).toBe("off");
      expect(document.activeElement).toBe(input);
      expect(screen.getByText("For example: aunt, older sister, family friend.")).not.toBeNull();
    });

    it("is removed and its value cleared when another option is chosen", () => {
      renderStep();
      pick("Other");
      fireEvent.change(box() as HTMLInputElement, { target: { value: "aunt" } });
      pick("Parent");
      expect(box()).toBeNull();
      pick("Other");
      expect((box() as HTMLInputElement).value).toBe("");
    });

    it("continues with the typed text, trimmed", () => {
      const { onContinue } = renderStep();
      fillRest();
      pick("Other");
      fireEvent.change(box() as HTMLInputElement, { target: { value: "  Older   sister " } });
      submit();
      expect(onContinue).toHaveBeenCalledWith({
        name: "Ada Okafor",
        email: "ada@example.com",
        relationship: "Other",
        relationshipOther: "Older sister",
      });
    });

    it("does not carry text typed under Other into another option", () => {
      const { onContinue } = renderStep();
      fillRest();
      pick("Other");
      fireEvent.change(box() as HTMLInputElement, { target: { value: "aunt" } });
      pick("Grandparent");
      submit();
      expect(onContinue).toHaveBeenCalledWith({
        name: "Ada Okafor",
        email: "ada@example.com",
        relationship: "Grandparent",
        relationshipOther: "",
      });
    });

    it.each([
      ["", /enter their relationship to you/i],
      ["a", /2 to 40 characters/i],
      ["aunt2", /letters, spaces, hyphens and apostrophes only/i],
      ["me@example.com", /letters, spaces, hyphens and apostrophes only/i],
      ["see example.com", /letters, spaces, hyphens and apostrophes only/i],
    ])("announces a plain error for %j and does not continue", (text, message) => {
      const { onContinue } = renderStep();
      fillRest();
      pick("Other");
      fireEvent.change(box() as HTMLInputElement, { target: { value: text } });
      submit();
      expect(screen.getByRole("alert").textContent).toMatch(message);
      expect(box()?.getAttribute("aria-invalid")).toBe("true");
      expect(onContinue).not.toHaveBeenCalled();
    });
  });

  it("requires the name", () => {
    const { onContinue } = renderStep();
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText(/relationship to you/i), { target: { value: "Parent" } });
    fireEvent.click(screen.getByRole("button", { name: "Send approval request" }));

    expect(screen.getByRole("alert").textContent).toMatch(/full name/i);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("says the approval link lasts 3 days", () => {
    renderStep();
    expect(screen.getByText(/expires after 3 days/i)).not.toBeNull();
  });
});
