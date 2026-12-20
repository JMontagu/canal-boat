// QA judge: reviews a playthrough (qa-out/head) with Claude, against the specs and, when present,
// a baseline playthrough of the base branch (qa-out/base), and writes QA notes for review.
//
//   node qa/judge.ts
//
// Environment:
//   ANTHROPIC_API_KEY  or an `ant auth login` profile. Without credentials, the notes cover only
//                      the automated checks.
//   QA_BASE_REF        git ref of the base branch, to include the diff under review.
//   QA_ARTIFACT_URL    link to the uploaded screenshots, shown in the notes.
//   QA_SKIP_JUDGE      set to write notes from the automated checks only, without calling Claude.
// Output: qa-out/qa-notes.md and qa-out/qa-findings.json.

import Anthropic from '@anthropic-ai/sdk';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { RunRecord, StepRecord } from './types.ts';

const MODEL = 'claude-opus-5-5';
const OUT = 'qa-out';
const GAME_PATHS = ['src', 'index.html', 'vite.config.ts', 'package.json', 'tsconfig.json'];

type Finding = {
  kind: 'failure' | 'regression' | 'improvement';
  severity: 'high' | 'medium' | 'low';
  title: string;
  steps: number[];
  evidence: string;
  suggestion: string;
};
type StepNote = { step: number; asExpected: boolean; note: string };
type Review = {
  verdict: 'looks good' | 'needs attention' | 'broken';
  summary: string;
  findings: Finding[];
  stepNotes: StepNote[];
};

const reviewSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'summary', 'findings', 'stepNotes'],
  properties: {
    verdict: { type: 'string', enum: ['looks good', 'needs attention', 'broken'] },
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'severity', 'title', 'steps', 'evidence', 'suggestion'],
        properties: {
          kind: { type: 'string', enum: ['failure', 'regression', 'improvement'] },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          title: { type: 'string' },
          steps: { type: 'array', items: { type: 'integer' } },
          evidence: { type: 'string' },
          suggestion: { type: 'string' },
        },
      },
    },
    stepNotes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['step', 'asExpected', 'note'],
        properties: {
          step: { type: 'integer' },
          asExpected: { type: 'boolean' },
          note: { type: 'string' },
        },
      },
    },
  },
};

const INSTRUCTIONS = `You are the QA tester for Canal Boat, a desktop 3D canal-building sandbox, reviewing a change before it is merged.

A script has played map seed 7 from a fresh map to a docked boat. For each step you get the screenshot taken just before the action, the action, what a player should see once it is done (judge that on the next step's screenshot, or the final one), the game state before and after, the automated checks and any console errors. When a baseline run of the base branch is included, each step shows the baseline screenshot beside this change's, taken at the same point by the same script.

Report three kinds of finding:
- failure: something in this run that does not work, or that contradicts the specs below, whether or not this change caused it.
- regression: something that is worse than in the baseline run, or that the diff plausibly broke.
- improvement: a concrete change that would make the game look, read or play better for a player. Keep to the few that are worth a developer's time.

Ground every finding in evidence you can point to: a screenshot (say which step and where in the frame), a state value, a failed check or an error. If a screenshot cannot show whether an expectation held, say so in that step's note instead of guessing. An empty findings list is a good result when nothing is wrong.

Some differences are noise, not regressions: the run uses software rendering (SwiftShader) headless, so the frame-rate counter is low; animations (falling trees, walking people, water ripples, sparkles) are caught at slightly different moments between runs; and audio cannot be judged.

Severity: high means a player cannot finish the run or something is visibly broken; medium means clearly wrong or worse, but the game still plays; low means minor or cosmetic.

The summary is two or three plain sentences for the author of the change. In each step note, say in a sentence whether the expectation held and what you saw.`;

function readRun(dir: string): RunRecord | null {
  const file = path.join(OUT, dir, 'run.json');
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as RunRecord) : null;
}

function specsText(): string {
  const files = [
    'README.md',
    'specs/README.md',
    'specs/game-spec-v0.1.md',
    ...fs
      .readdirSync('specs/systems')
      .sort()
      .map((f) => `specs/systems/${f}`),
    ...fs
      .readdirSync('specs/builds')
      .sort()
      .map((f) => `specs/builds/${f}`),
  ];
  return files
    .filter((f) => f.endsWith('.md') && fs.existsSync(f))
    .map((f) => `<file path="${f}">\n${fs.readFileSync(f, 'utf8')}\n</file>`)
    .join('\n\n');
}

function diffText(): string | null {
  const base = process.env.QA_BASE_REF;
  if (!base) return null;
  const git = (...args: string[]) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const range = `${base}...HEAD`;
  const stat = git('diff', '--stat', range, '--', ...GAME_PATHS);
  const diff = git('diff', range, '--', ...GAME_PATHS);
  return `${stat}\n${diff}`;
}

const image = (run: string, file: string): Anthropic.Beta.BetaImageBlockParam => ({
  type: 'image',
  source: {
    type: 'base64',
    media_type: 'image/jpeg',
    data: fs.readFileSync(path.join(OUT, run, file)).toString('base64'),
  },
});

const stepText = (s: StepRecord) =>
  JSON.stringify({
    action: s.action,
    expect: s.expect,
    stateBefore: s.stateBefore,
    stateAfter: s.stateAfter,
    checks: s.checks,
    errors: s.errors,
  });

function buildContent(head: RunRecord, base: RunRecord | null, diff: string | null) {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  const text = (t: string) => content.push({ type: 'text', text: t });

  text(
    diff === null
      ? 'No diff is available for this run.'
      : diff.trim() === ''
        ? 'The diff under review changes none of the game files.'
        : `<diff>\n${diff}\n</diff>`,
  );
  text(
    `This change: commit ${head.commit}, ${head.steps.length} steps.` +
      (base
        ? ` Baseline: base branch commit ${base.commit}.`
        : ' No baseline run is available, so judge regressions from the diff and specs only.') +
      (head.loadErrors.length ? `\nErrors while loading: ${JSON.stringify(head.loadErrors)}` : ''),
  );

  for (const s of head.steps) {
    text(`## Step ${s.index}: ${s.title}\n${stepText(s)}`);
    const b = base?.steps.find((x) => x.id === s.id);
    if (b) {
      text(`Baseline, before step ${s.index}:`);
      content.push(image('base', b.screenshot));
      if (b.checks.some((c) => !c.ok) || b.errors.length) {
        text(
          `Baseline checks and errors: ${JSON.stringify({ checks: b.checks, errors: b.errors })}`,
        );
      }
    }
    text(`This change, before step ${s.index}:`);
    content.push(image('head', s.screenshot));
  }

  text(`## After the last step\nFinal state: ${JSON.stringify(head.finalState)}`);
  if (base?.finalScreenshot) {
    text('Baseline, final:');
    content.push(image('base', base.finalScreenshot));
  }
  text('This change, final:');
  content.push(image('head', head.finalScreenshot));
  text('Review this run and return your findings.');
  return content;
}

async function review(head: RunRecord, base: RunRecord | null) {
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 64000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: reviewSchema },
    },
    system: `${INSTRUCTIONS}\n\n<specs>\n${specsText()}\n</specs>`,
    messages: [{ role: 'user', content: buildContent(head, base, diffText()) }],
  });
  const message = await stream.finalMessage();
  if (message.stop_reason === 'refusal') {
    throw new Error(`The judge declined: ${JSON.stringify(message.stop_details)}`);
  }
  if (message.stop_reason === 'max_tokens') {
    throw new Error('The judge ran out of output tokens before finishing.');
  }
  const json = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const u = message.usage;
  const cost = (u.input_tokens * 4 + u.output_tokens * 20) / 1e6;
  return {
    review: JSON.parse(json) as Review,
    usage: `${message.model}, ${u.input_tokens} input and ${u.output_tokens} output tokens, about $${cost.toFixed(2)}`,
  };
}

const KINDS: [Finding['kind'], string][] = [
  ['failure', 'Failures'],
  ['regression', 'Regressions'],
  ['improvement', 'Possible improvements'],
];
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

function notes(head: RunRecord, base: RunRecord | null, r: Review | null, footer: string): string {
  const failed = head.steps.flatMap((s) => s.checks.filter((c) => !c.ok));
  const errors = head.loadErrors.length + head.steps.reduce((n, s) => n + s.errors.length, 0);
  const out: string[] = ['<!-- canal-boat-qa -->', '## QA notes: seed 7 playthrough', ''];

  const verdict = r?.verdict ?? (failed.length || errors ? 'needs attention' : 'checks passed');
  out.push(
    `**Verdict: ${verdict}** · commit \`${head.commit}\`` +
      (base ? ` against base \`${base.commit}\`` : ', no baseline run') +
      ` · ${head.steps.length} steps · ${failed.length} failed checks · ${errors} console errors`,
    '',
  );
  if (r) out.push(r.summary, '');
  else out.push('_The judge did not run, so these notes cover only the automated checks._', '');

  if (r) {
    for (const [kind, heading] of KINDS) {
      const list = r.findings
        .filter((f) => f.kind === kind)
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
      if (!list.length) continue;
      out.push(`### ${heading}`, '');
      for (const f of list) {
        const where = f.steps.length ? ` (step ${f.steps.join(', ')})` : '';
        out.push(`- **${f.title}**: ${f.severity}${where}`);
        out.push(`  - Evidence: ${f.evidence}`);
        if (f.suggestion) out.push(`  - Suggestion: ${f.suggestion}`);
      }
      out.push('');
    }
    if (!r.findings.length) out.push('No findings.', '');
  }

  out.push('<details><summary>Step by step</summary>', '');
  out.push('| # | Step | Action | Checks | Judge |', '|---|---|---|---|---|');
  for (const s of head.steps) {
    const bad = s.checks.filter((c) => !c.ok);
    const checks = bad.length
      ? `❌ ${bad.map((c) => `${c.name} (${c.detail})`).join('; ')}`
      : s.checks.length
        ? '✅'
        : '-';
    const errs = s.errors.length ? ` ⚠️ ${s.errors.length} errors` : '';
    const note = r?.stepNotes.find((n) => n.step === s.index);
    const judged = note ? `${note.asExpected ? '✅' : '❌'} ${note.note}` : '';
    out.push(
      `| ${s.index} | ${cell(s.title)} | ${cell(s.action)} | ${cell(checks + errs)} | ${cell(judged)} |`,
    );
  }
  out.push('', '</details>', '');

  const allErrors = [
    ...head.loadErrors.map((e) => `load: ${e}`),
    ...head.steps.flatMap((s) => s.errors.map((e) => `step ${s.index}: ${e}`)),
  ];
  if (allErrors.length) {
    out.push('<details><summary>Console errors</summary>', '', '```');
    out.push(...allErrors, '```', '', '</details>', '');
  }
  out.push(`<sub>${footer}</sub>`, '');
  return out.join('\n');
}

const head = readRun('head');
if (!head) {
  console.error(`No ${OUT}/head/run.json: run the playthrough first (npm run qa:play).`);
  process.exit(1);
}
const base = readRun('base');

let result: { review: Review; usage: string } | null = null;
let footer: string;
if (process.env.QA_SKIP_JUDGE) {
  footer = 'Judge skipped: no ANTHROPIC_API_KEY secret is set for this repository.';
} else {
  try {
    result = await review(head, base);
    footer = `Judged by ${result.usage}. These are an AI tester's notes: check them against the screenshots before acting.`;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      footer = 'Judge skipped: the Anthropic credentials were rejected.';
    } else if (e instanceof Anthropic.RateLimitError) {
      footer = 'Judge skipped: rate limited by the Anthropic API.';
    } else if (e instanceof Anthropic.APIError) {
      footer = `Judge failed: API error ${e.status}: ${e.message}`;
    } else {
      footer = `Judge failed: ${(e as Error).message}`;
    }
    process.exitCode = 1;
    console.error(footer);
  }
}
const link = process.env.QA_ARTIFACT_URL;
if (link) footer += ` [Screenshots](${link}).`;

fs.writeFileSync(path.join(OUT, 'qa-notes.md'), notes(head, base, result?.review ?? null, footer));
fs.writeFileSync(
  path.join(OUT, 'qa-findings.json'),
  JSON.stringify(result?.review ?? null, null, 2),
);
console.log(`Wrote ${OUT}/qa-notes.md`);
