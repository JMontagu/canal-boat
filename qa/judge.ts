// QA judge (optional): reviews a playthrough (qa-out/head) with Claude, against the specs and,
// when present, a baseline playthrough of the base branch (qa-out/base). It writes findings to
// qa-out/qa-findings.json, which report.ts folds into the QA report.
//
//   npm run qa:judge
//
// Environment:
//   ANTHROPIC_API_KEY  or an `ant auth login` profile.
//   QA_MODEL           claude-opus-5-5 (default), claude-sonnet-5-5 or claude-haiku-5-5.
//   QA_BASE_REF        git ref of the base branch, to include the diff under review.

import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Judgement, Review, RunRecord, StepRecord } from './types.ts';

const MODEL = process.env.QA_MODEL ?? 'claude-opus-5-5';
/** Dollars per million input and output tokens, for the cost line in the report. */
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};
const OUT = 'qa-out';
const GAME_PATHS = ['src', 'index.html', 'vite.config.ts', 'package.json', 'tsconfig.json'];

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

async function review(head: RunRecord, base: RunRecord | null): Promise<Judgement> {
  const client = new Anthropic();
  const params: BetaMessageStreamParams = {
    model: MODEL,
    max_tokens: 64000,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: reviewSchema },
    },
    system: `${INSTRUCTIONS}\n\n<specs>\n${specsText()}\n</specs>`,
    messages: [{ role: 'user', content: buildContent(head, base, diffText()) }],
  };
  // Opus and Sonnet can hand a declined request to a fallback model; Haiku has no fallback.
  if (!MODEL.startsWith('claude-haiku')) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }
  const message = await client.beta.messages.stream(params).finalMessage();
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
  const [pin, pout] = PRICES[message.model] ?? PRICES[MODEL] ?? [0, 0];
  return {
    review: JSON.parse(json) as Review,
    model: message.model,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    costUsd: (u.input_tokens * pin + u.output_tokens * pout) / 1e6,
  };
}

const head = readRun('head');
if (!head) {
  console.error(`No ${OUT}/head/run.json: run the playthrough first (npm run qa:play).`);
  process.exit(1);
}
const out = path.join(OUT, 'qa-findings.json');
fs.rmSync(out, { force: true });
try {
  const j = await review(head, readRun('base'));
  fs.writeFileSync(out, JSON.stringify(j, null, 2));
  console.log(
    `Judged by ${j.model}: ${j.review.findings.length} findings, ` +
      `${j.inputTokens} input and ${j.outputTokens} output tokens, about $${j.costUsd.toFixed(2)}.`,
  );
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) {
    console.error('Judge skipped: the Anthropic credentials were rejected.');
  } else if (e instanceof Anthropic.RateLimitError) {
    console.error('Judge skipped: rate limited by the Anthropic API.');
  } else if (e instanceof Anthropic.APIError) {
    console.error(`Judge failed: API error ${e.status}: ${e.message}`);
  } else {
    console.error(`Judge failed: ${(e as Error).message}`);
  }
  process.exitCode = 1;
}
