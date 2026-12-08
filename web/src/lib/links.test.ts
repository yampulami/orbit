import { describe, expect, it } from "vitest";
import { ownPath, splitLinks } from "./links";

describe("splitLinks", () => {
  it("picks the address out of an invite message", () => {
    expect(splitLinks('Join "Hangout" on Orbit: https://www.orbitcampus.org/join/ab12')).toEqual([{ text: 'Join "Hangout" on Orbit: ' }, { url: "https://www.orbitcampus.org/join/ab12" }]);
  });
  it("leaves the punctuation after an address to the sentence", () => {
    expect(splitLinks("see (https://a.test/x). ok")).toEqual([{ text: "see (" }, { url: "https://a.test/x" }, { text: "). ok" }]);
    expect(splitLinks("https://en.wikipedia.org/wiki/Orbit_(disambiguation)")).toEqual([{ url: "https://en.wikipedia.org/wiki/Orbit_(disambiguation)" }]);
  });
  it("links nothing that is not a web address", () => {
    expect(splitLinks("javascript:alert(1) and https:// alone")).toEqual([{ text: "javascript:alert(1) and https:// alone" }]);
  });
});

describe("ownPath", () => {
  it("opens this site's links inside the app, and others outside", () => {
    expect(ownPath("https://www.orbitcampus.org/join/ab12", "https://www.orbitcampus.org")).toBe("/join/ab12");
    expect(ownPath("https://orbitcampus.org.evil.test/join/ab12", "https://www.orbitcampus.org")).toBeNull();
  });
});
