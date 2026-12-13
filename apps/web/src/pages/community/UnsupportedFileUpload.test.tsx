// Decision Log #925: a file type the upload route does not accept shows the "isn't supported" state with
// "Choose another file", not "Check your connection". Three layers: the server's coded 400 (`unsupported_file`) maps
// to that state; a real network failure still shows the connection message with Try again; and an obviously
// unsupported file (a PDF, a file with no type) is stopped in the browser and never reaches the server.
// The API module is mocked at its network edge; hook, tray and composer are the real ones.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import PostComposer from "./PostComposer";

vi.mock("../../api/feed", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/feed")>();
  return { ...actual, createPost: vi.fn() };
});
vi.mock("../../api/postMedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/postMedia")>();
  return { ...actual, createUpload: vi.fn(), putFile: vi.fn(), confirmUpload: vi.fn(), getUpload: vi.fn(), deleteUpload: vi.fn() };
});
import {
  PostMediaApiError,
  UNSUPPORTED_FILE_MESSAGE,
  confirmUpload,
  createUpload,
  deleteUpload,
  getUpload,
  isSupportedUploadType,
  putFile,
} from "../../api/postMedia";

afterEach(cleanup);
beforeEach(() => {
  for (const fn of [createUpload, putFile, confirmUpload, getUpload, deleteUpload]) vi.mocked(fn).mockReset();
  vi.mocked(deleteUpload).mockResolvedValue(undefined);
});

function renderComposer() {
  render(
    <MemoryRouter>
      <PostComposer accessToken="tok" authorName="Ada Player" contest={null} onCreated={vi.fn()} />
    </MemoryRouter>,
  );
}
const pick = (testId: string, name: string, type: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { files: [new File(["12345"], name, { type })] } });

describe("the server's coded 400", () => {
  it("unsupported_file shows the unsupported state with Choose another file, not the connection message", async () => {
    vi.mocked(createUpload).mockRejectedValueOnce(
      new PostMediaApiError(UNSUPPORTED_FILE_MESSAGE, { status: 400, code: "unsupported_file" }),
    );
    renderComposer();
    // A picture type the browser sends fine (the server can still refuse what it finds inside).
    pick("picture-input", "goal.png", "image/png");

    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    expect(screen.getByText(UNSUPPORTED_FILE_MESSAGE)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Choose another file" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText("Check your connection and try again.")).toBeNull();
  });

  it("the real client turns a 400 { code: 'unsupported_file' } body into that code", async () => {
    const actual = await vi.importActual<typeof import("../../api/postMedia")>("../../api/postMedia");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ statusCode: 400, error: "Bad Request", code: "unsupported_file", message: UNSUPPORTED_FILE_MESSAGE }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(actual.createUpload("tok", { contentType: "application/pdf", size: 10 })).rejects.toMatchObject({
      status: 400,
      code: "unsupported_file",
      message: UNSUPPORTED_FILE_MESSAGE,
    });
    fetchSpy.mockRestore();
  });
});

describe("a real network failure", () => {
  it("still shows the connection message with Try again", async () => {
    vi.mocked(createUpload).mockRejectedValueOnce(new PostMediaApiError("Couldn't reach the Soccernity server."));
    renderComposer();
    pick("picture-input", "goal.png", "image/png");

    expect(await screen.findByText("Check your connection and try again.")).not.toBeNull();
    expect(screen.getByText("Upload failed", { selector: ".media-item__title" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Choose another file" })).toBeNull();
  });
});

describe("an obviously unsupported file is stopped in the browser", () => {
  it.each([
    ["a PDF", "match-report.pdf", "application/pdf"],
    ["a file with no type", "notes", ""],
  ])("%s never reaches the server and shows the unsupported state", async (_label, name, type) => {
    renderComposer();
    const click = vi.spyOn(screen.getByTestId("picture-input"), "click");
    pick("picture-input", name, type);

    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    expect(screen.getByText(UNSUPPORTED_FILE_MESSAGE)).not.toBeNull();
    expect(createUpload).not.toHaveBeenCalled();
    expect(putFile).not.toHaveBeenCalled();
    expect(screen.queryByText("Check your connection and try again.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    // The button opens the picture picker (synchronously, in the click) and removes the item.
    fireEvent.click(screen.getByRole("button", { name: "Choose another file" }));
    expect(click).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Choose another file" })).toBeNull());
  });

  it("the supported types and HEIC (refused by the server with its own message) are still sent", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm", "video/quicktime", "image/heic", "IMAGE/PNG"]) {
      expect(isSupportedUploadType(type)).toBe(true);
    }
    for (const type of ["application/pdf", "image/gif", "text/plain", "application/msword", ""]) {
      expect(isSupportedUploadType(type)).toBe(false);
    }
  });

  it("a supported picture is still uploaded as before", async () => {
    vi.mocked(createUpload).mockResolvedValue({
      id: "m1",
      uploadUrl: "https://storage.test/put",
      uploadMethod: "PUT",
      uploadHeaders: {},
      expiresAt: "2026-12-13T10:15:00.000Z",
      maxBytes: 10 * 1024 * 1024,
    });
    vi.mocked(putFile).mockResolvedValue(undefined);
    vi.mocked(confirmUpload).mockResolvedValue({
      id: "m1",
      kind: "image",
      uploadState: "ready",
      status: "pending",
      rejectionReason: null,
      url: null,
      contentType: "image/png",
      byteSize: 5,
      durationSeconds: null,
      postId: null,
      createdAt: "2026-12-13T10:00:00.000Z",
    });
    renderComposer();
    pick("picture-input", "goal.png", "image/png");
    await waitFor(() => expect(createUpload).toHaveBeenCalledWith("tok", { contentType: "image/png", size: 5 }));
  });
});
