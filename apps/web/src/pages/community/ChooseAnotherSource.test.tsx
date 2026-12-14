// Decision Log #926: "Choose another file" opens the chooser of the attach button a file came from when the file
// has no usable type (a PDF added through the Video button used to open the picture chooser). A real picture or
// video keeps its own kind. The harness is MediaAttachButtons + MediaUploadStatus on useMediaUploads, which is
// exactly what the post box (PostComposer) and the Bants room composer (BanterRoomPage) render; the contest
// entry mode ("only video") is covered too. The API module is mocked at its network edge.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MediaAttachButtons, MediaUploadStatus } from "./MediaAttach";
import { useMediaUploads } from "./useMediaUploads";

vi.mock("../../api/postMedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/postMedia")>();
  return { ...actual, createUpload: vi.fn(), putFile: vi.fn(), confirmUpload: vi.fn(), getUpload: vi.fn(), deleteUpload: vi.fn() };
});
import { PostMediaApiError, createUpload, confirmUpload, deleteUpload, getUpload, putFile } from "../../api/postMedia";

afterEach(cleanup);
beforeEach(() => {
  for (const fn of [createUpload, putFile, confirmUpload, getUpload, deleteUpload]) vi.mocked(fn).mockReset();
  vi.mocked(deleteUpload).mockResolvedValue(undefined);
});

function Harness({ only }: { only?: "video" }) {
  const uploads = useMediaUploads({ accessToken: "tok", only });
  return (
    <div>
      <MediaAttachButtons uploads={uploads} only={only} />
      <MediaUploadStatus uploads={uploads} />
    </div>
  );
}

const pick = (testId: string, name: string, type: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { files: [new File(["12345"], name, { type })] } });

async function chooseAnotherOpens(opened: "picture-input" | "video-input", other: "picture-input" | "video-input") {
  const openedClick = vi.spyOn(screen.getByTestId(opened), "click");
  const otherClick = vi.spyOn(screen.getByTestId(other), "click");
  fireEvent.click(await screen.findByRole("button", { name: "Choose another file" }));
  // Synchronously, in the same click.
  expect(openedClick).toHaveBeenCalledTimes(1);
  expect(otherClick).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("button", { name: "Choose another file" })).toBeNull());
}

describe("a file with no usable type reopens the chooser of the button it came from", () => {
  it.each([
    ["a PDF", "match-report.pdf", "application/pdf"],
    ["a file with no type", "notes", ""],
  ])("%s added through the Video button reopens the video chooser", async (_label, name, type) => {
    render(<Harness />);
    pick("video-input", name, type);
    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    expect(createUpload).not.toHaveBeenCalled();
    await chooseAnotherOpens("video-input", "picture-input");
  });

  it.each([
    ["a PDF", "match-report.pdf", "application/pdf"],
    ["a file with no type", "notes", ""],
  ])("%s added through the Picture button reopens the picture chooser", async (_label, name, type) => {
    render(<Harness />);
    pick("picture-input", name, type);
    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    await chooseAnotherOpens("picture-input", "video-input");
  });

  it("a PDF added in the contest entry mode (video only) reopens the video chooser", async () => {
    render(<Harness only="video" />);
    pick("video-input", "rules.pdf", "application/pdf");
    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    const click = vi.spyOn(screen.getByTestId("video-input"), "click");
    fireEvent.click(await screen.findByRole("button", { name: "Choose another file" }));
    expect(click).toHaveBeenCalledTimes(1);
  });
});

describe("a file whose own type is a picture or a video keeps its own kind", () => {
  it("a normal oversized video still reopens the video chooser", async () => {
    vi.mocked(createUpload).mockRejectedValueOnce(
      new PostMediaApiError("Too big.", { status: 400, code: "file_too_large" }),
    );
    render(<Harness />);
    pick("video-input", "clip.mp4", "video/mp4");
    await chooseAnotherOpens("video-input", "picture-input");
  });

  it("an oversized picture still reopens the picture chooser", async () => {
    vi.mocked(createUpload).mockRejectedValueOnce(
      new PostMediaApiError("Too big.", { status: 400, code: "file_too_large" }),
    );
    render(<Harness />);
    pick("picture-input", "goal.png", "image/png");
    await chooseAnotherOpens("picture-input", "video-input");
  });

  it("an unsupported picture type (a GIF) added through the Video button reopens the picture chooser", async () => {
    render(<Harness />);
    pick("video-input", "goal.gif", "image/gif");
    expect(await screen.findByText("That file type isn’t supported")).not.toBeNull();
    await chooseAnotherOpens("picture-input", "video-input");
  });
});
