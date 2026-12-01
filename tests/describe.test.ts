// @vitest-environment node
// Tests of describeUpdate(): what the live commentator is told.
import { describe, expect, it } from "vitest";
import { describeUpdate } from "@/lib/cast/describe";
import {
  ENERGY_TAGS,
  type LiveUpdate,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
} from "@/lib/cast/events";
import { sampleGameData } from "@/lib/cast/game";
import type { Game, Standing } from "@/lib/cast/types";
import { fakeGame } from "./helpers/game";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const opening = (text: string) =>
  text
    .replace(/^\[[^\]]*\]\s*/, "")
    .split(/\s+/)
    .slice(0, 3)
    .join(" ");

const standing = (rank: number, w: number, d: number, l: number): Standing => ({
  rank,
  points: w * 3 + d,
  w,
  d,
  l,
});

/** A made-up game: red surges, then blue surges back, and blue wins. */
function surgeGame(): Game {
  let red = 5;
  let blue = 5;
  const scores: [number, number][] = [];
  for (let t = 0; t < 400; t++) {
    if (t > 0) {
      red += t >= 100 && t < 125 ? 3 : 1;
      blue += t >= 200 && t < 260 ? 3 : 1;
    }
    scores.push([red, blue]);
  }
  const game = fakeGame(scores, { winner: "blue", reason: "territory" });
  game.stakes = { red: standing(1, 14, 0, 1), blue: standing(2, 13, 0, 2) };
  return game;
}

/** Every update the app could send for `game`, in order, with its text. */
function allUpdates(game: Game, step = 25) {
  const last = game.turns.length - 1;
  const out: { update: LiveUpdate; text: string; i: number }[] = [];
  const push = (update: LiveUpdate, i: number) =>
    out.push({ update, text: describeUpdate(update, stateAt(game, i)), i });
  push(pregameUpdate(game), 0);
  push(summarizeSince(game, 0, 0, 2), 0);
  let line = 3;
  let from = 0;
  for (let to = step; to < last; to += step) {
    push(summarizeSince(game, from, to, line++), to);
    from = to;
  }
  push(summarizeSince(game, from, last, line++), last);
  push(postgameUpdate(game, line), last);
  return out;
}

describe("describeUpdate", () => {
  for (const [label, game] of [
    ["a made-up surge game", surgeGame()],
    ["the real sample game", sampleGameData()],
  ] as const) {
    describe(label, () => {
      const updates = allUpdates(game);

      it("starts every update with its energy tag", () => {
        for (const { update, text } of updates) {
          expect(text.startsWith(`${ENERGY_TAGS[update.energy]} `)).toBe(true);
        }
      });

      it("is short, plain text with no JSON and no other brackets", () => {
        for (const { text } of updates) {
          expect(words(text)).toBeLessThanOrEqual(60);
          expect(text.replace(/^\[[^\]]*\]/, "")).not.toMatch(/[{}[\]]/);
        }
      });

      it("names both players every time", () => {
        for (const { text } of updates) {
          expect(text).toContain(game.red);
          expect(text).toContain(game.blue);
        }
      });

      it("gives the score only when showScore is true", () => {
        for (const { update, text, i } of updates) {
          const { red, blue } = stateAt(game, i).score;
          if (update.showScore) {
            expect(text).toContain(String(red));
            expect(text).toContain(String(blue));
          } else {
            expect(text).not.toMatch(/\bscore\b/i);
          }
        }
      });

      it("gives the number of a swing", () => {
        for (const { update, text } of updates) {
          if (update.swing) expect(text).toContain(String(update.swing.amount));
        }
      });

      it("never says who won before the final", () => {
        for (const { update, text } of updates) {
          if (update.kind === "final" || update.kind === "postgame") continue;
          expect(text).not.toMatch(
            /\bwins?\b|\bwon\b|\bwinner\b|\bfinal\b|\bbeats?\b|\bover\b/i,
          );
        }
      });

      it("starts two lines in a row differently", () => {
        for (let k = 1; k < updates.length; k++) {
          expect(opening(updates[k].text)).not.toBe(
            opening(updates[k - 1].text),
          );
        }
      });

      it("never returns an empty update", () => {
        for (const { text } of updates) expect(text.length).toBeGreaterThan(20);
      });
    });
  }

  it("gives both records and ranks in the pre-game show", () => {
    const game = surgeGame();
    const text = describeUpdate(pregameUpdate(game), stateAt(game, 0));
    expect(text).toContain("14-0-1");
    expect(text).toContain("13-0-2");
    expect(text).toMatch(/red/i);
    expect(text).toMatch(/blue/i);
  });

  it("still works in the pre-game show when a record is unknown", () => {
    const game = surgeGame();
    game.stakes = { red: null, blue: null };
    const text = describeUpdate(pregameUpdate(game), stateAt(game, 0));
    expect(text).toContain("Ada");
    expect(text).toContain("Bo");
  });

  it("says a comeback with how far behind the side was", () => {
    const game = surgeGame();
    const update = summarizeSince(game, 130, 290, 5);
    expect(update.comeback).not.toBeNull();
    const text = describeUpdate(update, stateAt(game, 290));
    expect(text).toContain(String(update.comeback!.behind));
    expect(text).toMatch(/behind/);
  });

  it("names the winner and says the game is over in the final", () => {
    const game = surgeGame();
    const last = game.turns.length - 1;
    const text = describeUpdate(
      summarizeSince(game, 380, last, 9),
      stateAt(game, last),
    );
    expect(text).toMatch(/\bover\b/);
    expect(text).toMatch(/Bo wins/);
  });

  it("says a draw in the final when nobody won", () => {
    const game = surgeGame();
    game.result = { winner: "draw", reason: null, territory: null };
    const last = game.turns.length - 1;
    const text = describeUpdate(
      summarizeSince(game, 380, last, 9),
      stateAt(game, last),
    );
    expect(text).toMatch(/draw|level|tied/i);
  });

  it("wraps up with the result and one fact about the game", () => {
    const game = surgeGame();
    const last = game.turns.length - 1;
    const text = describeUpdate(postgameUpdate(game, 12), stateAt(game, last));
    expect(text).toMatch(/Bo/);
    expect(text).toMatch(/\bwins?\b|\bwon\b|\btook\b/i);
    expect(words(text)).toBeLessThanOrEqual(60);
  });

  it("tells a story from the running stats when nothing new happens", () => {
    const game = fakeGame(
      Array.from({ length: 200 }, (_, i) => [20 + i, 20 + i]),
    );
    const seen = new Set<string>();
    for (let line = 3; line < 12; line++) {
      const text = describeUpdate(
        summarizeSince(game, 150, 150, line),
        stateAt(game, 150),
      );
      seen.add(text);
      expect(text).toContain("Ada");
      expect(text).toContain("Bo");
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it("does not look at anything but the update and the state", () => {
    const game = surgeGame();
    const state = stateAt(game, 150);
    const update = summarizeSince(game, 100, 150, 4);
    expect(describeUpdate(update, state)).toBe(describeUpdate(update, state));
  });
});
