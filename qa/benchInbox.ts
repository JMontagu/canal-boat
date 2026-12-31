import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';

/** Larger than any result. */
const MOST_BYTES = 1_000_000;

/** The first name of the form `<stem>-<n><ext>` not yet taken in `dir`. */
function freeName(dir: string, stem: string, ext: string): string {
  for (let n = 1; ; n++) {
    const file = path.join(dir, `${stem}-${n}${ext}`);
    if (!fs.existsSync(file)) return file;
  }
}

/** Save what a phone sent: a report, or the parts of a view as text. Null if it is neither. */
export function saveResult(body: string, dir: string, label: string): string | null {
  let result: { parts?: unknown; views?: unknown } | null;
  try {
    result = JSON.parse(body) as typeof result;
  } catch {
    return null;
  }
  const parts = typeof result?.parts === 'string' ? result.parts : null;
  if (parts === null && !Array.isArray(result?.views)) return null;
  fs.mkdirSync(dir, { recursive: true });
  const file = freeName(dir, `${label}-phone`, parts === null ? '.json' : '.txt');
  fs.writeFileSync(file, `${parts ?? JSON.stringify(result, null, 2)}\n`);
  return file;
}

/** Takes in the results a phone sends to the server that gave it the page. */
export function inbox(dir: string, label: string): Plugin {
  const receive = (req: IncomingMessage, res: ServerResponse): void => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes <= MOST_BYTES) chunks.push(chunk);
    });
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const file = bytes <= MOST_BYTES ? saveResult(body, dir, label) : null;
      res.statusCode = file ? 204 : 400;
      res.end();
      if (file) console.log(`The phone's results are in ${path.relative('.', file)}`);
    });
  };
  return {
    name: 'bench-inbox',
    configurePreviewServer(server) {
      server.middlewares.use('/bench-result', (req, res, next) =>
        req.method === 'POST' ? receive(req, res) : next(),
      );
    },
  };
}
