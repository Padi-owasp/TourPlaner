import { describe, expect, it } from 'vitest';
import { MinHeap } from '../../src/route/minHeap';

describe('minHeap', () => {
  it('returns the nodes by ascending key', () => {
    const heap = new MinHeap();
    [5, 1, 4, 2, 3, 0].forEach((key) => heap.push(key * 10, key));

    const popped: number[] = [];
    while (heap.size > 0) {
      expect(heap.topKey).toBe(popped.length);
      popped.push(heap.pop());
    }

    expect(popped).toEqual([0, 10, 20, 30, 40, 50]);
  });

  it('keeps entries pushed between pops in order', () => {
    const heap = new MinHeap();
    heap.push(1, 3);
    heap.push(2, 1);
    expect(heap.pop()).toBe(2);
    heap.push(3, 2);
    heap.push(4, 2);

    expect([heap.pop(), heap.pop()].sort()).toEqual([3, 4]);
    expect(heap.pop()).toBe(1);
  });
});
