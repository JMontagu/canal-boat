import type * as THREE from 'three';
import { measureAll, playFor, type Gauge, type ViewResult } from './measure';
import { measureParts, partsText, PartTimer, type Timed } from './parts';
import { COLUMNS, row, slowPace, type Report } from './report';
import type { BenchRequest } from './request';
import { HeldView, VIEW_NAMES, VIEW_TITLES, type Stage, type ViewName } from './views';

/** How long the warm run plays before measuring again, in seconds. */
const WARM_SECONDS = 600;
/** Frames a view held still is moved on by before it stops. */
const HOLD_FRAMES = 20;

declare global {
  interface Window {
    /** What the bench has done so far, for the scripts that drive it (`qa/bench.ts`). */
    __bench?: {
      held: string | null;
      reports: Report[];
      parts: string | null;
      error: string | null;
    };
  }
}

const STYLE = `
.undo-button, #hint, #fps, #banner { display: none !important; }
#bench { position: fixed; inset: 0; z-index: 50; overflow: auto; touch-action: auto;
  font: 13px/1.4 system-ui, -apple-system, sans-serif; color: #2b2015; }
#bench .card { margin: 12px; padding: 10px 12px; background: #f1e4c2; border-radius: 4px; }
#bench h2 { margin: 0 0 4px; font-size: 15px; }
#bench p { margin: 4px 0; }
#bench table { border-collapse: collapse; font-size: 11px; font-variant-numeric: tabular-nums; }
#bench th, #bench td { padding: 3px 5px; text-align: right; border-top: 1px solid #c9b78a; }
#bench th:first-child, #bench td:first-child { text-align: left; }
#bench pre { margin: 4px 0; font: 11px/1.35 ui-monospace, Menlo, monospace; white-space: pre-wrap;
  -webkit-user-select: text; user-select: text; }
#bench button { font: inherit; padding: 8px 12px; margin: 6px 6px 0 0; }
`;

/** The page the figures show on. It covers the game, so nothing the player does reaches it. */
class BenchPage {
  private readonly el = document.createElement('div');
  private readonly status = document.createElement('p');

  constructor() {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.append(style);
    this.el.id = 'bench';
    document.body.append(this.el);
    window.addEventListener('keydown', (e) => e.stopImmediatePropagation(), true);
  }

  private card(...children: HTMLElement[]): void {
    const card = document.createElement('div');
    card.className = 'card';
    card.append(...children);
    this.el.append(card);
  }

  /** Clear the page but for one line saying what is going on. */
  say(text: string): void {
    if (!this.status.isConnected) {
      this.el.replaceChildren();
      this.card(this.status);
    }
    this.status.textContent = text;
  }

  show(reports: readonly Report[], again: () => void, warm: () => void): void {
    this.el.replaceChildren();
    for (const r of reports) {
      const title = element('h2', [r.when, r.label].filter(Boolean).join(', '));
      const table = document.createElement('table');
      table.append(cells('th', COLUMNS), ...r.views.map((v) => cells('td', row(v))));
      const notes = [element('p', `${r.device}. ${r.screen}.`)];
      if (slowPace(r.views))
        notes.push(element('p', 'The screen ran at half pace. Is Low Power Mode on?'));
      this.card(title, table, ...notes);
    }
    this.card(
      element(
        'p',
        'On time: frames within 20 ms of the one before, in play. Typical, slowest and CPU: ' +
          'milliseconds a frame takes when it does not wait for the screen.',
      ),
      button('Measure again', again),
      button('Play ten minutes, then measure', warm),
      element('p', 'Before the ten minutes, set Auto-Lock to Never and unplug the phone.'),
    );
  }

  showText(title: string, text: string): void {
    this.el.replaceChildren();
    this.card(element('h2', title), element('pre', text));
  }

  /** Add a line under what the page shows. */
  note(text: string): void {
    this.card(element('p', text));
  }

  clear(): void {
    this.el.replaceChildren();
  }
}

function element(tag: string, text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function cells(tag: 'td' | 'th', texts: readonly string[]): HTMLElement {
  const tr = document.createElement('tr');
  tr.append(...texts.map((t) => element(tag, t)));
  return tr;
}

function button(text: string, onClick: () => void): HTMLElement {
  const b = element('button', text);
  b.addEventListener('click', onClick);
  return b;
}

/** A seeded `Math.random`, so the dust flies the same way in every run. */
function seededRandom(): () => number {
  let s = 1;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

function gaugeOf(renderer: THREE.WebGLRenderer): Gauge {
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  return {
    // Reading a pixel back is the one sure way to wait for the graphics chip in every browser.
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel),
    counts: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    }),
  };
}

/** The calls to the graphics chip, by what they are for. Many also wait for it. */
function graphicsCalls(gl: object): Timed[] {
  const kinds: Record<string, string[]> = {
    'send buffers': ['bufferData', 'bufferSubData'],
    'send textures': ['texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap'],
    'make shaders': ['compileShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog'],
    'draw calls': ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'],
  };
  return Object.entries(kinds).flatMap(([name, keys]) =>
    keys.map((key) => ({ name, on: gl, key })),
  );
}

function deviceName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

function screenName(renderer: THREE.WebGLRenderer): string {
  const { innerWidth: w, innerHeight: h } = window;
  const way = h > w ? 'upright' : 'sideways';
  return `${w} x ${h} at ${renderer.getPixelRatio()}, ${way}`;
}

/**
 * Measure the frame time of the six views, or hold one of them still, in place of the game. It
 * drives the game itself, by the same steps every time, so each run draws the same frames.
 */
export async function runBench(
  request: BenchRequest,
  stage: Stage,
  renderer: THREE.WebGLRenderer,
  parts: () => Timed[],
): Promise<void> {
  const page = new BenchPage();
  const state = {
    held: null as string | null,
    reports: [] as Report[],
    parts: null as string | null,
    error: null as string | null,
  };
  window.__bench = state;
  Math.random = seededRandom();
  const gauge = gaugeOf(renderer);

  const send = async (result: object): Promise<void> => {
    if (!request.send) return;
    const sent = await fetch('/bench-result', { method: 'POST', body: JSON.stringify(result) })
      .then((r) => r.ok)
      .catch(() => false);
    page.note(sent ? 'Sent to the computer.' : 'Could not be sent: copy it by hand.');
  };
  const split = async (view: ViewName): Promise<void> => {
    const timer = new PartTimer();
    timer.watch([...parts(), ...graphicsCalls(renderer.getContext())]);
    const report = await measureParts(stage, view, request.frames, timer, gauge.finish, (pass) => {
      page.say(`Timing the parts of ${VIEW_TITLES[view]}: pass ${pass + 1}`);
      return new Promise((r) => setTimeout(r, 0));
    });
    const text = [deviceName(renderer), screenName(renderer), '', partsText(report)].join('\n');
    state.parts = text;
    page.showText(['Parts', request.label].filter(Boolean).join(', '), text);
    await send({ parts: text });
  };

  const measure = async (when: string): Promise<void> => {
    const views: ViewResult[] = await measureAll(stage, request.frames, gauge, (name, i) =>
      page.say(`Measuring ${i + 1} of ${VIEW_NAMES.length}: ${VIEW_TITLES[name]}`),
    );
    state.reports.push({
      label: request.label,
      when,
      device: deviceName(renderer),
      screen: screenName(renderer),
      views,
    });
    page.show(
      state.reports,
      () => void guard(() => measure('Again')),
      () => void guard(warm),
    );
    await send(state.reports.at(-1) as Report);
  };
  const warm = async (): Promise<void> => {
    // Only pages served over HTTPS may keep the screen awake; elsewhere it is up to the phone.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    await playFor(stage, WARM_SECONDS, (left) =>
      page.say(`Playing until the phone is warm: ${Math.ceil(left / 60)} min left`),
    );
    await measure('Warm');
    await lock?.release();
  };
  const guard = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work();
    } catch (e) {
      state.error = e instanceof Error ? e.message : String(e);
      page.say(`Stopped: ${state.error}`);
    }
  };

  await guard(async () => {
    // The game draws the untouched map before anyone digs, and so does the bench.
    stage.frame(0);
    if (request.parts) return split(request.parts);
    if (!request.hold) return measure('Cool');
    page.clear();
    const view = new HeldView(stage, request.hold);
    view.rewind(HOLD_FRAMES, false);
    view.frame();
    state.held = request.hold;
  });
}
