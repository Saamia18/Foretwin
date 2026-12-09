/** Fixed-size ring buffer of numbers (NaN marks a gap). Charts read it directly, outside React. */
export class Ring {
  readonly data: Float64Array;
  private head = 0;
  private count = 0;

  constructor(readonly size: number) {
    this.data = new Float64Array(size);
  }

  push(v: number): void {
    this.data[this.head] = v;
    this.head = (this.head + 1) % this.size;
    this.count = Math.min(this.size, this.count + 1);
  }

  get length(): number {
    return this.count;
  }

  /** i = 0 is the oldest kept value. */
  at(i: number): number {
    const start = (this.head - this.count + this.size) % this.size;
    return this.data[(start + i) % this.size]!;
  }

  /** Most recent finite value, or NaN. */
  latest(): number {
    for (let i = this.count - 1; i >= 0; i--) {
      const v = this.at(i);
      if (Number.isFinite(v)) return v;
    }
    return NaN;
  }

  toArray(): number[] {
    return Array.from({ length: this.count }, (_, i) => this.at(i));
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }
}
