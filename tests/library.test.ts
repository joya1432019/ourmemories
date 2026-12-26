import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayKey, daysBetween, displayName, monthLabel, monthRange } from "../src/lib/format";
import { parsePrefs, parseTimeZone } from "../src/lib/prefs";
import { buildStory } from "../src/lib/story";
import { mimeTypeOf, rejectReason } from "../src/lib/upload-file";
import { describeUserAgent } from "../src/lib/user-agent";
import { parseDay } from "../src/lib/validation";
import type { MediaItem, SpecialDateItem } from "../src/types/api";

describe("Dates", () => {
  it("puts a late-night photo on the viewer's day, not the server's", () => {
    const taken = "2026-03-14T20:30:00Z";
    assert.equal(dayKey(taken, "UTC"), "2026-03-14");
    assert.equal(dayKey(taken, "Asia/Kolkata"), "2026-03-15");
  });

  it("covers whole months, including leap years", () => {
    assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
    assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
    assert.equal(monthLabel("2026-01"), "January 2026");
    assert.equal(daysBetween("2026-02-27", "2026-03-01"), 2);
  });

  it("accepts only real calendar days", () => {
    assert.equal(parseDay("2026-02-28"), "2026-02-28");
    for (const bad of ["2026-02-30", "2026-2-3", "x'; DROP", "", null]) {
      assert.equal(parseDay(bad), undefined);
    }
  });
});

describe("Preferences from cookies", () => {
  it("ignores unknown values", () => {
    const prefs = parsePrefs((name) => (name === "om_layout" ? "compact" : "<script>"));
    assert.deepEqual(prefs, {
      theme: "dark",
      layout: "compact",
      sort: "captured_desc",
      timeZone: "UTC",
    });
  });

  it("allows named time zones but not raw offsets", () => {
    assert.equal(parseTimeZone("Asia/Kolkata"), "Asia/Kolkata");
    assert.equal(parseTimeZone("+05:30"), "UTC");
    assert.equal(parseTimeZone("Mars/Olympus"), "UTC");
  });
});

describe("Upload checks", () => {
  const limits = { maxImageBytes: 100, maxVideoBytes: 1000 };

  it("recognises files whose type the browser left out", () => {
    assert.equal(mimeTypeOf({ name: "IMG_1.HEIC", type: "" }), "image/heic");
    assert.equal(mimeTypeOf({ name: "a.jpg", type: "image/jpeg" }), "image/jpeg");
  });

  it("explains why a file can't be uploaded", () => {
    const reason = (name: string, type: string, size: number) => rejectReason({ name, type, size }, limits);
    assert.equal(reason("a.jpg", "image/jpeg", 100), null);
    assert.equal(reason("a.mp4", "video/mp4", 1000), null);
    assert.match(reason("a.jpg", "image/jpeg", 101)!, /limit for photos/);
    assert.match(reason("a.jpg", "image/jpeg", 0)!, /empty/);
    assert.match(reason("a.pdf", "application/pdf", 10)!, /isn’t supported/);
  });
});

describe("Our Story", () => {
  const photo = (id: string, day: string) => ({ id, capturedAt: day }) as MediaItem;
  const mark = (id: string, date: string) => ({ id, date }) as SpecialDateItem;
  const dayOf = (m: MediaItem) => m.capturedAt!;

  it("weaves special dates between photo days, newest first", () => {
    const story = buildStory(
      [photo("a", "2026-05-02"), photo("b", "2026-05-02"), photo("c", "2026-04-01")],
      [mark("x", "2026-04-20"), mark("y", "2026-05-02"), mark("z", "2020-01-01")],
      { dayOf, hasMore: false }
    );
    assert.deepEqual(
      story.map((d) => [d.day, d.items.length, d.specialDates.length]),
      [
        ["2026-05-02", 2, 1],
        ["2026-04-20", 0, 1],
        ["2026-04-01", 1, 0],
        ["2020-01-01", 0, 1],
      ]
    );
  });

  it("holds back dates older than the photos loaded so far", () => {
    const story = buildStory([photo("a", "2026-05-02")], [mark("z", "2020-01-01")], { dayOf, hasMore: true });
    assert.equal(story.length, 1);
  });
});

it("names devices and strips extensions for display", () => {
  assert.equal(
    describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605 Version/19 Mobile Safari/604"),
    "Safari on iPhone"
  );
  assert.equal(describeUserAgent(null), "Unknown device");
  assert.equal(displayName("Kyoto 1.2.jpeg"), "Kyoto 1.2");
});
