// QA report: turns a playthrough (qa-out/head), the optional baseline (qa-out/base) and the
// optional AI judge's findings (qa-out/qa-findings.json) into a report for review.
//
//   npm run qa:report
//
// Output:
//   qa-out/report.html  self-contained report with every screenshot, to open in a browser
//   qa-out/report.md    short version for a pull request comment
// Environment:
//   QA_ARTIFACT_URL     link to the uploaded report, shown in report.md

import fs from 'node:fs';
import path from 'node:path';
import type { Finding, Judgement, RunRecord, StepRecord } from './types.ts';

const OUT = 'qa-out';

const readJson = <T>(file: string): T | null =>
  fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as T) : null;

const head = readJson<RunRecord>(path.join(OUT, 'head', 'run.json'));
if (!head) {
  console.error(`No ${OUT}/head/run.json: run the playthrough first (npm run qa:play).`);
  process.exit(1);
}
const base = readJson<RunRecord>(path.join(OUT, 'base', 'run.json'));
const judged = readJson<Judgement>(path.join(OUT, 'qa-findings.json'));
const review = judged?.review ?? null;

const failedChecks = head.steps.flatMap((s) =>
  s.checks.filter((c) => !c.ok).map((c) => ({ step: s, check: c })),
);
const allErrors = [
  ...head.loadErrors.map((e) => `While loading: ${e}`),
  ...head.steps.flatMap((s) => s.errors.map((e) => `Step ${s.index}: ${e}`)),
];
const totalChecks = head.steps.reduce((n, s) => n + s.checks.length, 0);
/** The playthrough was cut off (a timeout) before its last step: run.json has no final screenshot. */
const unfinished = !head.finalScreenshot;
const playthroughOk = failedChecks.length === 0 && allErrors.length === 0 && !unfinished;
const skipped = head.skipped ?? [];
const skippedNote = skipped.length
  ? `${skipped.length} steps skipped, so not checked: ${skipped.map((s) => `${s.index} ${s.id} (${s.reason})`).join(', ')}`
  : '';
const verdict = unfinished
  ? 'run stopped early'
  : (review?.verdict ?? (playthroughOk ? 'checks passed' : 'checks failed'));
const stoppedNote = unfinished
  ? `The playthrough stopped after step ${head.steps.length} without finishing, most likely a timeout. The step after it never completed.`
  : '';
const seconds = Math.round(head.steps.reduce((n, s) => n + s.ms, 0) / 1000);

const KINDS: [Finding['kind'], string][] = [
  ['failure', 'Failures'],
  ['regression', 'Regressions'],
  ['improvement', 'Possible improvements'],
];
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };
const byKind = (kind: Finding['kind']) =>
  (review?.findings ?? [])
    .filter((f) => f.kind === kind)
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
const judgeLine = judged
  ? `Reviewed by ${judged.model} (${judged.inputTokens.toLocaleString()} input, ` +
    `${judged.outputTokens.toLocaleString()} output tokens, ` +
    `${judged.model.endsWith('via Claude Code') ? 'on a Claude plan' : `about $${judged.costUsd.toFixed(2)}`}). ` +
    `AI findings: check them against the screenshots before acting.`
  : 'AI review not run. It is optional: `npm run qa:judge` (API) or `npm run qa:judge:claude-code` (your Claude plan) adds one.';

// ---- HTML ----

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const img = (run: string, file: string, alt: string) => {
  const p = path.join(OUT, run, file);
  if (!file || !fs.existsSync(p)) return '<div class="missing">No screenshot</div>';
  const data = fs.readFileSync(p).toString('base64');
  return `<img loading="lazy" alt="${esc(alt)}" src="data:image/jpeg;base64,${data}">`;
};

const figure = (run: string, file: string, caption: string) =>
  `<figure>${img(run, file, caption)}<figcaption>${esc(caption)}</figcaption></figure>`;

function stepHtml(s: StepRecord): string {
  const b = base?.steps.find((x) => x.id === s.id);
  const note = review?.stepNotes.find((n) => n.step === s.index);
  const bad = s.checks.some((c) => !c.ok) || s.errors.length > 0;
  const checks = s.checks.length
    ? `<ul class="checks">${s.checks
        .map(
          (c) =>
            `<li class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'} ${esc(c.name)}${
              c.detail ? ` <span class="detail">${esc(c.detail)}</span>` : ''
            }</li>`,
        )
        .join('')}</ul>`
    : '';
  const errors = s.errors.length
    ? `<ul class="errors">${s.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`
    : '';
  const judgeNote = note
    ? `<p class="judge ${note.asExpected ? 'ok' : 'bad'}"><strong>Reviewer:</strong> ${esc(note.note)}</p>`
    : '';
  const shots = b
    ? `<div class="pair">${figure('head', s.screenshot, `This change (${head!.commit})`)}${figure(
        'base',
        b.screenshot,
        `Base (${base!.commit})`,
      )}</div>`
    : figure('head', s.screenshot, `Before step ${s.index}`);
  return `<section class="step${bad ? ' flagged' : ''}" id="step-${s.index}">
  <h3><span class="n">${s.index}</span>${esc(s.title)}</h3>
  ${shots}
  <dl>
    <dt>Action</dt><dd>${esc(s.action)}</dd>
    <dt>Expected after</dt><dd>${esc(s.expect)}</dd>
  </dl>
  ${checks}${errors}${judgeNote}
</section>`;
}

function findingsHtml(): string {
  if (!review) return `<p class="muted">${esc(judgeLine)}</p>`;
  const parts = [`<p class="summary">${esc(review.summary)}</p>`];
  for (const [kind, heading] of KINDS) {
    const list = byKind(kind);
    if (!list.length) continue;
    parts.push(`<h3>${heading}</h3><ul class="findings">`);
    for (const f of list) {
      const steps = f.steps.map((n) => `<a href="#step-${n}">step ${n}</a>`).join(', ');
      parts.push(
        `<li><span class="sev ${f.severity}">${f.severity}</span> <strong>${esc(f.title)}</strong>${
          steps ? ` (${steps})` : ''
        }<p>${esc(f.evidence)}</p>${f.suggestion ? `<p class="suggest">${esc(f.suggestion)}</p>` : ''}</li>`,
      );
    }
    parts.push('</ul>');
  }
  if (!review.findings.length) parts.push('<p>No findings.</p>');
  parts.push(`<p class="muted">${esc(judgeLine)}</p>`);
  return parts.join('\n');
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>QA report: Navigation, seed ${head.seed}, ${esc(head.commit)}</title>
<style>
  :root { --ink: #2d2a24; --muted: #6f675a; --paper: #f7f2e7; --card: #fffdf8; --line: #e3d9c4;
    --ok: #2f7d4a; --bad: #b23b2e; --warn: #b7791f; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, Segoe UI, sans-serif; color: var(--ink);
    background: var(--paper); }
  main { max-width: 1180px; margin: 0 auto; padding: 32px 24px 64px; }
  h1 { font: 600 28px/1.2 Georgia, serif; margin: 0 0 4px; }
  h2 { font: 600 20px/1.3 Georgia, serif; margin: 40px 0 12px; }
  h3 { font-size: 16px; margin: 20px 0 8px; }
  .muted, .detail { color: var(--muted); }
  .meta { color: var(--muted); margin: 0 0 20px; }
  .stats { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0; }
  .stat { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 10px 14px; }
  .stat b { display: block; font-size: 20px; }
  .verdict { display: inline-block; padding: 4px 12px; border-radius: 999px; font-weight: 600;
    background: #e7f1ea; color: var(--ok); }
  .verdict.attention, .verdict.failed { background: #fbeee2; color: var(--warn); }
  .verdict.broken { background: #f8e3e0; color: var(--bad); }
  .summary { font-size: 16px; }
  .findings { list-style: none; padding: 0; }
  .findings li { background: var(--card); border: 1px solid var(--line); border-radius: 8px;
    padding: 10px 14px; margin: 8px 0; }
  .findings p { margin: 4px 0 0; }
  .suggest::before { content: 'Suggestion: '; font-weight: 600; }
  .sev { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; padding: 1px 6px;
    border-radius: 4px; background: #eee; }
  .sev.high { background: #f8e3e0; color: var(--bad); }
  .sev.medium { background: #fbeee2; color: var(--warn); }
  .step { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px;
    margin: 16px 0; }
  .step.flagged { border-color: var(--bad); }
  .step h3 { margin-top: 0; }
  .n { display: inline-block; min-width: 28px; margin-right: 8px; color: var(--muted); }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  figure { margin: 0; }
  figure img { width: 100%; border-radius: 6px; display: block; border: 1px solid var(--line); }
  figcaption { font-size: 13px; color: var(--muted); margin-top: 4px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px; margin: 12px 0; }
  dt { font-weight: 600; }
  dd { margin: 0; }
  .checks, .errors { list-style: none; padding: 0; margin: 8px 0; }
  .checks .ok { color: var(--ok); }
  .checks .bad, .errors li, .judge.bad { color: var(--bad); }
  .errors li { font-family: ui-monospace, monospace; font-size: 13px; }
  .judge { border-left: 3px solid var(--line); padding-left: 10px; }
  .judge.ok { color: var(--ink); }
  .stopped { background: #f8e3e0; color: var(--bad); border-radius: 8px; padding: 10px 14px; }
  .missing { padding: 40px; text-align: center; color: var(--muted); border: 1px dashed var(--line); }
  @media (max-width: 800px) { .pair { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<main>
  <h1>QA report: seed ${head.seed} playthrough</h1>
  <p class="meta">Commit ${esc(head.commit)}${base ? ` against base ${esc(base.commit)}` : ', no baseline run'} · ${esc(new Date(head.startedAt).toUTCString())}</p>
  <span class="verdict ${unfinished ? 'broken' : verdict.includes('attention') ? 'attention' : verdict.includes('fail') ? 'failed' : verdict}">${esc(verdict)}</span>
  <div class="stats">
    <div class="stat"><b>${head.steps.length}</b>steps played</div>
    <div class="stat"><b>${totalChecks - failedChecks.length}/${totalChecks}</b>checks passed</div>
    <div class="stat"><b>${allErrors.length}</b>console errors</div>
    <div class="stat"><b>${review ? review.findings.length : '-'}</b>AI findings</div>
    <div class="stat"><b>${seconds}s</b>playing time</div>
  </div>
  ${stoppedNote ? `<p class="stopped">${esc(stoppedNote)}</p>` : ''}
  ${skippedNote ? `<p class="stopped">${esc(skippedNote)}</p>` : ''}
  ${
    failedChecks.length
      ? `<h2>Failed checks</h2><ul class="findings">${failedChecks
          .map(
            ({ step, check }) =>
              `<li><a href="#step-${step.index}">Step ${step.index}</a>: ${esc(check.name)} <span class="detail">${esc(check.detail)}</span></li>`,
          )
          .join('')}</ul>`
      : ''
  }
  <h2>Review</h2>
  ${findingsHtml()}
  <h2>Step by step</h2>
  <p class="muted">Each screenshot is taken just before the step's action. The result shows in the next step's screenshot.</p>
  ${head.steps.map(stepHtml).join('\n')}
  <section class="step" id="final">
    <h3><span class="n">✓</span>End of the run</h3>
    ${
      base?.finalScreenshot
        ? `<div class="pair">${figure('head', head.finalScreenshot, 'This change')}${figure('base', base.finalScreenshot, 'Base')}</div>`
        : figure('head', head.finalScreenshot, 'After the last step')
    }
  </section>
  ${
    allErrors.length
      ? `<h2>Console errors</h2><ul class="errors">${allErrors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`
      : ''
  }
</main>
</body>
</html>
`;

// ---- Markdown, for a pull request comment ----

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ');
const md: string[] = ['<!-- canal-boat-qa -->', `## QA report: seed ${head.seed} playthrough`, ''];
md.push(
  `**${verdict}** · commit \`${head.commit}\`` +
    (base ? ` against base \`${base.commit}\`` : ', no baseline run') +
    ` · ${head.steps.length} steps · ${totalChecks - failedChecks.length}/${totalChecks} checks passed` +
    ` · ${allErrors.length} console errors`,
  '',
);
if (stoppedNote) md.push(`> ⚠️ ${stoppedNote}`, '');
if (skippedNote) md.push(`> ⚠️ ${skippedNote}`, '');
if (failedChecks.length) {
  md.push('### Failed checks', '');
  for (const { step, check } of failedChecks) {
    md.push(`- Step ${step.index} (${step.title}): ${check.name} (${check.detail})`);
  }
  md.push('');
}
if (review) {
  md.push(review.summary, '');
  for (const [kind, heading] of KINDS) {
    const list = byKind(kind);
    if (!list.length) continue;
    md.push(`### ${heading}`, '');
    for (const f of list) {
      const where = f.steps.length ? ` (step ${f.steps.join(', ')})` : '';
      md.push(`- **${f.title}**: ${f.severity}${where}`, `  - Evidence: ${f.evidence}`);
      if (f.suggestion) md.push(`  - Suggestion: ${f.suggestion}`);
    }
    md.push('');
  }
  if (!review.findings.length) md.push('No AI findings.', '');
}
md.push('<details><summary>Step by step</summary>', '');
md.push('| # | Step | Action | Checks | Reviewer |', '|---|---|---|---|---|');
for (const s of head.steps) {
  const bad = s.checks.filter((c) => !c.ok);
  const checks = bad.length
    ? `❌ ${bad.map((c) => `${c.name} (${c.detail})`).join('; ')}`
    : s.checks.length
      ? '✅'
      : '-';
  const errs = s.errors.length ? ` ⚠️ ${s.errors.length} errors` : '';
  const note = review?.stepNotes.find((n) => n.step === s.index);
  md.push(
    `| ${s.index} | ${cell(s.title)} | ${cell(s.action)} | ${cell(checks + errs)} | ${
      note ? cell(`${note.asExpected ? '✅' : '❌'} ${note.note}`) : ''
    } |`,
  );
}
md.push('', '</details>', '');
if (allErrors.length) {
  md.push(
    '<details><summary>Console errors</summary>',
    '',
    '```',
    ...allErrors,
    '```',
    '',
    '</details>',
    '',
  );
}
const link = process.env.QA_ARTIFACT_URL;
md.push(
  `<sub>${judgeLine}${link ? ` [Full report with screenshots](${link}) (download, then open report.html).` : ''}</sub>`,
  '',
);

fs.writeFileSync(path.join(OUT, 'report.html'), html);
fs.writeFileSync(path.join(OUT, 'report.md'), md.join('\n'));
console.log(`Wrote ${OUT}/report.html and ${OUT}/report.md`);
