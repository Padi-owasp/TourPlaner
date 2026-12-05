/** A binary min-heap of nodes keyed by distance. */
export class MinHeap {
  private readonly nodes: number[] = [];
  private readonly keys: number[] = [];

  /** Number of entries. */
  get size(): number {
    return this.nodes.length;
  }

  /** Adds a node with its key. */
  push(node: number, key: number): void {
    let i = this.nodes.length;
    this.nodes.push(node);
    this.keys.push(key);
    while (i > 0 && this.keys[(i - 1) >> 1] > key) i = this.swap(i, (i - 1) >> 1);
  }

  /** The smallest key. */
  get topKey(): number {
    return this.keys[0];
  }

  /** Removes and returns the node with the smallest key. */
  pop(): number {
    const top = this.nodes[0];
    const [node, key] = [this.nodes.pop()!, this.keys.pop()!];
    if (this.nodes.length > 0) {
      [this.nodes[0], this.keys[0]] = [node, key];
      for (let i = 0, child = 1; child < this.nodes.length; child = 2 * i + 1) {
        if (child + 1 < this.nodes.length && this.keys[child + 1] < this.keys[child]) child += 1;
        if (this.keys[child] >= this.keys[i]) break;
        i = this.swap(i, child);
      }
    }
    return top;
  }

  /** Swaps two entries and returns the second index. */
  private swap(i: number, j: number): number {
    [this.nodes[i], this.nodes[j]] = [this.nodes[j], this.nodes[i]];
    [this.keys[i], this.keys[j]] = [this.keys[j], this.keys[i]];
    return j;
  }
}
