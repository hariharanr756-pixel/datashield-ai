/**
 * Deterministic Mulberry32 pseudo-random number generator.
 * Ensures full reproducibility for poisoning simulations, stratified splits,
 * Isolation Forest trees, and 3D coordinate projections.
 */
export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(minInclusive: number, maxExclusive: number): number {
    if (maxExclusive <= minInclusive) return minInclusive;
    return minInclusive + Math.floor(this.next() * (maxExclusive - minInclusive));
  }

  shuffle<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  sampleIndices(total: number, count: number): number[] {
    const clamped = Math.max(0, Math.min(total, count));
    const all = Array.from({ length: total }, (_, idx) => idx);
    return this.shuffle(all).slice(0, clamped);
  }
}
