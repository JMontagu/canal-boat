// QA judge (optional): reviews a playthrough (qa-out/head) with Claude, against the specs and,
// when present, a baseline playthrough of an earlier commit (qa-out/base). It writes findings to
// qa-out/qa-findings.json, which report.ts folds into the QA report.
//
//   npm run qa:judge               through the Anthropic API (billed to a Console account)
//   npm run qa:judge:claude-code   through Claude Code, on your Claude plan's usage (local only)
//
// Environment:
//   QA_MODEL           claude-haiku-5-5 (default), claude-sonnet-5-5 or claude-opus-5-5.
//   QA_JUDGE_BACKEND   api (default) or claude-code.
//   QA_BASE_REF        git ref of the baseline commit, to include the diff since it.
//   ANTHROPIC_API_KEY  or an `ant auth login` profile, for the api backend. The claude-code
//                      backend uses Claude Code's own sign-in and never sees these.

import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Judgement, Review, RunRecord, StepRecord } from './types.ts';

const MODEL = process.env.QA_MODEL || 'claude-haiku-5-5';
const BACKEND = process.env.QA_JUDGE_BACKEND || 'api';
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

const INSTRUCTIONS = `You are the QA tester for Navigation, a desktop 3D canal-building sandbox, reviewing recent changes to the game.

A script has played map seed 7 from a fresh map to a docked boat. For each step you get the screenshot taken just before the action, the action, what a player should see once it is done (judge that on the next step's screenshot, or the final one), the game state before and after, the automated checks and any console errors. When a baseline run of an earlier commit is included (the last version that passed QA, or the base branch), each step shows the baseline screenshot beside the current one, taken at the same point by the same script.

Report three kinds of finding:
- failure: something in this run that does not work, or that contradicts the specs below, whether or not the recent changes caused it.
- regression: something that is worse than in the baseline run, or that the diff since the baseline plausibly broke.
- improvement: a concrete change that would make the game look, read or play better for a player. Keep to the few that are worth a developer's time.

Ground every finding in evidence you can point to: a screenshot (say which step and where in the frame), a state value, a failed check or an error. If a screenshot cannot show whether an expectation held, say so in that step's note instead of guessing. An empty findings list is a good result when nothing is wrong.

Some differences are noise, not regressions: the run uses software rendering (SwiftShader) headless, so the frame-rate counter is low; animations (falling trees, walking people, water ripples, sparkles) are caught at slightly different moments between runs; and audio cannot be judged.

Severity: high means a player cannot finish the run or something is visibly broken; medium means clearly wrong or worse, but the game still plays; low means minor or cosmetic.

The summary is two or three plain sentences for the developer. In each step note, say in a sentence whether the expectation held and what you saw.`;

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

type Block = Anthropic.Beta.BetaTextBlockParam | Anthropic.Beta.BetaImageBlockParam;

/** A screenshot: inline for the API, or a file path for Claude Code to open with Read. */
const image = (run: string, file: string, inline: boolean): Block =>
  inline
    ? {
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/jpeg',
          data: fs.readFileSync(path.join(OUT, run, file)).toString('base64'),
        },
      }
    : { type: 'text', text: `[screenshot: ${path.resolve(OUT, run, file)}]` };

const stepText = (s: StepRecord) =>
  JSON.stringify({
    action: s.action,
    expect: s.expect,
    stateBefore: s.stateBefore,
    stateAfter: s.stateAfter,
    checks: s.checks,
    errors: s.errors,
  });

function buildContent(
  head: RunRecord,
  base: RunRecord | null,
  diff: string | null,
  inline: boolean,
) {
  const content: Block[] = [];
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
        ? ` Baseline: earlier commit ${base.commit}.`
        : ' No baseline run is available, so judge regressions from the diff and specs only.') +
      (head.skipped?.length
        ? ` Steps left out on purpose: ${head.skipped.map((s) => `${s.id} (${s.reason})`).join(', ')}.`
        : '') +
      (head.loadErrors.length ? `\nErrors while loading: ${JSON.stringify(head.loadErrors)}` : ''),
  );

  for (const s of head.steps) {
    text(`## Step ${s.index}: ${s.title}\n${stepText(s)}`);
    const b = base?.steps.find((x) => x.id === s.id);
    if (b) {
      text(`Baseline, before step ${s.index}:`);
      content.push(image('base', b.screenshot, inline));
      if (b.checks.some((c) => !c.ok) || b.errors.length) {
        text(
          `Baseline checks and errors: ${JSON.stringify({ checks: b.checks, errors: b.errors })}`,
        );
      }
    }
    text(`This change, before step ${s.index}:`);
    content.push(image('head', s.screenshot, inline));
  }

  text(`## After the last step\nFinal state: ${JSON.stringify(head.finalState)}`);
  if (base?.finalScreenshot) {
    text('Baseline, final:');
    content.push(image('base', base.finalScreenshot, inline));
  }
  text('This change, final:');
  content.push(image('head', head.finalScreenshot, inline));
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
    messages: [{ role: 'user', content: buildContent(head, base, diffText(), true) }],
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

/**
 * The same review through Claude Code (`claude -p`), so it runs on a Claude plan's usage instead
 * of API billing. Claude Code opens the screenshots with its Read tool and gets no other tools.
 */
function reviewWithClaudeCode(head: RunRecord, base: RunRecord | null): Judgement {
  if (process.env.CI) throw new Error('The claude-code backend is for local runs only.');
  const prompt =
    buildContent(head, base, diffText(), false)
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('\n\n') +
    '\n\nOpen every screenshot listed above with the Read tool before you judge the run.';
  // Strip API credentials so Claude Code uses its own sign-in (the Claude plan), not API billing.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  const result = spawnSync(
    'claude',
    [
      '-p',
      '--model',
      MODEL,
      '--output-format',
      'json',
      '--json-schema',
      JSON.stringify(reviewSchema),
      '--system-prompt',
      `${INSTRUCTIONS}\n\n<specs>\n${specsText()}\n</specs>`,
      '--tools',
      'Read',
      '--allowedTools',
      'Read',
      '--strict-mcp-config',
      '--no-session-persistence',
    ],
    { input: prompt, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60_000 },
  );
  if (result.error) {
    throw new Error(
      (result.error as NodeJS.ErrnoException).code === 'ENOENT'
        ? 'Claude Code (the `claude` command) is not installed.'
        : result.error.message,
    );
  }
  let out: {
    is_error?: boolean;
    result?: string;
    structured_output?: Review;
    modelUsage?: Record<
      string,
      {
        inputTokens?: number;
        outputTokens?: number;
        cacheReadInputTokens?: number;
        cacheCreationInputTokens?: number;
      }
    >;
  };
  try {
    out = JSON.parse(result.stdout);
  } catch {
    throw new Error(`Claude Code did not return JSON: ${(result.stderr || result.stdout).trim()}`);
  }
  if (out.is_error || !out.structured_output) {
    throw new Error(`Claude Code could not finish the review: ${out.result ?? result.stderr}`);
  }
  const usage = Object.values(out.modelUsage ?? {});
  return {
    review: out.structured_output,
    model: `${Object.keys(out.modelUsage ?? {})[0] ?? MODEL} via Claude Code`,
    // Claude Code caches most of the prompt, so count cached input too.
    inputTokens: usage.reduce(
      (n, u) =>
        n +
        (u.inputTokens ?? 0) +
        (u.cacheReadInputTokens ?? 0) +
        (u.cacheCreationInputTokens ?? 0),
      0,
    ),
    outputTokens: usage.reduce((n, u) => n + (u.outputTokens ?? 0), 0),
    // Counted against the Claude plan's usage limits, not billed per token.
    costUsd: 0,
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
  const j =
    BACKEND === 'claude-code'
      ? reviewWithClaudeCode(head, readRun('base'))
      : await review(head, readRun('base'));
  fs.writeFileSync(out, JSON.stringify(j, null, 2));
  console.log(
    `Judged by ${j.model}: ${j.review.findings.length} findings, ` +
      `${j.inputTokens} input and ${j.outputTokens} output tokens` +
      (BACKEND === 'claude-code' ? ', on your Claude plan.' : `, about $${j.costUsd.toFixed(2)}.`),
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
