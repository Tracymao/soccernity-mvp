import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AuthApiError,
  completeInactiveDeletion,
  deleteAccount,
  deleteInactiveAccount,
  login,
  registerUser,
} from "./auth";
import type { RegisterRequest } from "./auth";

// login()'s deactivated-account detection previously regex-matched the
// backend's `message` string (/deactivat/i) -- fragile against any future
// copy change on the backend side (Decision Log #225). It now checks the
// structured `code: "account_deactivated"` field
// (services/api/src/modules/auth/auth.service.ts's ACCOUNT_DEACTIVATED_CODE)
// instead. These tests prove the new field-based detection works, and that
// message text alone -- without the field -- is deliberately NOT enough,
// so a future regression back to string-matching would be caught here.
function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("login()", () => {
  it("resolves with the login response on a 200", async () => {
    const responseBody = { accessToken: "a", accessTokenExpiresIn: 900, refreshToken: "r", refreshTokenExpiresAt: "x", user: {} };
    mockFetch(200, responseBody);

    await expect(login({ email: "a@example.com", password: "hunter2" })).resolves.toEqual(responseBody);
  });

  it("surfaces a deactivated account's structured code as AuthApiError.code === \"account_deactivated\"", async () => {
    mockFetch(401, {
      statusCode: 401,
      error: "Unauthorized",
      code: "account_deactivated",
      message: "This account has been deactivated. Use POST /auth/reactivate-account to restore it.",
    });

    let caught: AuthApiError | undefined;
    try {
      await login({ email: "a@example.com", password: "hunter2" });
    } catch (error) {
      caught = error as AuthApiError;
    }

    expect(caught).toBeInstanceOf(AuthApiError);
    expect(caught!.code).toBe("account_deactivated");
    expect(caught!.status).toBe(401);
  });

  it("says a closed account is closed and points to the email, instead of calling the password wrong", async () => {
    mockFetch(401, { statusCode: 401, error: "Unauthorized", code: "account_closed", message: "This account is closed." });
    await expect(login({ email: "a@example.com", password: "hunter2" })).rejects.toMatchObject({
      code: "account_closed",
      message: "This account is closed. Check your inbox for our email about it.",
    });
  });

  it("does NOT set the account_deactivated code from message text alone -- the field must be present", async () => {
    // Same message a deactivated 401 would carry, but with no `code`
    // field on the body -- proves detection is keyed off the field, not
    // a substring match against `message`.
    mockFetch(401, {
      statusCode: 401,
      error: "Unauthorized",
      message: "This account has been deactivated. Use POST /auth/reactivate-account to restore it.",
    });

    let caught: AuthApiError | undefined;
    try {
      await login({ email: "a@example.com", password: "hunter2" });
    } catch (error) {
      caught = error as AuthApiError;
    }

    expect(caught).toBeInstanceOf(AuthApiError);
    expect(caught!.code).toBeUndefined();
    expect(caught!.message).toBe("That email and password don't match.");
  });

  it("maps a 429 (sign-in lockout) to a plain wait message with no duration and no email promise", async () => {
    mockFetch(429, { statusCode: 429, message: "ThrottlerException: Too Many Requests" });

    let caught: AuthApiError | undefined;
    try {
      await login({ email: "a@example.com", password: "x" });
    } catch (error) {
      caught = error as AuthApiError;
    }
    expect(caught).toBeInstanceOf(AuthApiError);
    expect(caught!.status).toBe(429);
    expect(caught!.message).toBe("Too many sign-in attempts. Please wait a little while and try again.");
    expect(caught!.message).not.toMatch(/email|minute|hour|\d/i);
  });

  it("keeps the generic sign-in message for any other failure (500)", async () => {
    mockFetch(500, { statusCode: 500, message: "boom" });
    await expect(login({ email: "a@example.com", password: "x" })).rejects.toThrow("Something went wrong signing you in.");
  });

  it("maps an ordinary wrong-password 401 (no code) to the generic message", async () => {
    mockFetch(401, { statusCode: 401, error: "Unauthorized", message: "Invalid credentials" });

    await expect(login({ email: "a@example.com", password: "wrong" })).rejects.toThrow(
      "That email and password don't match.",
    );
  });

  it("maps a non-401 failure to the generic sign-in error", async () => {
    mockFetch(500, { message: "boom" });

    await expect(login({ email: "a@example.com", password: "hunter2" })).rejects.toThrow(
      "Something went wrong signing you in.",
    );
  });

  it("surfaces a network failure as AuthApiError with a cause", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );

    let caught: AuthApiError | undefined;
    try {
      await login({ email: "a@example.com", password: "hunter2" });
    } catch (error) {
      caught = error as AuthApiError;
    }

    expect(caught).toBeInstanceOf(AuthApiError);
    expect(caught!.cause).toBeInstanceOf(Error);
  });
});

// CH-H45: what the web receives when the API's global ValidationPipe refuses the typed guardian relationship.
// Nest answers 400 `{ statusCode, message: string[], error: "Bad Request" }`: `message` is an ARRAY, which the
// client used to turn into the generic "Registration failed (400)." line.
describe("registerUser() refusals", () => {
  const NOT_ALLOWED = "That wording is not available for their relationship to you. Please try something else.";
  const payload = { email: "a@example.com", password: "longenough1" } as unknown as RegisterRequest;

  async function refusedWith(body: unknown, status = 400): Promise<AuthApiError> {
    mockFetch(status, body);
    try {
      await registerUser(payload);
    } catch (error) {
      return error as AuthApiError;
    }
    throw new Error("registerUser did not throw");
  }

  it("shows the API's not-allowed text when it arrives in an array, and keeps every message", async () => {
    const error = await refusedWith({ statusCode: 400, message: [NOT_ALLOWED], error: "Bad Request" });
    expect(error).toBeInstanceOf(AuthApiError);
    expect(error.message).toBe(NOT_ALLOWED);
    expect(error.status).toBe(400);
    expect(error.messages).toEqual([NOT_ALLOWED]);
  });

  it("finds the refusal among other messages in the array", async () => {
    const error = await refusedWith({ statusCode: 400, message: ["email must be an email", NOT_ALLOWED], error: "Bad Request" });
    expect(error.message).toBe(NOT_ALLOWED);
    expect(error.messages).toEqual(["email must be an email", NOT_ALLOWED]);
  });

  it("keeps the generic line for an array that holds no refusal of the relationship", async () => {
    const error = await refusedWith({ statusCode: 400, message: ["email must be an email"], error: "Bad Request" });
    expect(error.message).toBe("Registration failed (400).");
    expect(error.messages).toEqual(["email must be an email"]);
  });

  it("still shows a plain string message as before", async () => {
    const error = await refusedWith({ statusCode: 409, message: "An account with that email already exists." }, 409);
    expect(error.message).toBe("An account with that email already exists.");
  });

  it("does not match a message that merely contains the refusal", async () => {
    const error = await refusedWith({ statusCode: 400, message: [`Note: ${NOT_ALLOWED}`], error: "Bad Request" });
    expect(error.message).toBe("Registration failed (400).");
  });
});

// A33-A: POST /auth/delete-account answers 200 with the day the account is permanently deleted. The browser reads it as given.
describe("deleteAccount()", () => {
  it.each([true, false])("returns the server's deletesOn and cancelBySignIn %s", async (cancelBySignIn) => {
    mockFetch(200, { deletesOn: "2027-01-19T10:00:00.000Z", cancelBySignIn });
    await expect(deleteAccount("tok", "pw")).resolves.toEqual({ deletesOn: "2027-01-19T10:00:00.000Z", cancelBySignIn });
  });

  it("returns nulls when the answer has no usable body (an older server answered 204)", async () => {
    const fn = vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => Promise.reject(new Error("no body")) });
    vi.stubGlobal("fetch", fn);
    await expect(deleteAccount("tok", "pw")).resolves.toEqual({ deletesOn: null, cancelBySignIn: null });
  });

  it("a wrong password is still the plain 'That password is incorrect.'", async () => {
    mockFetch(401, { message: "Invalid credentials" });
    await expect(deleteAccount("tok", "bad")).rejects.toThrow("That password is incorrect.");
  });
});

describe("the two inactive-account delete calls", () => {
  const calls = [
    ["deleteInactiveAccount", () => deleteInactiveAccount("a@b.com", "pw")],
    ["completeInactiveDeletion", () => completeInactiveDeletion("chal", "123456")],
  ] as const;

  it.each(calls)("%s returns whether signing in would cancel", async (_name, call) => {
    mockFetch(200, { cancelBySignIn: true });
    await expect(call()).resolves.toEqual({ cancelBySignIn: true });
    mockFetch(200, { cancelBySignIn: false });
    await expect(call()).resolves.toEqual({ cancelBySignIn: false });
  });

  it.each(calls)("%s treats an answer without the field as no", async (_name, call) => {
    mockFetch(200, {});
    await expect(call()).resolves.toEqual({ cancelBySignIn: false });
  });
});
