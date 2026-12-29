// The Admin Console asks search engines to skip it, in every build. The X-Robots-Tag header set in
// render.yaml is checked in services/api/src/render-static-sites.spec.ts.
/* global process */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

describe("apps/admin is not for search engines", () => {
  it("ships a robots.txt that disallows everything", () => {
    expect(read("public/robots.txt")).toBe("User-agent: *\nDisallow: /\n");
  });

  it("has the robots meta tag in index.html", () => {
    const doc = new DOMParser().parseFromString(read("index.html"), "text/html");
    expect(doc.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow, noarchive");
  });
});
