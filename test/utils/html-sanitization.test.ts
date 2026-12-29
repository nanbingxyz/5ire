/**
 * @jest-environment jsdom
 */
import { describe, expect, jest, test } from "@jest/globals";
import { getBase64, removeTagsExceptImg, splitByImg, stripHtmlTags } from "../../src/utils/util";

describe("removeTagsExceptImg", () => {
  test("preserves editor text and pasted images for the message parser", () => {
    const src = "data:image/png;base64,aW1hZ2U=";
    const html = `<div><strong>Photo</strong> <img class="preview" src="${src}" data-preview="true"></div>`;
    const cleaned = removeTagsExceptImg(html);

    expect(cleaned).toBe(`Photo <img src="${src}">`);
    expect(splitByImg(cleaned).map((item) => item.type)).toEqual(["text", "image"]);
  });

  test("keeps literal angle brackets encoded in the editor's HTML output", () => {
    expect(removeTagsExceptImg("<p>1 &lt; 2 &amp; 3 &gt; 2</p>")).toBe("1 &lt; 2 &amp; 3 &gt; 2");
  });
});

describe("stripHtmlTags", () => {
  test("extracts plain text and decodes entities for text-only messages", () => {
    expect(stripHtmlTags('<div title="greeting > note"><strong>Hello</strong> &amp; welcome</div>')).toBe(
      "Hello & welcome",
    );
    expect(stripHtmlTags('<p>1 &lt; 2</p><img src="https://example.com/photo.png">')).toBe("1 < 2");
  });
});

describe("getBase64", () => {
  test("loads an HTTP image through the desktop request bridge", async () => {
    const request = jest.fn(async () => ({ ok: true, base64: "aW1hZ2U=" }));
    Object.defineProperty(window, "electron", { configurable: true, value: { request } });
    try {
      await expect(getBase64("https://example.com/photo.png")).resolves.toBe("aW1hZ2U=");
      expect(request).toHaveBeenCalledWith({
        url: "https://example.com/photo.png",
        method: "GET",
        responseType: "base64",
      });
    } finally {
      Reflect.deleteProperty(window, "electron");
    }
  });
});
