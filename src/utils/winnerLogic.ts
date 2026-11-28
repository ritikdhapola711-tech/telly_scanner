import { CounterItem, WinnerResult } from '../types/counter';

export function calculateWinner(counters: CounterItem[]): WinnerResult {
  const sanitized = counters.map((c) => ({
    ...c,
    value: Number.isFinite(c.value) && c.value >= 0 ? Math.floor(c.value) : 0,
  }));

  const highestCount = Math.max(...sanitized.map((c) => c.value));

  if (highestCount <= 0) {
    return {
      status: 'all-zero',
      highestCount: 0,
      winners: [],
      ranked: sanitized.map((c, idx) => ({
        ...c,
        rank: idx + 1,
        isWinner: false,
        deltaFromLeader: 0,
      })),
      leadMargin: 0,
    };
  }

  const winners = sanitized.filter((c) => c.value === highestCount);
  const sorted = [...sanitized].sort((a, b) => b.value - a.value || a.id - b.id);

  let currentRank = 1;
  const ranked = sorted.map((item, idx) => {
    if (idx > 0 && item.value < sorted[idx - 1].value) {
      currentRank = idx + 1;
    }
    return {
      ...item,
      rank: currentRank,
      isWinner: item.value === highestCount,
      deltaFromLeader: highestCount - item.value,
    };
  });

  const nonWinners = sorted.filter((c) => c.value < highestCount);
  const leadMargin = nonWinners.length > 0 ? highestCount - nonWinners[0].value : 0;

  return {
    status: winners.length > 1 ? 'tie' : 'single-winner',
    highestCount,
    winners,
    ranked,
    leadMargin,
  };
}
