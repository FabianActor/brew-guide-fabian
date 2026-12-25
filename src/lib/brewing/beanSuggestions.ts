import type { BeanBrewSuggestion, CoffeeBean } from '@/types/app';
import type { Method, Stage } from '@/lib/core/config';
import type { MethodWithStages } from '@/lib/types/method';
import { updateBrewingParameter } from './parameters';

export type SuggestionParamKey = 'coffee' | 'ratio' | 'temp' | 'grindSize';

/** 四大建议参数按顺序套用；改粉量或水粉比都会按原方案比例重算阶段水量。 */
export const SUGGESTION_PARAM_KEYS: SuggestionParamKey[] = [
  'coffee',
  'ratio',
  'temp',
  'grindSize',
];

export const createSuggestionId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `suggestion-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

export const createEmptySuggestion = (): BeanBrewSuggestion => ({
  id: createSuggestionId(),
  name: '',
  equipment: '',
  params: {
    coffee: '',
    ratio: '',
    temp: '',
    grindSize: '',
  },
});

export const suggestionHasStages = (
  suggestion: BeanBrewSuggestion | null | undefined
): boolean => Boolean(suggestion?.stages?.length);

/** 步骤可用：至少一段，且每段有时长。 */
export const suggestionStagesAreRunnable = (
  stages: Stage[] | undefined
): boolean =>
  Boolean(
    stages?.length &&
    stages.every(
      stage =>
        typeof stage.duration === 'number' &&
        Number.isFinite(stage.duration) &&
        stage.duration > 0
    )
  );

export interface SuggestionStageTarget {
  label: string;
  isWait: boolean;
  targetTime: number;
  targetWater: number;
}

/** 建议步骤按“本段新增”存储，计时页展示的却是累计目标。 */
export const getSuggestionStageTargets = (
  stages: Stage[] | undefined
): SuggestionStageTarget[] => {
  let targetTime = 0;
  let targetWater = 0;
  const targets: SuggestionStageTarget[] = [];
  for (const stage of stages || []) {
    if (stage.pourType === 'bypass') continue;
    const isWait = stage.pourType === 'wait';
    targetTime += stage.duration || 0;
    if (!isWait) targetWater += parseNumber(stage.water) || 0;
    targets.push({
      label: stage.label || (isWait ? '等待' : `阶段 ${targets.length + 1}`),
      isWait,
      targetTime,
      targetWater,
    });
  }
  return targets;
};

export const formatSuggestionTargetTime = (seconds: number): string => {
  const rounded = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return minutes > 0
    ? `${minutes}'${String(rest).padStart(2, '0')}"`
    : `${rest}"`;
};

const parseNumber = (value?: string): number | null => {
  if (!value) return null;
  const match = String(value).match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) && number > 0 ? number : null;
};

/** 新版步骤里各段 water 是本段新增注水量，合计即方案总水量。 */
const getStagesFinalWater = (stages: Stage[] | undefined): string => {
  let total = 0;
  for (const stage of stages || []) {
    if (
      stage.pourType === 'wait' ||
      stage.pourType === 'other' ||
      stage.pourType === 'bypass'
    )
      continue;
    const amount = parseNumber(stage.water);
    if (amount) total += amount;
  }
  return total > 0 ? `${Number(total.toFixed(1))}g` : '';
};

/** 重算建议套入原方案后的阶段水量，供预览和保存时使用。 */
export const applySuggestionToMethod = (
  method: Method,
  suggestion: BeanBrewSuggestion
): Method => {
  let next = method;
  for (const key of SUGGESTION_PARAM_KEYS) {
    const value = suggestion.params[key];
    if (!value?.trim()) continue;
    // 水粉比输入框存的是 "1:15"，parameters 里 ratio 要的是 "15"。
    const normalized =
      key === 'ratio' ? value.replace(/^1\s*[:：]\s*/, '') : value;
    next = updateBrewingParameter(next, key, normalized, method);
  }

  // 意式建议的时间、液重直接作用于萃取步骤；其他器具的方案没有该步骤时忽略。
  if (next.params.stages.some(stage => stage.pourType === 'extraction')) {
    const extractionTime = suggestion.params.extractionTime;
    if (
      typeof extractionTime === 'number' &&
      Number.isFinite(extractionTime) &&
      extractionTime > 0
    ) {
      next = updateBrewingParameter(
        next,
        'time',
        String(extractionTime),
        method
      );
      next = {
        ...next,
        params: { ...next.params, extractionTime },
      };
    }
    const liquidWeight = Number.parseFloat(
      suggestion.params.liquidWeight?.replace(/g$/i, '') || ''
    );
    if (Number.isFinite(liquidWeight) && liquidWeight > 0) {
      next = updateBrewingParameter(
        next,
        'water',
        String(liquidWeight),
        method
      );
      next = {
        ...next,
        params: { ...next.params, liquidWeight: `${liquidWeight}g` },
      };
    }
  }

  return next;
};

export interface CreateSuggestionMethodOptions {
  /** 原生方案表单对意式取一位小数，对手冲取整。 */
  isEspresso?: boolean;
}

const createMethodBase = (
  suggestion: BeanBrewSuggestion,
  beanName: string | undefined,
  fallbackTemp: string | undefined,
  isEspresso: boolean
): MethodWithStages => {
  const stages = (suggestion.stages || []).map(stage => ({ ...stage }));
  const coffee = parseNumber(suggestion.params.coffee);
  // 建议里常见的是 "1:15"，计算总水量时要取冒号后的比例值。
  const ratioValue = suggestion.params.ratio?.replace(/^1\s*[:：]\s*/, '');
  const ratio = parseNumber(ratioValue);
  const computedWater =
    coffee && ratio
      ? `${isEspresso ? Number((coffee * ratio).toFixed(1)) : Math.round(coffee * ratio)}g`
      : '';
  const liquidWeight = suggestion.params.liquidWeight?.trim();
  const normalizedLiquidWeight = liquidWeight
    ? /g$/i.test(liquidWeight)
      ? liquidWeight
      : `${liquidWeight}g`
    : '';
  const savedWater = suggestion.params.water?.trim() || '';
  // 意式的液重、总水量和萃取步骤的 water 是同一个目标。旧建议或导入数据里
  // 它们可能不一致；以液重 > 粉量 × 水粉比 > 保存的总水量为准，先统一初值，
  // 避免要保存一次才被旧的步骤值反向覆盖。
  let espressoTarget = '';
  if (isEspresso) {
    if (parseNumber(normalizedLiquidWeight)) {
      espressoTarget = normalizedLiquidWeight;
    } else if (parseNumber(computedWater)) {
      espressoTarget = computedWater;
    } else if (parseNumber(savedWater)) {
      espressoTarget = /g$/i.test(savedWater) ? savedWater : `${savedWater}g`;
    }
  }
  const firstExtractionIndex = stages.findIndex(
    stage => stage.pourType === 'extraction'
  );
  const normalizedStages = stages.map((stage, index) =>
    espressoTarget && index === firstExtractionIndex
      ? { ...stage, water: espressoTarget }
      : stage
  );
  // 原生表单始终由粉量 × 水粉比得到手冲总水量。建议的步骤可以只写一部分，
  // 但总水量仍应是配方目标，不能在编辑时被步骤合计覆盖。
  // 意式以液重为准；没有液重时才从粉量 × 水粉比推导。
  const water =
    espressoTarget ||
    computedWater ||
    suggestion.params.water ||
    getStagesFinalWater(stages) ||
    (isEspresso ? normalizedLiquidWeight : '');
  return {
    id: `bean-suggestion-${suggestion.id}`,
    name:
      suggestion.name?.trim() ||
      (fallbackTemp !== undefined ? `${beanName || '豆子'} · 萃取建议` : ''),
    params: {
      coffee: suggestion.params.coffee || '',
      water,
      ratio: suggestion.params.ratio || '',
      grindSize: suggestion.params.grindSize || '',
      temp: suggestion.params.temp || fallbackTemp || '',
      ...(typeof suggestion.params.extractionTime === 'number'
        ? { extractionTime: suggestion.params.extractionTime }
        : {}),
      ...(normalizedLiquidWeight || espressoTarget
        ? { liquidWeight: normalizedLiquidWeight || espressoTarget }
        : {}),
      stages: normalizedStages,
    },
  };
};

/** 把带完整步骤的建议变成一次性方案，不写入器具的方案库。 */
export const createMethodFromSuggestion = (
  suggestion: BeanBrewSuggestion,
  beanName?: string,
  options: CreateSuggestionMethodOptions = {}
): Method =>
  createMethodBase(suggestion, beanName, '92', Boolean(options.isEspresso));

/** 编辑建议时作为原生方案表单的初值：不补默认水温，不给空建议填默认参数。 */
export const createMethodDraftFromSuggestion = (
  suggestion: BeanBrewSuggestion,
  options: CreateSuggestionMethodOptions = {}
): MethodWithStages =>
  createMethodBase(
    suggestion,
    undefined,
    undefined,
    Boolean(options.isEspresso)
  );

/** 把原生方案表单的编辑结果写回建议；没有步骤时只保留参数。 */
export const createSuggestionFromMethod = (
  draft: BeanBrewSuggestion,
  method: Method
): BeanBrewSuggestion => {
  const params: BeanBrewSuggestion['params'] = {};
  for (const key of SUGGESTION_PARAM_KEYS) {
    const value = method.params[key]?.trim();
    if (value) params[key] = value;
  }
  if (
    typeof method.params.extractionTime === 'number' &&
    Number.isFinite(method.params.extractionTime)
  ) {
    params.extractionTime = method.params.extractionTime;
  }
  const liquidWeight = method.params.liquidWeight?.trim();
  if (liquidWeight) {
    params.liquidWeight = /g$/i.test(liquidWeight)
      ? liquidWeight
      : `${liquidWeight}g`;
  }

  const stages = method.params.stages.length
    ? method.params.stages.map(stage => {
        const pourType = stage.pourType || 'circle';
        const water = parseNumber(stage.water);
        return {
          ...stage,
          label: stage.label?.trim() || '',
          detail: stage.detail?.trim() || '',
          pourType,
          water:
            pourType === 'wait'
              ? ''
              : water
                ? `${Number(water.toFixed(1))}g`
                : '',
        };
      })
    : undefined;

  return {
    id: draft.id,
    name: draft.name?.trim() || undefined,
    equipment: draft.equipment?.trim() || undefined,
    params,
    stages,
  };
};

/** 显示用：建议中的器具名称或 id 映射为可读名称。 */
export const resolveSuggestionEquipment = (
  suggestion: BeanBrewSuggestion,
  equipmentOptions: { id: string; name: string }[],
  currentEquipment?: string
): string | undefined => {
  const target = suggestion.equipment?.trim();
  if (!target) return currentEquipment;
  const matched = equipmentOptions.find(
    item => item.id === target || item.name === target
  );
  return matched?.id || target;
};

export const countBeanSuggestions = (bean: CoffeeBean | null | undefined) =>
  bean?.brewSuggestions?.length || 0;
