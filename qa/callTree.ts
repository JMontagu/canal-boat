/** The parts of a V8 CPU profile (`node --cpu-prof`) read here. */
export interface CpuProfile {
  nodes: Array<{ id: number; callFrame: { functionName: string }; children?: number[] }>;
  samples: number[];
  /** Microseconds from each sample to the next. */
  timeDeltas: number[];
}

export interface Inside {
  /** Milliseconds spent in the function, and all it called. */
  ms: number;
  /** Shares of that, from 0 to 1, largest first: with what each called, and by itself alone. */
  total: Array<[string, number]>;
  self: Array<[string, number]>;
}

/** Where the time went inside every call to the function named `root`. */
export function inside(profile: CpuProfile, root: string): Inside {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const child of n.children ?? []) parent.set(child, n.id);
  const total = new Map<string, number>();
  const self = new Map<string, number>();
  let all = 0;
  const add = (to: Map<string, number>, name: string, ms: number): void =>
    void to.set(name, (to.get(name) ?? 0) + ms);
  profile.samples.forEach((sample, i) => {
    const ms = (profile.timeDeltas[i] ?? 0) / 1000;
    const path: string[] = [];
    let found = false;
    for (let id: number | undefined = sample; id !== undefined; id = parent.get(id)) {
      const name = nodes.get(id)?.callFrame.functionName || '(no name)';
      // To the outermost call, so that a function that calls itself counts once.
      path.push(name);
      if (name === root) found = true;
    }
    if (!found) return;
    const under = path.slice(0, path.lastIndexOf(root) + 1);
    all += ms;
    add(self, under[0] as string, ms);
    for (const name of new Set(under)) if (name !== root) add(total, name, ms);
  });
  const shares = (of: Map<string, number>): Array<[string, number]> =>
    [...of].map(([n, ms]): [string, number] => [n, ms / all]).sort((a, b) => b[1] - a[1]);
  return { ms: all, total: shares(total), self: shares(self) };
}
