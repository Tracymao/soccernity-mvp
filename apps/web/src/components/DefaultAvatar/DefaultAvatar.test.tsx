// Decision Log #932: the shared default avatar and the picture-with-fallback wrapper.
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import DefaultAvatar from "./DefaultAvatar";
import AvatarPicture from "./AvatarPicture";

afterEach(cleanup);

describe("DefaultAvatar", () => {
  it("renders one inline SVG silhouette (a head and shoulders) with no text", () => {
    const { container } = render(<DefaultAvatar />);
    const svg = container.querySelector("svg.sn-default-avatar");
    expect(svg).not.toBeNull();
    expect(svg?.querySelectorAll("circle")).toHaveLength(1);
    expect(svg?.querySelectorAll("path")).toHaveLength(1);
    expect(container.textContent).toBe("");
  });

  it("is decorative: hidden from assistive technology, not focusable, no name of its own", () => {
    const { container } = render(<DefaultAvatar />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.getAttribute("role")).toBeNull();
    expect(svg.getAttribute("aria-label")).toBeNull();
    expect(svg.querySelector("title")).toBeNull();
  });

  it("scales to its container (a viewBox, no fixed pixel size) and paints with currentColor only", () => {
    const { container } = render(<DefaultAvatar />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg.getAttribute("width")).toBeNull();
    expect(svg.getAttribute("height")).toBeNull();
    for (const shape of Array.from(svg.querySelectorAll("circle, path"))) {
      expect(shape.getAttribute("fill")).toBe("currentColor");
    }
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
  });

  it("draws the same markup every time (one figure, the same everywhere)", () => {
    const a = render(<DefaultAvatar />).container.innerHTML;
    cleanup();
    const b = render(<DefaultAvatar />).container.innerHTML;
    expect(a).toBe(b);
  });
});

describe("AvatarPicture", () => {
  it("shows the picture, decorative (empty alt), while it loads fine", () => {
    const { container } = render(<AvatarPicture src="https://cdn.example.test/a.jpg" className="pic" />);
    const img = container.querySelector("img.pic")!;
    expect(img.getAttribute("src")).toBe("https://cdn.example.test/a.jpg");
    expect(img.getAttribute("alt")).toBe("");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("falls back to the default avatar when the picture fails to load, never an empty circle", () => {
    const { container } = render(<AvatarPicture src="https://cdn.example.test/broken.jpg" className="pic" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg.sn-default-avatar")).not.toBeNull();
  });

  it("with a frame class, the fallback keeps the circle the picture was", () => {
    const { container } = render(
      <AvatarPicture src="https://cdn.example.test/broken.jpg" className="circle" frameClassName="circle" />,
    );
    fireEvent.error(container.querySelector("img")!);
    const frame = container.querySelector("span.circle")!;
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(frame.querySelector("svg.sn-default-avatar")).not.toBeNull();
  });

  it("a different picture gets a fresh try after one failed", () => {
    const { container, rerender } = render(<AvatarPicture src="https://cdn.example.test/broken.jpg" className="pic" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    rerender(<AvatarPicture src="https://cdn.example.test/new.jpg" className="pic" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.test/new.jpg");
  });
});
