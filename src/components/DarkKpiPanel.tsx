import type { ComponentType } from 'react';

export type DarkKpiTone = 'green' | 'amber' | 'red' | 'slate';

export interface DarkKpiItem {
  key: string;
  label: string;
  description: string;
  value: number;
  tone: DarkKpiTone;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  filterVal: string;
}

export interface DarkKpiHero {
  label: string;
  description: string;
  value: number;
  summaryText: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  filterVal: string;
}

interface DarkKpiPanelProps {
  title: string;
  subtitle: string;
  headlinePct: number;
  headlineLabel: string;
  hero: DarkKpiHero;
  items: DarkKpiItem[];
  columns: 3 | 4;
  selectedFilter: string;
  onSelectFilter: (filterVal: string) => void;
}

const TONE_STYLES: Record<
  DarkKpiTone,
  {
    value: string;
    iconBox: string;
    bar: string;
    segment: string;
    selectedBorder: string;
  }
> = {
  green: {
    value: 'text-[#62D88B]',
    iconBox: 'bg-[#5AD084]/15 text-[#6CE095]',
    bar: 'bg-[#5AD084]',
    segment: 'bg-[#5AD084]',
    selectedBorder: 'border-[#5AD084] bg-[#1F3A2A]',
  },
  amber: {
    value: 'text-[#F0CA65]',
    iconBox: 'bg-[#E8C15A]/15 text-[#F2D178]',
    bar: 'bg-[#E8C15A]',
    segment: 'bg-[#E8C15A]',
    selectedBorder: 'border-[#E8C15A] bg-[#2D2A1C]',
  },
  red: {
    value: 'text-[#F57C81]',
    iconBox: 'bg-[#F27075]/15 text-[#F78E92]',
    bar: 'bg-[#F27075]',
    segment: 'bg-[#F27075]',
    selectedBorder: 'border-[#F27075] bg-[#312021]',
  },
  slate: {
    value: 'text-[#D6E0E3]',
    iconBox: 'bg-[#B9C6CA]/15 text-[#CED9DC]',
    bar: 'bg-[#9FB2B7]',
    segment: 'bg-[#8FA3A9]',
    selectedBorder: 'border-[#A7BAC0] bg-[#24322C]',
  },
};

export function DarkKpiPanel({
  title,
  subtitle,
  headlinePct,
  headlineLabel,
  hero,
  items,
  columns,
  selectedFilter,
  onSelectFilter,
}: DarkKpiPanelProps) {
  const HeroIcon = hero.icon;
  const isHeroSelected = selectedFilter === hero.filterVal;
  const safeTotal = hero.value > 0 ? hero.value : 0;
  const totalDistributed = items.reduce((acc, it) => acc + it.value, 0);
  const denominator = safeTotal > 0 ? safeTotal : totalDistributed;

  const gridColsClass =
    columns === 4
      ? 'grid grid-cols-2 lg:grid-cols-4 gap-2.5'
      : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5';

  return (
    <section
      aria-label={title}
      className="bg-[#101E16] text-white rounded-2xl border border-[#22392B] p-4 sm:p-5 shadow-[0_14px_34px_-16px_rgba(16,30,22,0.5)] space-y-3.5"
    >
      {/* Panel Header + Headline Metric */}
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-sm font-semibold text-white tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-[#9AB2A3]">{subtitle}</p>
        </div>

        <div className="flex items-baseline gap-1.5 shrink-0">
          <span className="font-kpi text-xl sm:text-[22px] font-extrabold tracking-tight leading-none text-[#62D88B]">
            {headlinePct}%
          </span>
          <span className="text-xs font-medium text-[#B7C8BD]">{headlineLabel}</span>
        </div>
      </div>

      {/* Real-Data Segmented Distribution Bar */}
      <div
        className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex gap-0.5"
        role="img"
        aria-label={`Distribuição proporcional: ${items
          .map((it) => `${it.label} ${it.value}`)
          .join(', ')}`}
      >
        {totalDistributed > 0 &&
          items
            .filter((it) => it.value > 0)
            .map((it) => {
              const pct = (it.value / totalDistributed) * 100;
              return (
                <div
                  key={it.key}
                  style={{ width: `${pct}%` }}
                  title={`${it.label}: ${it.value} (${Math.round(pct)}%)`}
                  className={`h-full transition-opacity duration-150 ${TONE_STYLES[it.tone].segment} ${
                    selectedFilter !== 'ALL' && selectedFilter !== it.filterVal
                      ? 'opacity-30'
                      : 'opacity-100'
                  }`}
                />
              );
            })}
      </div>

      {/* Hero Total + Status Tiles */}
      <div className="grid grid-cols-1 xl:grid-cols-[206px_1fr] gap-2.5 items-stretch">
        <button
          type="button"
          aria-pressed={isHeroSelected}
          onClick={() => onSelectFilter(hero.filterVal)}
          className={`text-left rounded-xl p-3.5 sm:p-4 border transition-colors duration-150 flex flex-col justify-between gap-2.5 min-h-[104px] focus-visible:outline-[#62D88B] ${
            isHeroSelected
              ? 'border-[#5AD084]/80 bg-[#1B3325]'
              : 'border-[#274031] bg-[#16281E] hover:bg-[#1C3226] hover:border-[#3A5F49]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#D6E3DB] leading-tight">
                {hero.label}
              </div>
              <div className="text-[11px] text-[#9AB2A3] leading-snug mt-0.5">
                {hero.description}
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-white/[0.08] text-[#8DE6AA] flex items-center justify-center shrink-0">
              <HeroIcon className="w-4 h-4" aria-hidden={true} />
            </span>
          </div>

          <div className={columns === 3 ? 'my-auto py-0.5' : ''}>
            <div
              className={`font-kpi font-extrabold text-white leading-none tracking-[-0.035em] ${
                columns === 3 ? 'text-3xl sm:text-[42px]' : 'text-3xl sm:text-[34px]'
              }`}
            >
              {hero.value}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#A3B9AB] tabular-nums">
              <span>{hero.summaryText}</span>
              <span className="font-semibold text-[#62D88B]">{headlinePct}%</span>
            </div>
            <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                style={{ width: `${headlinePct}%` }}
                className="h-full rounded-full bg-[#5AD084]"
              />
            </div>
          </div>
        </button>

        <div className={gridColsClass}>
          {items.map((item) => {
            const Icon = item.icon;
            const tone = TONE_STYLES[item.tone];
            const isSelected = selectedFilter === item.filterVal;
            const pct = denominator > 0 ? Math.round((item.value / denominator) * 100) : 0;

            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onSelectFilter(isSelected && item.filterVal !== 'ALL' ? 'ALL' : item.filterVal)
                }
                className={`text-left rounded-xl p-3 sm:p-3.5 border transition-colors duration-150 flex flex-col justify-between gap-2 focus-visible:outline-[#62D88B] ${
                  isSelected
                    ? tone.selectedBorder
                    : 'border-[#243B2E] bg-[#16281E] hover:bg-[#1C3226] hover:border-[#365643]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#D3E0D8] leading-tight">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#9AB2A3] leading-snug mt-0.5 line-clamp-2">
                      {item.description}
                    </div>
                  </div>
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${tone.iconBox}`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden={true} />
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-kpi text-2xl sm:text-[28px] font-extrabold leading-none tracking-[-0.025em] ${tone.value}`}
                    >
                      {item.value}
                    </span>
                    <span className="text-[11px] font-medium text-[#95AD9E] tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>

                  <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-opacity duration-150 ${tone.bar}`}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
