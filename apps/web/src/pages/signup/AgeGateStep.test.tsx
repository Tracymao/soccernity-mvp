// First component test file in apps/web (Decision Log #19) -- see
// vite.config.ts's `test` block and package.json's new
// @testing-library/react / jsdom devDependencies, added alongside this
// file rather than pre-existing.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import AgeGateStep from "./AgeGateStep";
import { UNDER_18_NOTE_MS, UNDER_18_STORAGE_KEY } from "./under18Memory";
import type { AgeGateValues } from "./types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const EMPTY_DOB: AgeGateValues = { day: "", month: "", year: "" };

// Mirrors age.ts's own UTC-based "age in whole years as of today" logic
// exactly, so a DOB built this way always parses to precisely `age`
// years old regardless of the real date the test suite runs on --
// avoids hardcoded date literals that would eventually go stale.
function dobForAge(age: number): AgeGateValues {
  const now = new Date();
  return {
    day: String(now.getUTCDate()),
    month: String(now.getUTCMonth() + 1),
    year: String(now.getUTCFullYear() - age),
  };
}

function renderAgeGate(initialValues: AgeGateValues = EMPTY_DOB, initialCountry = "") {
  const onContinue = vi.fn();
  const onDenialBack = vi.fn();
  render(
    <MemoryRouter>
      <AgeGateStep
        initialValues={initialValues}
        initialCountry={initialCountry}
        onContinue={onContinue}
        onDenialBack={onDenialBack}
      />
    </MemoryRouter>,
  );
  return { onContinue, onDenialBack };
}

// B-073: the country is required for every signup.
function selectCountry(code = "GB") {
  fireEvent.change(screen.getByLabelText("Country you live in"), { target: { value: code } });
}

function fillDob(dob: AgeGateValues) {
  fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: dob.day } });
  fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: dob.month } });
  fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: dob.year } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("AgeGateStep", () => {
  describe("Decision Log #19 -- minimum signup age of 5", () => {
    it("rejects a date of birth resulting in age 4, without calling onContinue", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(4));
      selectCountry();
      submit();

      expect(screen.getByRole("heading", { name: /isn.t for you just yet/i })).not.toBeNull();
      expect(screen.getByText(/at least 5 years old/i)).not.toBeNull();
      expect(onContinue).not.toHaveBeenCalled();
    });

    it("accepts a date of birth resulting in exactly age 5 (inclusive boundary)", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(5));
      selectCountry();
      submit();

      expect(screen.queryByRole("alert")).toBeNull();
      expect(onContinue).toHaveBeenCalledTimes(1);
      expect(onContinue).toHaveBeenCalledWith(dobForAge(5), 5, true, "GB");
    });

    // "Guardian details already filled in" doesn't map onto AgeGateStep
    // directly -- this component has no guardian fields at all (those
    // live on a separate step, GuardianDetailsStep, reached only *after*
    // AgeGateStep's onContinue fires) and there is in fact no path
    // through SignupFlow.tsx that reaches age-gate again with guardian
    // details already persisted in flow state (GuardianDetailsStep only
    // lifts its fields into SignupFlow's state on its own submit, which
    // advances straight past age-gate to Register with no way back).
    // The closest real, reachable version of "the block applies
    // regardless of what else is entered" at this component's own
    // boundary is: the form already had a prior, validly-parsed DOB
    // filled in (simulating a return visit) when the user changes it to
    // a sub-5 DOB -- prior state on the form doesn't bypass the check.
    it("still blocks age 4 even when the form already had a prior (different) date of birth filled in", () => {
      const { onContinue } = renderAgeGate(dobForAge(10));

      fillDob(dobForAge(4));
      selectCountry();
      submit();

      expect(screen.getByRole("heading", { name: /isn.t for you just yet/i })).not.toBeNull();
      expect(onContinue).not.toHaveBeenCalled();
    });

    // Decision Log #394 A4 (Figma 5464:7077): "Back to sign up" CLEARS the
    // date of birth AND the country, and tells the parent flow to drop its
    // copy too.
    it("clears date of birth and country when 'Back to sign up' is pressed after a denial", () => {
      const { onDenialBack } = renderAgeGate();

      fillDob(dobForAge(4));
      selectCountry("NG");
      submit();
      fireEvent.click(screen.getByRole("button", { name: "Back to sign up" }));

      expect(onDenialBack).toHaveBeenCalledTimes(1);
      expect((screen.getByLabelText("Day of birth") as HTMLInputElement).value).toBe("");
      expect((screen.getByLabelText("Month of birth") as HTMLInputElement).value).toBe("");
      expect((screen.getByLabelText("Year of birth") as HTMLInputElement).value).toBe("");
      expect((screen.getByLabelText("Country you live in") as HTMLSelectElement).value).toBe("");
    });
  });

  describe("country (B-073, Decision Log #367/#368)", () => {
    it("shows the 'Date of birth and country' heading", () => {
      renderAgeGate();
      expect(screen.getByRole("heading", { name: "Date of birth and country" })).not.toBeNull();
    });

    it("requires a country before continuing, for an adult as well as a minor", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(30));
      submit();

      expect(screen.getByRole("alert").textContent).toMatch(/select the country you live in/i);
      expect(onContinue).not.toHaveBeenCalled();
    });

    it("passes the selected ISO country code to onContinue", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(30));
      selectCountry("US");
      submit();

      expect(onContinue).toHaveBeenCalledWith(dobForAge(30), 30, false, "US");
    });

    it("keeps a previously chosen country when returning to the step", () => {
      renderAgeGate(dobForAge(30), "NG");
      expect((screen.getByLabelText("Country you live in") as HTMLSelectElement).value).toBe("NG");
    });
  });

  describe("existing under-18 / 18+ branch (Decision Log #8)", () => {
    it("declares a 10-year-old a minor", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(10));
      selectCountry();
      submit();

      expect(onContinue).toHaveBeenCalledWith(dobForAge(10), 10, true, "GB");
    });

    it("declares a 25-year-old not a minor", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(25));
      selectCountry();
      submit();

      expect(onContinue).toHaveBeenCalledWith(dobForAge(25), 25, false, "GB");
    });

    it("declares exactly age 18 not a minor (threshold is exclusive)", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(18));
      selectCountry();
      submit();

      expect(onContinue).toHaveBeenCalledWith(dobForAge(18), 18, false, "GB");
    });
  });

  describe("existing date validation", () => {
    it("rejects an unparseable date of birth without calling onContinue", () => {
      const { onContinue } = renderAgeGate();

      fillDob({ day: "31", month: "2", year: "2015" });
      submit();

      expect(screen.getByRole("alert").textContent).toMatch(/enter a valid date of birth/i);
      expect(onContinue).not.toHaveBeenCalled();
    });
  });

  describe("the oldest date accepted", () => {
    it("refuses a date giving an age over 120 with the invalid-date message", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(121));
      selectCountry();
      submit();

      expect(screen.getByRole("alert").textContent).toMatch(/enter a valid date of birth/i);
      expect(onContinue).not.toHaveBeenCalled();
    });

    it("accepts an age of exactly 120", () => {
      const { onContinue } = renderAgeGate();

      fillDob(dobForAge(120));
      selectCountry();
      submit();

      expect(onContinue).toHaveBeenCalledWith(dobForAge(120), 120, false, "GB");
    });
  });

  describe("after a date of birth under 18 (24 hours)", () => {
    const HELD = /we can.t change that date here/i;

    function enter(age: number) {
      fillDob(dobForAge(age));
      selectCountry();
      submit();
    }

    function enterThenTryAdult(first: number) {
      renderAgeGate();
      enter(first);
      cleanup();
      const next = renderAgeGate();
      enter(30);
      return next;
    }

    it.each([10, 4])("does not continue with an adult date after an entry aged %i", (age) => {
      const { onContinue } = enterThenTryAdult(age);

      expect(screen.getByRole("heading", { level: 1, name: HELD })).not.toBeNull();
      expect(screen.getByRole("link", { name: "Contact us" }).getAttribute("href")).toBe("/contact");
      expect(onContinue).not.toHaveBeenCalled();
    });

    it("stores only an expiry time, 24 hours from the latest such entry", () => {
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      renderAgeGate();
      enter(10);
      expect(window.localStorage.getItem(UNDER_18_STORAGE_KEY)).toBe(String(1_000_000 + UNDER_18_NOTE_MS));

      cleanup();
      now.mockReturnValue(5_000_000);
      renderAgeGate();
      enter(12);
      expect(window.localStorage.getItem(UNDER_18_STORAGE_KEY)).toBe(String(5_000_000 + UNDER_18_NOTE_MS));
    });

    it("stores the note even when no country has been chosen yet", () => {
      renderAgeGate();
      fillDob(dobForAge(10));
      submit();

      expect(window.localStorage.getItem(UNDER_18_STORAGE_KEY)).not.toBeNull();
    });

    it("lets an adult date continue once the 24 hours have passed", () => {
      window.localStorage.setItem(UNDER_18_STORAGE_KEY, String(Date.now() - 1));
      const { onContinue } = renderAgeGate();
      enter(30);

      expect(onContinue).toHaveBeenCalled();
      expect(window.localStorage.getItem(UNDER_18_STORAGE_KEY)).toBeNull();
    });

    it("still takes an under-18 date down the usual path", () => {
      renderAgeGate();
      enter(10);
      cleanup();
      const { onContinue } = renderAgeGate();
      enter(15);

      expect(onContinue).toHaveBeenCalledWith(dobForAge(15), 15, true, "GB");
    });

    it("'Back' returns to the date step, empty", () => {
      const { onDenialBack } = enterThenTryAdult(10);
      fireEvent.click(screen.getByRole("button", { name: "Back" }));

      expect(onDenialBack).toHaveBeenCalledTimes(1);
      expect((screen.getByLabelText("Year of birth") as HTMLInputElement).value).toBe("");
      expect((screen.getByLabelText("Country you live in") as HTMLSelectElement).value).toBe("");
    });

    it("keeps working, and holds the note in memory, when storage is unavailable", () => {
      const refuse = () => {
        throw new DOMException("denied", "SecurityError");
      };
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
      vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);

      const { onContinue } = enterThenTryAdult(10);

      expect(screen.getByRole("heading", { name: HELD })).not.toBeNull();
      expect(onContinue).not.toHaveBeenCalled();
      vi.restoreAllMocks();
    });
  });
});
