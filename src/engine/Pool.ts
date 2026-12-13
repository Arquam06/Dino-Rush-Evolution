export interface Poolable {
  active: boolean;
}

/**
 * Fixed-capacity object pool to minimize GC churn in the 60fps simulation loop.
 */
export class ObjectPool<T extends Poolable> {
  private readonly items: T[];

  constructor(factory: () => T, initialCapacity: number) {
    this.items = Array.from({ length: initialCapacity }, () => factory());
  }

  acquire(reset: (item: T) => void): T | null {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (!item.active) {
        item.active = true;
        reset(item);
        return item;
      }
    }
    return null;
  }

  release(item: T): void {
    item.active = false;
  }

  releaseAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }

  forEachActive(fn: (item: T, index: number) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.active) {
        fn(item, i);
      }
    }
  }

  getActive(): T[] {
    const out: T[] = [];
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) {
        out.push(this.items[i]);
      }
    }
    return out;
  }

  get countActive(): number {
    let count = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) count++;
    }
    return count;
  }
}
