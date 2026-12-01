// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// your text to the commentator, who answers it out loud.
//
// Rules (specs/module-6/spec.md section 1): the energy tag first, at most 60
// words, both players named, the score only when update.showScore, changes
// before totals, wording that rotates with update.line, and no spoilers: only
// the "final" and "postgame" updates say who won.
import {
  ENERGY_TAGS,
  type LiveState,
  type LiveUpdate,
} from "@/lib/cast/events";
import type { Side, Standing } from "@/lib/cast/types";

/** The most words an update may have, counting the tag. */
const MAX_WORDS = 60;
/** We stop adding optional facts above this, to stay under the limit. */
const SOFT_WORDS = 52;

/** How a play line is introduced. Index = update.line % 3, so two lines in a row differ. */
const LEAD_INS: string[][] = [
  [""],
  ["Listen to this:", "Here we go:"],
  ["Meanwhile,", "Right now,"],
];

type Fact = { text: string; required?: boolean };

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const other = (side: Side): Side => (side === "red" ? "blue" : "red");
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function scoreSentence(state: LiveState): string {
  return `Score right now: ${state.red} ${state.score.red}, ${state.blue} ${state.score.blue}.`;
}

function record(s: Standing | null): string {
  return s
    ? `ranked number ${s.rank} at ${s.w}-${s.d}-${s.l} with ${plural(s.points, "point")}`
    : "with no record yet";
}

/** Who is ahead on the board, in words. */
function gapPhrase(gap: number, state: LiveState): string {
  if (gap === 0) return "dead even";
  return `${gap > 0 ? state.red : state.blue} up by ${Math.abs(gap)}`;
}

function moved(n: number): string {
  return n >= 0
    ? `added ${plural(n, "square")}`
    : `lost ${plural(-n, "square")}`;
}

/** The first words of the game. It changes with the line, so two starts in a row differ. */
function startSentence(line: number, red: string, blue: string): string {
  return line % 2 === 0
    ? `The game is on! ${red} and ${blue} are off.`
    : `And we are underway, ${red} against ${blue}!`;
}

/** The result in plain words. Only the final and the wrap-up may use it. */
function resultSentence(state: LiveState): string {
  const winner = state.result?.winner;
  const { score } = state;
  if (winner === "red" || winner === "blue") {
    const loser = other(winner);
    return `${state[winner]} wins ${score[winner]} to ${score[loser]} over ${state[loser]}.`;
  }
  if (winner === "draw") {
    return `${state.red} and ${state.blue} finish level, ${score.red} to ${score.blue}.`;
  }
  return `${state.red} ends with ${score.red}, ${state.blue} with ${score.blue}.`;
}

/** One fact about how the game went, for the wrap-up. */
function gameFact(state: LiveState): string {
  const { biggestSwing, leadChanges, longestLead } = state;
  if (biggestSwing && biggestSwing.amount > 0) {
    return `The biggest swing was ${plural(biggestSwing.amount, "square")} for ${state[biggestSwing.side]} against ${state[other(biggestSwing.side)]}.`;
  }
  if (leadChanges > 0) {
    return `${state.red} and ${state.blue} traded the lead ${plural(leadChanges, "time")}.`;
  }
  if (longestLead) {
    return `${state[longestLead.side]} held the longest lead, ${plural(longestLead.turns, "turn")}, against ${state[other(longestLead.side)]}.`;
  }
  return `${state.red} and ${state.blue} painted ${Math.round(state.painted)} percent of the board.`;
}

/** The facts of a stretch of play: the best first, a swing always required. */
function playFacts(update: LiveUpdate, state: LiveState): Fact[] {
  const { red, blue } = state;
  const facts: Fact[] = [];

  const last = update.leadChanges.at(-1);
  if (update.comeback) {
    const { side, behind } = update.comeback;
    facts.push({
      text: `${state[side]} was ${plural(behind, "square")} behind ${state[other(side)]} and now leads!`,
    });
  } else if (last) {
    const many = update.leadChanges.length;
    const took = `${state[last.side]} grabs the lead from ${state[other(last.side)]}`;
    facts.push({
      text:
        many > 1
          ? `${took}, after ${many} lead changes in this stretch.`
          : `${took}.`,
    });
  }

  if (update.swing) {
    const { side, amount } = update.swing;
    facts.push({
      required: true,
      text: `${state[side]} moves the gap by ${plural(amount, "square")} in a few turns against ${state[other(side)]}.`,
    });
  }

  const bigFlip = update.flipped >= 5;
  if (update.bombs > 0 || bigFlip) {
    const parts: string[] = [];
    if (update.bombs > 0) parts.push(`${plural(update.bombs, "bomb")} go off`);
    if (bigFlip) parts.push(`${plural(update.flipped, "square")} change color`);
    facts.push({ text: `Between ${red} and ${blue}, ${parts.join(" and ")}.` });
  }

  const gapNow = state.score.red - state.score.blue;
  const { gained } = update;
  if (Math.abs(gained.red) + Math.abs(gained.blue) > 0) {
    facts.push({
      text: `${red} ${moved(gained.red)}, ${blue} ${moved(gained.blue)}, and the gap went from ${gapPhrase(update.gapThen, state)} to ${gapPhrase(gapNow, state)}.`,
    });
  }
  return facts;
}

/** Stories from the running stats, for a stretch where nothing is new. */
function stories(state: LiveState): string[] {
  const { red, blue } = state;
  const out: string[] = [];
  if (state.stalled) {
    const s = state.stalled.side;
    out.push(
      `${state[s]} has not added a square in ${plural(state.stalled.turns, "turn")}, and ${state[other(s)]} keeps pushing.`,
    );
  }
  out.push(
    `Lately ${red} gained ${plural(state.momentum.red, "square")} and ${blue} gained ${plural(state.momentum.blue, "square")}.`,
  );
  if (state.longestLead) {
    const s = state.longestLead.side;
    out.push(
      `${state[s]} has held the longest lead so far, ${plural(state.longestLead.turns, "turn")}, against ${state[other(s)]}.`,
    );
  }
  if (state.biggestSwing && state.biggestSwing.amount > 0) {
    const s = state.biggestSwing.side;
    out.push(
      `${state[s]} made the biggest move so far, ${plural(state.biggestSwing.amount, "square")} at turn ${state.biggestSwing.turn}, against ${state[other(s)]}.`,
    );
  }
  if (state.leadChanges > 0) {
    out.push(
      `${red} and ${blue} have traded the lead ${plural(state.leadChanges, "time")}.`,
    );
  }
  out.push(
    `${red} and ${blue} have painted ${Math.round(state.painted)} percent of the open board.`,
  );
  out.push(
    `${red} and ${blue} have ${plural(Math.max(0, state.lastTurn - state.turn), "turn")} to go.`,
  );
  return out;
}

/** Join the tag, the facts and the tail. Drop optional facts (last first) until it is short. */
function assemble(tag: string, facts: Fact[], tail: string[] = []): string {
  const kept = [...facts];
  const build = () => [tag, ...kept.map((f) => f.text), ...tail].join(" ");
  while (wordCount(build()) > SOFT_WORDS) {
    let drop = -1;
    for (let k = kept.length - 1; k > 0; k--) {
      if (!kept[k].required) {
        drop = k;
        break;
      }
    }
    if (drop < 0) break;
    kept.splice(drop, 1);
  }
  return build();
}

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  const tag = ENERGY_TAGS[update.energy];
  const { red, blue } = state;
  const score = update.showScore ? [scoreSentence(state)] : [];
  let text: string;

  if (update.kind === "pregame") {
    text = [
      tag,
      `Tonight, ${red} takes red, ${record(state.stakes.red)}.`,
      `${blue} takes blue, ${record(state.stakes.blue)}.`,
    ].join(" ");
  } else if (update.kind === "start") {
    const swing = playFacts(update, state).filter((f) => f.required);
    text = assemble(
      tag,
      [
        { text: startSentence(update.line, red, blue), required: true },
        ...swing,
      ],
      score,
    );
  } else if (update.kind === "final") {
    const facts: Fact[] = [
      { text: `The game is over. ${resultSentence(state)}`, required: true },
      ...playFacts(update, state).filter((f) => f.required),
    ];
    if (state.leadChanges > 0) {
      facts.push({
        text: `The lead changed hands ${plural(state.leadChanges, "time")}.`,
      });
    }
    text = assemble(tag, facts);
  } else if (update.kind === "postgame") {
    text = [tag, `Wrap-up: ${resultSentence(state)}`, gameFact(state)].join(
      " ",
    );
  } else {
    const found = playFacts(update, state);
    const required = found.filter((f) => f.required);
    const best = found.find((f) => !f.required);
    const picked: Fact[] = best ? [best, ...required] : required;
    // Quiet stretch: a story from the running stats, rotating with the line.
    if (picked.length === 0) {
      const all = stories(state);
      picked.push({ text: all[update.line % all.length] });
    }
    const options = LEAD_INS[update.line % LEAD_INS.length];
    const lead =
      options[Math.floor(update.line / LEAD_INS.length) % options.length];
    if (lead) picked[0] = { ...picked[0], text: `${lead} ${picked[0].text}` };
    text = assemble(tag, picked, score);
  }

  // A hard stop: never more than 60 words, whatever the inputs.
  const all = text.split(/\s+/);
  return all.length > MAX_WORDS ? all.slice(0, MAX_WORDS).join(" ") : text;
}
