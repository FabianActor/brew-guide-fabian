'use client';

import React from 'react';
import type { BeanBrewSuggestion } from '@/types/app';
import {
  formatSuggestionTargetTime,
  getSuggestionStageTargets,
  suggestionStagesAreRunnable,
} from '@/lib/brewing/beanSuggestions';

interface BrewingSuggestionListProps {
  suggestions: BeanBrewSuggestion[];
  beanName?: string;
  equipmentOptions: { id: string; name: string }[];
  activeSuggestionId?: string | null;
  onApply: (suggestion: BeanBrewSuggestion) => void;
}

const PARAM_LABELS: {
  key: 'coffee' | 'ratio' | 'temp' | 'grindSize';
  label: string;
}[] = [
  { key: 'coffee', label: '粉量' },
  { key: 'ratio', label: '水粉比' },
  { key: 'temp', label: '水温' },
  { key: 'grindSize', label: '研磨度' },
];

const getEquipmentLabel = (
  value: string | undefined,
  options: { id: string; name: string }[]
) => {
  if (!value) return '跟随当前器具';
  return (
    options.find(item => item.id === value || item.name === value)?.name ||
    value
  );
};

const BrewingSuggestionList: React.FC<BrewingSuggestionListProps> = ({
  suggestions,
  beanName,
  equipmentOptions,
  activeSuggestionId,
  onApply,
}) => {
  if (!suggestions.length) return null;

  return (
    <section
      aria-label="豆子萃取建议"
      className="rounded-xl border border-neutral-200/80 bg-neutral-50/60 p-3 dark:border-neutral-800 dark:bg-neutral-900/40"
    >
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className="text-[10px] tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
          {beanName ? `${beanName} · ` : ''}萃取建议
        </span>
        <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
          {suggestions.length} 条
        </span>
      </div>

      <div className="space-y-2">
        {suggestions.map(suggestion => {
          const runnable = suggestionStagesAreRunnable(suggestion.stages);
          const isActive = activeSuggestionId === suggestion.id;
          const params = PARAM_LABELS.filter(item => {
            const value = suggestion.params[item.key];
            return typeof value === 'string' && value.trim();
          });
          const extras: { key: string; label: string; value: string }[] = [];
          if (typeof suggestion.params.extractionTime === 'number') {
            extras.push({
              key: 'extractionTime',
              label: '萃取时间',
              value: `${suggestion.params.extractionTime}秒`,
            });
          }
          if (suggestion.params.liquidWeight?.trim()) {
            extras.push({
              key: 'liquidWeight',
              label: '液重',
              value: suggestion.params.liquidWeight,
            });
          }

          return (
            <div
              key={suggestion.id}
              className={`rounded-lg border p-3 ${
                isActive
                  ? 'border-neutral-500 bg-white dark:border-neutral-400 dark:bg-neutral-800'
                  : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-medium text-neutral-800 dark:text-neutral-100">
                  {suggestion.name?.trim() || '萃取建议'}
                </span>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                  {getEquipmentLabel(suggestion.equipment, equipmentOptions)}
                </span>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                  {runnable
                    ? `完整步骤 · ${suggestion.stages!.length} 段`
                    : '参数建议'}
                </span>
              </div>

              {(params.length > 0 || extras.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-neutral-600 dark:text-neutral-300">
                  {params.map(item => (
                    <span
                      key={item.key}
                      className="inline-flex items-baseline gap-1.5"
                    >
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                        {item.label}
                      </span>
                      <span className="font-medium tabular-nums">
                        {item.key === 'ratio'
                          ? /^1\s*[:：]/.test(suggestion.params[item.key] || '')
                            ? suggestion.params[item.key]
                            : `1:${suggestion.params[item.key]}`
                          : suggestion.params[item.key]}
                      </span>
                    </span>
                  ))}
                  {extras.map(item => (
                    <span
                      key={item.key}
                      className="inline-flex items-baseline gap-1.5"
                    >
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                        {item.label}
                      </span>
                      <span className="font-medium tabular-nums">
                        {item.value}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {runnable && (
                <div className="mt-2 space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {getSuggestionStageTargets(suggestion.stages).map(
                    (stage, index) => (
                      <div key={index} className="flex items-baseline gap-2">
                        <span className="w-4 shrink-0 text-[10px] text-neutral-400">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {stage.label}
                          {stage.isWait
                            ? ''
                            : ` · ${Number(stage.targetWater.toFixed(1))}g`}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {formatSuggestionTargetTime(stage.targetTime)}
                        </span>
                      </div>
                    )
                  )}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-[10px] leading-relaxed text-neutral-400 dark:text-neutral-500">
                  {runnable
                    ? '直接作为本次方案，不会写进方案库。'
                    : isActive
                      ? '已选择此建议，请选下方一个方案，参数会自动套入并联动步骤水量。'
                      : '先点击「套用到常规方案」，再选下方一个方案，参数会自动套入并联动步骤水量。'}
                </span>
                <button
                  type="button"
                  onClick={() => onApply(suggestion)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors ${
                    isActive
                      ? 'bg-neutral-800 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-900'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  {runnable
                    ? '按建议冲煮'
                    : isActive
                      ? '已选 · 取消'
                      : '套用到常规方案'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default BrewingSuggestionList;
