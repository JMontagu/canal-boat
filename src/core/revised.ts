/**
 * Something that counts its own changes. `revision` goes up every time it changes, so whatever
 * draws or caches from it compares the revision it last saw, and redoes its work only on change.
 */
export interface Revised {
  readonly revision: number;
}

/** A list that only grows at the end or shrinks from the end, and counts its changes. */
export class RevisedList<T> implements Revised, Iterable<T> {
  private readonly list: T[] = [];
  private rev = 0;

  get revision(): number {
    return this.rev;
  }

  /** The items, oldest first. Change them only through `push` and `dropLast`. */
  get items(): readonly T[] {
    return this.list;
  }

  get length(): number {
    return this.list.length;
  }

  [Symbol.iterator](): Iterator<T> {
    return this.list[Symbol.iterator]();
  }

  push(...items: T[]): void {
    if (items.length === 0) return;
    this.list.push(...items);
    this.rev++;
  }

  /** Take the last `count` items off. */
  dropLast(count: number): void {
    const n = Math.max(0, this.list.length - count);
    if (n === this.list.length) return;
    this.list.length = n;
    this.rev++;
  }
}
