/** Returns the distance in whole kilometres, below 10 km with one decimal, such as "142 km" or "4.2 km". */
export function kilometres(metres: number): string {
  const tenths = Math.round(metres / 100);
  return `${tenths < 100 ? tenths / 10 : Math.round(metres / 1000)} km`;
}

/**
 * Returns the share of each value in whole percent, together 100; all 0 if the values add up to 0. Shares
 * are rounded down, and the missing points go to the largest remainders, the first one on a tie.
 */
export function percentages(values: readonly number[]): number[] {
  const sum = values.reduce((total, value) => total + value, 0);
  if (sum === 0) {
    return values.map(() => 0);
  }
  const exact = values.map((value) => (value * 100) / sum);
  const shares = exact.map(Math.floor);
  const missing = 100 - shares.reduce((total, share) => total + share, 0);
  const remainder = (index: number): number => exact[index]! - shares[index]!;
  [...values.keys()]
    .sort((a, b) => remainder(b) - remainder(a))
    .slice(0, missing)
    .forEach((index) => shares[index]!++);
  return shares;
}
