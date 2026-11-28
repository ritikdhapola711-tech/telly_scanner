import React from 'react';
import { AlertCircle, Award, Scale, Trophy } from 'lucide-react';
import { WinnerResult } from '../types/counter';

interface WinnerSummaryProps {
  result: WinnerResult | null;
}

export const WinnerSummary: React.FC<WinnerSummaryProps> = ({ result }) => {
  if (!result) {
    return null;
  }

  if (result.status === 'all-zero') {
    return (
      <div
        role="status"
        className="rounded-2xl border border-slate-800 bg-[#131822] p-5 text-sm text-slate-300"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-display font-semibold text-slate-100">
              All counters are currently 0
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Scan physical tally counters, load sample counts, or enter counts above 0 to determine a winner.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isTie = result.status === 'tie';
  const winnerHeadline = isTie
    ? `${result.winners.map((w) => w.label).join(' & ')} Tied`
    : `${result.winners[0].label} Wins`;

  const subtext = isTie
    ? `${result.winners.length} counters share the top score of ${result.highestCount.toLocaleString()}`
    : result.leadMargin > 0
      ? `Highest count: ${result.highestCount.toLocaleString()} · Ahead by ${result.leadMargin.toLocaleString()}`
      : `Highest count: ${result.highestCount.toLocaleString()}`;

  return (
    <section
      aria-label="Winner calculation result"
      className="rounded-2xl border border-amber-500/50 bg-[#131822] p-5"
    >
      {/* Winner Headline */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            {isTie ? (
              <Scale className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Trophy className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-amber-300">
              {isTie ? 'Tie Result' : 'Automatic Winner Detected'}
            </p>
            <h3 className="font-display mt-0.5 text-xl font-bold text-slate-100">
              {winnerHeadline}
            </h3>
            <p className="mt-1 text-xs text-slate-400">{subtext}</p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="font-mono-tabular text-2xl font-bold text-amber-400">
            {result.highestCount.toLocaleString()}
          </span>
          <p className="text-[11px] text-slate-400">top count</p>
        </div>
      </div>

      {/* Ranked Breakdown */}
      <div className="mt-5 space-y-2.5 border-t border-slate-800/90 pt-4">
        {result.ranked.map((item) => {
          const pct =
            result.highestCount > 0
              ? Math.max(4, Math.round((item.value / result.highestCount) * 100))
              : 0;

          return (
            <div key={item.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular w-5 font-semibold text-slate-400">
                    #{item.rank}
                  </span>
                  <span
                    className={
                      item.isWinner
                        ? 'font-semibold text-slate-100'
                        : 'text-slate-300'
                    }
                  >
                    {item.label}
                  </span>
                  {item.isWinner && (
                    <Award className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {!item.isWinner && item.deltaFromLeader > 0 && (
                    <span className="font-mono-tabular text-slate-500">
                      -{item.deltaFromLeader.toLocaleString()}
                    </span>
                  )}
                  <span
                    className={`font-mono-tabular font-semibold ${
                      item.isWinner ? 'text-amber-300' : 'text-slate-200'
                    }`}
                  >
                    {item.value.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded-full transition-all duration-200 ${
                    item.isWinner ? 'bg-amber-400' : 'bg-slate-600'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
