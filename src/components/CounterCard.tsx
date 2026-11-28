import React from 'react';
import { Minus, Plus, Trophy } from 'lucide-react';
import { CounterItem } from '../types/counter';

interface CounterCardProps {
  counter: CounterItem;
  isWinner: boolean;
  isTie: boolean;
  rank?: number;
  onChangeValue: (id: 1 | 2 | 3 | 4, nextValue: number) => void;
}

export const CounterCard: React.FC<CounterCardProps> = ({
  counter,
  isWinner,
  isTie,
  rank,
  onChangeValue,
}) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    const parsed = raw === '' ? 0 : parseInt(raw, 10);
    onChangeValue(counter.id, Number.isFinite(parsed) ? parsed : 0);
  };

  const handleStep = (delta: number) => {
    const next = Math.max(0, counter.value + delta);
    onChangeValue(counter.id, next);
  };

  // Unboxed metadata text following zero-pill discipline
  const statusDetail = (() => {
    if (isWinner) {
      return isTie ? 'Tied for 1st' : 'Winner · #1';
    }
    if (rank !== undefined && rank > 0) {
      return `Rank #${rank}`;
    }
    if (counter.manuallyEdited) {
      return 'Manually adjusted';
    }
    if (counter.ocrRawText !== undefined) {
      return counter.ocrRawText
        ? `OCR read "${counter.ocrRawText}" (${counter.ocrConfidence ?? 0}%)`
        : 'No digits read · enter manually';
    }
    return 'Ready for input';
  })();

  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        isWinner
          ? 'border-amber-500/70 bg-amber-500/[0.08]'
          : 'border-slate-800 bg-[#131822]'
      }`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isWinner && (
            <Trophy className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
          )}
          <h3 className="font-display text-sm font-bold text-slate-100 truncate">
            {counter.label}
          </h3>
        </div>
        <span
          className={`text-xs truncate ${
            isWinner ? 'font-semibold text-amber-300' : 'text-slate-400'
          }`}
        >
          {statusDetail}
        </span>
      </div>

      {/* Main Controls Row: Optional Scanned Crop Preview + Stepper & Editable Input */}
      <div className="mt-3 flex items-center gap-2.5">
        {counter.previewDataUrl && (
          <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-700 bg-white">
            <img
              src={counter.previewDataUrl}
              alt={`${counter.label} OCR crop`}
              className="h-full w-full object-contain"
            />
          </div>
        )}

        <div className="flex flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={counter.value <= 0}
            aria-label={`Decrease ${counter.label}`}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#1A2130] text-slate-200 transition hover:bg-slate-700 active:scale-[0.96] disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={counter.value}
            onChange={handleInputChange}
            aria-label={`${counter.label} count`}
            className="font-mono-tabular h-12 w-full min-w-0 rounded-xl border border-slate-700 bg-[#0B0E14] px-3 text-center text-xl font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label={`Increase ${counter.label}`}
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#1A2130] text-slate-200 transition hover:bg-slate-700 active:scale-[0.96]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
