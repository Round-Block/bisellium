/**
 * packages/cli/src/fix-route.ts — W-546 (D-241 item 3, D-189): a main-thread subagent dispatch that fixes an opus after a
 * failed or revised review or handoff verdict cites the causal lead's recorded route. The guard (guard.ts) asks
 * `fixDispatchRefusal` at a main-thread PreToolUse `Agent` or `Task` call; deny-only and fail-open as the guard is (W-310):
 * a throw here lets the call run.
 *
 * A route is a file `~/.bisellium-evidence/<folder>/<seat>.route.md` (`isRoutePath`): its lines `opus:`, `phase:` and
 * `round:` are written by the dispatching script from its arguments, its fourth, `cause:`, is the seat's first line of
 * stdout, and the rest is the seat's route, which the dispatch's prompt carries verbatim. The main thread does not write one (guard.ts refuses a main-thread write whose
 * path `isRoutePath` holds).
 */
import { lstatSync, readdirSync, realpathSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { canonicalSella, productionMagister, readManifest, resolveSeat, sameSella, type Manifest } from "@bisellium/adapter-native";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";

type Dict = Record<string, unknown>;

/** W-546: the collegium that owns each cause class; `own` is the failed opus's own collegium, whichever it is. */
export const CAUSE_OWNER = {
  code: "own",
  spec: "own",
  test: "own",
  ci: "ops",
  runner: "ops",
  hook: "ops",
  sandbox: "ops",
  flow: "production",
} as const satisfies Record<string, "own" | "ops" | "production">;

/** W-546: the evidence root under the home, where a route lives one folder deep. */
const EVIDENCE_ROOT = ".bisellium-evidence";
/** W-546: a route file's name: a seat id, then `.route.md`. */
const ROUTE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.route\.md$/;
const ROUTE_SUFFIX = ".route.md";
/** W-546: the most bytes a route may hold. */
const ROUTE_MAX = 64 * 1024;
/** W-546: the most bytes of a verdict log the guard reads for its header. */
const HEADER_MAX = 4096;
/** W-546: a verdict log the fix rule reads: review and handoff only (a spec round's redraft is the spec signer's own). */
const VERDICT_LOG = /^(W-\d+)-(review|handoff)-(\d{1,9})\.log$/;
const FAILED = new Set(["failed", "revise"]);
/** W-546: an opus a prompt names: a line opening `Opus: W-<n>`, or a `.worktrees/W-<n>` path (not a side worktree). */
const OPUS_LINE = /^Opus:[ \t]*(W-\d+)(?![\w-])/gm; // one-sided: an opus id is ASCII (W- and digits); a non-ASCII letter right after one is a stated limit
const WORKTREE_PATH = /\.worktrees\/(W-\d+)(?![\w-])/g; // one-sided: an opus id is ASCII (W- and digits); a non-ASCII letter right after one is a stated limit
/** W-546: a route a prompt cites: a line `Route: <path>`. */
const ROUTE_LINE = /^Route:[ \t]*(\S+)[ \t]*$/gm;

/** W-546: whether `path` (absolute, resolved) is `<home>/.bisellium-evidence/<folder>/<name>.route.md`, one folder deep,
 *  read against the root as written and through its symlinks (as W-572's `notCollation` reads it). */
export function isRoutePath(path: string, home: string): boolean {
  const roots = [resolve(home, EVIDENCE_ROOT)];
  try {
    roots.push(realpathSync(roots[0]!));
  } catch {
    /* no root yet: the lexical one */
  }
  return roots.some((root) => {
    const rel = relative(root, path);
    const parts = rel.split(sep);
    return !isAbsolute(rel) && parts.length === 2 && parts[0] !== ".." && parts[0] !== "" && ROUTE_FILE.test(parts[1]!);
  });
}

/** The officina's path relative to `cwd`, when it lies under it ("" when it is `cwd`); undefined otherwise. */
function under(cwd: string, studio: string): string | undefined {
  const rel = relative(resolve(cwd), resolve(studio));
  return isAbsolute(rel) || rel.split(sep)[0] === ".." ? undefined : rel;
}

/** Whether a verdict log `ci/<name>` of the officina `root`, read through the shared contained reader, records a failed
 *  or revised outcome in its header (the lines before its first blank line, within its first `HEADER_MAX` bytes): the first
 *  word after `# outcome:` is one of `FAILED`. An unreadable log or one with no header is not. */
function failedLog(root: string, name: string): boolean {
  const file = readContainedRegularFile(root, "ci/" + name, "ci");
  if ("error" in file) return false;
  const header = file.bytes.subarray(0, HEADER_MAX).toString("utf8").split(/\r?\n\r?\n/)[0]!;
  const word = /^# outcome:[ \t]*(\S+)/m.exec(header)?.[1];
  return word !== undefined && FAILED.has(word);
}

/** W-546: the phases (review, handoff) whose highest round for `opus` failed, with that round. The logs are read in the
 *  officina's `ci/` and, when the officina lies under `cwd`, in the same place under `<cwd>/.worktrees/<opus>/` (where an
 *  in-flight opus keeps them on its branch); per phase the highest round of either wins, and a round in both is read from
 *  the worktree. */
export function failedPhases(studio: string, opus: string, cwd: string): { phase: "review" | "handoff"; round: number }[] {
  const roots = [studio];
  const rel = under(cwd, studio);
  if (rel !== undefined) roots.push(join(cwd, ".worktrees", opus, rel));
  const latest = new Map<"review" | "handoff", { round: number; root: string; name: string }>();
  for (const root of roots) {
    let names: string[];
    try {
      names = readdirSync(join(root, "ci"));
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.startsWith(`${opus}-`)) continue;
      const m = VERDICT_LOG.exec(name);
      if (!m || m[1] !== opus) continue;
      const phase = m[2] as "review" | "handoff";
      const round = Number(m[3]);
      const held = latest.get(phase);
      if (held === undefined || round >= held.round) latest.set(phase, { round, root, name });
    }
  }
  return [...latest].filter(([, at]) => failedLog(at.root, at.name)).map(([phase, at]) => ({ phase, round: at.round }));
}

/** The opus's collegium from its record's front matter, read in the officina, then in the opus's worktree. */
function collegiumOf(studio: string, opus: string, cwd: string): string | undefined {
  const rel = under(cwd, studio);
  for (const root of [studio, ...(rel === undefined ? [] : [join(cwd, ".worktrees", opus, rel)])]) {
    const file = readContainedRegularFile(root, "opera/" + opus + ".md", "opera");
    if ("error" in file) continue;
    const front = file.bytes.toString("utf8").split(/^---[ \t]*$/m)[1] ?? "";
    const id = /^collegium:[ \t]*["']?([A-Za-z0-9_-]+)["']?[ \t]*$/m.exec(front)?.[1];
    if (id !== undefined) return id;
  }
  return undefined;
}

/** Why the parsed roster is malformed, or undefined: every `sellae`, `collegia` and `spec_seats.collegia` entry is checked,
 *  wherever it sits, so a bad sibling after a valid decider row still refuses (W-546, fail closed). */
function rosterError(manifest: Manifest): string | undefined {
  const m = manifest as unknown;
  if (typeof m !== "object" || m === null || Array.isArray(m)) return "the manifest is not a mapping";
  const doc = m as { sellae?: unknown; collegia?: unknown; spec_seats?: unknown };
  const row = (x: unknown): boolean => typeof x === "object" && x !== null && !Array.isArray(x) && typeof (x as { id?: unknown }).id === "string";
  for (const key of ["sellae", "collegia"] as const) {
    const list = doc[key];
    if (!Array.isArray(list)) return `${key} is not a list`;
    const at = list.findIndex((x) => !row(x));
    if (at >= 0) return `${key} entry ${at} is not a row with an id`;
  }
  // W-704 (D-266 S4): a collegium declared twice is read as neither row (deciderOf would read the first)
  const ids = (doc.collegia as { id: string }[]).map((x) => x.id);
  const twice = ids.find((id, at) => ids.indexOf(id) !== at);
  if (twice !== undefined) return `collegia declares the ${twice} collegium ${ids.filter((id) => id === twice).length} times; exactly one row names the magister`;
  const seats = doc.spec_seats;
  if (typeof seats !== "object" || seats === null || Array.isArray(seats)) return "spec_seats is not a mapping";
  const c = (seats as { collegia?: unknown }).collegia;
  if (typeof c !== "object" || c === null || Array.isArray(c)) return "spec_seats.collegia is not a mapping";
  const bad = Object.entries(c).find(([, v]) => typeof v !== "object" || v === null || Array.isArray(v));
  if (bad !== undefined) return `spec_seats.collegia.${bad[0]} is not a mapping`;
  const noSigner = Object.entries(c).find(([, v]) => typeof (v as { signer?: unknown }).signer !== "string");
  if (noSigner !== undefined) return `spec_seats.collegia.${noSigner[0]}.signer is not a string`;
  const magisterless = (Array.isArray(doc.collegia) ? doc.collegia : []).find((x) => typeof (x as { magister?: unknown }).magister !== "string");
  if (magisterless !== undefined) return `collegia entry ${String((magisterless as { id?: unknown }).id)} has no string magister`;
  return undefined;
}

/** The accountable decider for a cause owned by collegium `c`: its magister, or its spec signer for a spec cause; where
 *  that is the producer, its spec signer (D-241: the producer never routes a fix). */
function deciderOf(manifest: Manifest, c: string, spec: boolean, producer: string): { seat: string; role: string } | undefined {
  const signer = (manifest as { spec_seats?: { collegia?: Record<string, { signer?: unknown } | undefined> } }).spec_seats?.collegia?.[c]?.signer;
  const magister = manifest.collegia?.find((x) => x.id === c)?.magister;
  const pick = spec ? signer : magister;
  if (isProducer(manifest, pick, producer) || (spec && typeof pick !== "string")) return typeof signer === "string" && !isProducer(manifest, signer, producer) ? { seat: signer, role: "spec signer" } : undefined;
  return typeof pick === "string" ? { seat: pick, role: spec ? "spec signer" : "magister" } : undefined;
}

/** W-704: whether `id` is the producer, read through `sella_aliases`: the seat `producer` names, or `producer`, the production
 *  magister as next resolves it (`productionMagister`). */
function isProducer(manifest: Manifest, id: unknown, producer: string): boolean {
  return typeof id === "string" && (sameSella(manifest, id, "producer") || sameSella(manifest, id, producer));
}

/** A route's declaration line `key: <value>`'s value, or undefined. */
const declared = (line: string | undefined, key: string): string | undefined => new RegExp(`^${key}:[ \\t]*(\\S+)[ \\t]*$`).exec(line ?? "")?.[1];

/** Text with each run of whitespace read as one space, trimmed. */
const folded = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Why the cited route at `written` does not hold for `opus`'s failed phases, or undefined when it holds. */
function routeProblem(
  prompt: string,
  written: string,
  opus: string,
  failed: { phase: string; round: number }[],
  collegium: string | undefined,
  studio: string,
  home: string,
): string | undefined {
  if (!written.startsWith("~/") && !isAbsolute(written)) return "not an absolute or ~/ path";
  const path = resolve(written.startsWith("~/") ? join(home, written.slice(2)) : written);
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st) return "no such file";
  if (st.isSymbolicLink()) return "a symlink";
  if (!st.isFile()) return "not a regular file";
  if (st.size > ROUTE_MAX) return `larger than ${ROUTE_MAX / 1024} KiB`;
  let real: string;
  let root: string;
  try {
    real = realpathSync(path);
    root = realpathSync(join(home, EVIDENCE_ROOT));
  } catch {
    return "unreadable";
  }
  if (!isRoutePath(real, home)) return `not ~/${EVIDENCE_ROOT}/<folder>/<seat>${ROUTE_SUFFIX}`;
  const [folder, file] = relative(root, real).split(sep);
  const read = folder !== undefined && file !== undefined ? readContainedRegularFile(root, `${folder}/${file}`, folder, ROUTE_MAX) : { error: "not under the evidence root's real path" };
  if ("error" in read) return `unreadable (${read.error})`;
  const lines = read.bytes.toString("utf8").split(/\r?\n/);
  const [o, phase, round, cause] = [declared(lines[0], "opus"), declared(lines[1], "phase"), declared(lines[2], "round"), declared(lines[3], "cause")];
  if (o === undefined || phase === undefined || round === undefined || cause === undefined) return "its first four lines are not opus:, phase:, round: and cause:";
  if (o !== opus) return `it routes ${o}, not ${opus}`;
  const at = failed.find((f) => f.phase === phase);
  if (at === undefined || round !== String(at.round)) return `it routes ${phase} round ${round}, not the failed ${failed.map((f) => `${f.phase} round ${f.round}`).join(" or ")}`;
  if (!Object.hasOwn(CAUSE_OWNER, cause)) return `its cause ${cause} is not one of ${Object.keys(CAUSE_OWNER).join(", ")}`;
  const owner: string | undefined = CAUSE_OWNER[cause as keyof typeof CAUSE_OWNER] === "own" ? collegium : CAUSE_OWNER[cause as keyof typeof CAUSE_OWNER];
  if (owner === undefined) return `${opus}'s collegium is unreadable, so a ${cause} cause has no known decider`;
  const seat = basename(real).slice(0, -ROUTE_SUFFIX.length);
  const manifest = readManifest(studio);
  const broken = rosterError(manifest);
  if (broken !== undefined) throw new Error(broken);
  // W-704 (D-243 item 5): the producer is the production magister by next's own resolution; one that does not resolve
  // refuses the route (fail closed), as next holds on it
  const producer = productionMagister(manifest);
  if ("error" in producer) throw new Error(producer.error);
  const resolved = resolveSeat(manifest, seat);
  if (resolved === undefined) return `its seat ${seat} is no sella of the studio`;
  if (isProducer(manifest, resolved.seat.id, producer.id)) return "it is the producer's, and the producer never routes a fix (D-241)";
  const decider = deciderOf(manifest, owner, cause === "spec", producer.id);
  if (decider === undefined) return `the ${owner} collegium names no decider for a ${cause} cause`;
  if (resolved.seat.id !== canonicalSella(manifest, decider.seat)) return `a ${cause} cause of ${opus} is routed by ${decider.seat} (the ${owner} collegium's ${decider.role}), not ${resolved.seat.id}`;
  const body = lines.slice(4);
  const carried = folded(prompt);
  if (carried.includes(folded(body.join("\n")))) return undefined;
  const lacking = body.find((l) => folded(l) !== "" && !carried.includes(folded(l)));
  return lacking === undefined ? "the prompt does not carry its text as one run" : `the prompt does not carry its text verbatim: it lacks ${JSON.stringify(folded(lacking))}`;
}

/** W-546: why the prompt's cited routes (`ROUTE_LINE`) do not route `opus`'s failed phases, or undefined when one does. */
export function routeRefusal(
  prompt: string,
  opus: string,
  failed: { phase: string; round: number }[],
  collegium: string | undefined,
  studio: string,
  home: string,
): string | undefined {
  const at = failed.map((f) => `${f.phase} round ${f.round}`).join(" and ");
  const refuse = (why: string): string =>
    `refused: this dispatch fixes ${opus}, whose latest ${at} failed (D-241, W-546): ${why}; a fix after a failed verdict cites the causal lead's route by a \`Route: ~/${EVIDENCE_ROOT}/<folder>/<seat>${ROUTE_SUFFIX}\` line and carries its text verbatim: ask the lead the cause names (the owning collegium's magister, or its spec signer for a spec cause; never the producer) by its dispatching script, then dispatch with its route`;
  const written = [...prompt.matchAll(ROUTE_LINE)].map((m) => m[1]!);
  if (written.length === 0) return refuse("it cites no route (no `Route: <path>` line)");
  const problems: string[] = [];
  for (const w of written) {
    let why: string | undefined;
    try {
      why = routeProblem(prompt, w, opus, failed, collegium, studio, home);
    } catch (e) {
      // Fail closed: a manifest shape the readers throw on (alias, roster or decider) is a refusal, never a permit.
      why = `unreadable manifest or route (${e instanceof Error ? e.message : String(e)})`;
    }
    if (why === undefined) return undefined;
    problems.push(`${w}: ${why}`);
  }
  return refuse(`no cited route holds (${problems.join("; ")})`);
}

/** W-546: the refusal of a main-thread `Agent` or `Task` dispatch (`args`, its tool input) that names an opus whose latest
 *  review or handoff round failed (`failedPhases`) and cites no route that holds for it (`routeRefusal`); undefined to let
 *  it run. A clerk or a ladder-runner runs; any other `subagent_type`, absent or unknown, is judged. */
export function fixDispatchRefusal(args: Dict, studio: string, cwd: string, home: string): string | undefined {
  const type = args["subagent_type"];
  if (type === "clerk" || type === "ladder-runner") return undefined;
  const prompt = typeof args["prompt"] === "string" ? args["prompt"] : "";
  const named = new Set([...prompt.matchAll(OPUS_LINE), ...prompt.matchAll(WORKTREE_PATH)].map((m) => m[1]!));
  for (const opus of named) {
    const failed = failedPhases(studio, opus, cwd);
    if (failed.length === 0) continue;
    const why = routeRefusal(prompt, opus, failed, collegiumOf(studio, opus, cwd), studio, home);
    if (why !== undefined) return why;
  }
  return undefined;
}
