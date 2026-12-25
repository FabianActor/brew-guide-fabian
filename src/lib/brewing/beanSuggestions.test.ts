import { describe, expect, it } from 'vitest';
import type { BeanBrewSuggestion, CoffeeBean } from '@/types/app';
import type { Method } from '@/lib/core/config';
import {
  applySuggestionToMethod,
  createMethodFromSuggestion,
  createMethodDraftFromSuggestion,
  createSuggestionFromMethod,
  formatSuggestionTargetTime,
  getSuggestionStageTargets,
  resolveSuggestionEquipment,
  suggestionStagesAreRunnable,
} from './beanSuggestions';

const suggestion: BeanBrewSuggestion = {
  id: 'three-pour',
  name: '三段推荐',
  equipment: 'V60',
  params: {
    coffee: '15g',
    ratio: '1:15',
    temp: '92°C',
    grindSize: '中细',
  },
  stages: [
    {
      pourType: 'circle',
      label: '焖蒸',
      water: '30g',
      duration: 10,
      detail: '',
    },
    { pourType: 'wait', label: '等待', duration: 15, detail: '' },
    {
      pourType: 'circle',
      label: '第二段注水',
      water: '195g',
      duration: 60,
      detail: '',
    },
    { pourType: 'wait', label: '等待', duration: 20, detail: '' },
  ],
};

const oneFlow: Method = {
  name: '一刀流',
  params: {
    coffee: '15g',
    water: '225g',
    ratio: '1:15',
    grindSize: '中细',
    temp: '92°C',
    stages: [
      {
        pourType: 'circle',
        label: '焖蒸',
        water: '30',
        duration: 10,
        detail: '',
      },
      { pourType: 'wait', label: '等待', duration: 15, detail: '' },
      {
        pourType: 'circle',
        label: '第二段注水',
        water: '195',
        duration: 65,
        detail: '',
      },
      { pourType: 'wait', label: '等待', duration: 30, detail: '' },
    ],
  },
};

describe('bean brewing suggestions', () => {
  it('keeps each suggestion stage incremental and lets the timer expand to cumulative targets', () => {
    const method = createMethodFromSuggestion(suggestion, '测试豆');
    expect(method.name).toBe('三段推荐');
    expect(method.params.water).toBe('225g');
    expect(method.params.stages.map(stage => stage.duration)).toEqual([
      10, 15, 60, 20,
    ]);
    expect(method.params.stages.map(stage => stage.water)).toEqual([
      '30g',
      undefined,
      '195g',
      undefined,
    ]);
    expect(getSuggestionStageTargets(method.params.stages)).toEqual([
      { label: '焖蒸', isWait: false, targetTime: 10, targetWater: 30 },
      { label: '等待', isWait: true, targetTime: 25, targetWater: 30 },
      { label: '第二段注水', isWait: false, targetTime: 85, targetWater: 225 },
      { label: '等待', isWait: true, targetTime: 105, targetWater: 225 },
    ]);
    expect(formatSuggestionTargetTime(85)).toBe(`1'25"`);
  });

  it('applies the four core parameters to a regular method and scales stage water to the new total', () => {
    const applied = applySuggestionToMethod(oneFlow, {
      ...suggestion,
      params: {
        coffee: '16g',
        ratio: '1:16',
        temp: '93°C',
        grindSize: '中细砂糖',
      },
    });
    expect(applied.params.coffee).toBe('16g');
    expect(applied.params.water).toBe('256g');
    expect(applied.params.ratio).toBe('1:16');
    expect(applied.params.temp).toBe('93°C');
    expect(applied.params.grindSize).toBe('中细砂糖');
    expect(applied.params.stages.map(stage => stage.water)).toEqual([
      '34g',
      undefined,
      '222g',
      undefined,
    ]);
    expect(oneFlow.params.water).toBe('225g');
  });

  it('decides whether stages can run and resolves equipment by id or name', () => {
    expect(suggestionStagesAreRunnable(suggestion.stages)).toBe(true);
    expect(
      suggestionStagesAreRunnable([
        { pourType: 'circle', duration: 0, label: '', detail: '' },
      ])
    ).toBe(false);
    const equipment = [
      { id: 'v60', name: 'V60' },
      { id: 'origami', name: '折纸滤杯' },
    ];
    expect(resolveSuggestionEquipment(suggestion, equipment, 'origami')).toBe(
      'v60'
    );
    expect(
      resolveSuggestionEquipment(
        { ...suggestion, equipment: 'origami' },
        equipment,
        'v60'
      )
    ).toBe('origami');
    expect(
      resolveSuggestionEquipment(
        { ...suggestion, equipment: '蛋糕杯' },
        equipment,
        'v60'
      )
    ).toBe('蛋糕杯');
  });

  it('round-trips optional suggestions as part of CoffeeBean JSON', () => {
    const bean: CoffeeBean = {
      id: 'bean-1',
      name: '测试豆',
      timestamp: 1,
      brewSuggestions: [suggestion],
    };
    expect(
      JSON.parse(JSON.stringify(bean)).brewSuggestions[0].stages
    ).toHaveLength(4);
  });

  it('carries espresso extraction time and liquid weight into a running method', () => {
    const espresso: Method = {
      name: '浓缩',
      params: {
        coffee: '18g',
        water: '36g',
        ratio: '1:2',
        grindSize: '细',
        temp: '93°C',
        stages: [
          {
            pourType: 'extraction',
            label: '萃取',
            water: '36g',
            duration: 28,
            detail: '',
          },
        ],
      },
    };
    const applied = applySuggestionToMethod(espresso, {
      id: 'espresso-suggestion',
      params: {
        coffee: '20g',
        ratio: '1:2.5',
        temp: '94°C',
        grindSize: '细',
        extractionTime: 32,
        liquidWeight: '50g',
      },
    });
    expect(applied.params.coffee).toBe('20g');
    expect(applied.params.water).toBe('50g');
    expect(applied.params.ratio).toBe('1:2.5');
    expect(applied.params.temp).toBe('94°C');
    expect(applied.params.extractionTime).toBe(32);
    expect(applied.params.liquidWeight).toBe('50g');
    expect(applied.params.stages[0].duration).toBe(32);
    expect(applied.params.stages[0].water).toBe('50g');
    expect(espresso.params.stages[0].duration).toBe(28);

    const pourOver = applySuggestionToMethod(oneFlow, {
      id: 'espresso-on-pour-over',
      params: {
        coffee: '15g',
        ratio: '1:15',
        extractionTime: 32,
        liquidWeight: '50g',
      },
    });
    expect(pourOver.params.extractionTime).toBeUndefined();
    expect(pourOver.params.liquidWeight).toBeUndefined();
  });

  it('uses the native-editor draft without inventing defaults and writes it back as a suggestion', () => {
    const draft = createMethodDraftFromSuggestion({
      id: 'espresso-draft',
      equipment: 'Espresso',
      params: {
        coffee: '18g',
        ratio: '1:2',
        extractionTime: 27,
        liquidWeight: '36g',
      },
      stages: [
        {
          pourType: 'extraction',
          label: ' 萃取 ',
          water: '36',
          duration: 25,
          detail: '',
        },
      ],
    });
    expect(draft.name).toBe('');
    expect(draft.params.temp).toBe('');
    expect(draft.params.stages[0].pourType).toBe('extraction');
    expect(draft.params.extractionTime).toBe(27);
    expect(draft.params.liquidWeight).toBe('36g');

    const roundTrip = createSuggestionFromMethod(
      {
        id: 'espresso-draft',
        name: '   ',
        equipment: 'Espresso',
        params: {},
      },
      draft
    );
    expect(roundTrip.name).toBeUndefined();
    expect(roundTrip.equipment).toBe('Espresso');
    expect(roundTrip.params).toEqual({
      coffee: '18g',
      ratio: '1:2',
      extractionTime: 27,
      liquidWeight: '36g',
    });
    expect(roundTrip.stages?.[0]).toMatchObject({
      pourType: 'extraction',
      label: '萃取',
      water: '36g',
      duration: 25,
    });

    const paramsOnly = createMethodDraftFromSuggestion({
      id: 'params-only',
      params: { coffee: '15g', ratio: '1:15', temp: '92°C' },
    });
    expect(paramsOnly.name).toBe('');
    expect(paramsOnly.params.stages).toEqual([]);
    expect(paramsOnly.params.water).toBe('225g');
    const savedParamsOnly = createSuggestionFromMethod(
      { id: 'params-only', name: '日常', params: {} },
      paramsOnly
    );
    expect(savedParamsOnly).toEqual({
      id: 'params-only',
      name: '日常',
      equipment: undefined,
      params: { coffee: '15g', ratio: '1:15', temp: '92°C' },
      stages: undefined,
    });
  });

  it('keeps the full recipe water target even when the saved stages only cover part of it', () => {
    const partial = {
      ...suggestion,
      params: {
        ...suggestion.params,
        coffee: '15g',
        ratio: '1:15',
        water: '80g',
      },
      stages: [
        {
          pourType: 'circle' as const,
          label: '第一段',
          water: '30g',
          duration: 10,
          detail: '',
        },
        {
          pourType: 'circle' as const,
          label: '第二段',
          water: '50g',
          duration: 20,
          detail: '',
        },
      ],
    };
    const draft = createMethodDraftFromSuggestion(partial);
    expect(draft.params.water).toBe('225g');
    expect(draft.params.stages.map(stage => stage.water)).toEqual([
      '30g',
      '50g',
    ]);

    const method = createMethodFromSuggestion(partial, '测试豆');
    expect(method.params.water).toBe('225g');
  });

  it('rounds computed water like the native editor for pour-over and espresso', () => {
    const decimalRatio: BeanBrewSuggestion = {
      id: 'decimal-ratio',
      params: { coffee: '15g', ratio: '1:15.5', temp: '92°C' },
    };
    expect(createMethodFromSuggestion(decimalRatio).params.water).toBe('233g');
    expect(createMethodDraftFromSuggestion(decimalRatio).params.water).toBe(
      '233g'
    );

    const espresso: BeanBrewSuggestion = {
      id: 'espresso-ratio',
      params: { coffee: '18g', ratio: '1:2.3' },
    };
    expect(
      createMethodFromSuggestion(espresso, undefined, { isEspresso: true })
        .params.water
    ).toBe('41.4g');
    expect(
      createMethodDraftFromSuggestion(espresso, { isEspresso: true }).params
        .water
    ).toBe('41.4g');
  });

  it('uses espresso liquid weight as the initial target for the extraction stage', () => {
    const espressoWithYield: BeanBrewSuggestion = {
      id: 'espresso-yield',
      params: {
        coffee: '18g',
        ratio: '1:2.2',
        liquidWeight: '40g',
        extractionTime: 28,
      },
      stages: [
        {
          pourType: 'extraction',
          label: '萃取',
          water: '36g',
          duration: 28,
          detail: '',
        },
      ],
    };
    const draft = createMethodDraftFromSuggestion(espressoWithYield, {
      isEspresso: true,
    });
    expect(draft.params.water).toBe('40g');
    expect(draft.params.liquidWeight).toBe('40g');
    expect(draft.params.stages.map(stage => stage.water)).toEqual(['40g']);

    const method = createMethodFromSuggestion(espressoWithYield, undefined, {
      isEspresso: true,
    });
    expect(method.params.water).toBe('40g');
    expect(method.params.liquidWeight).toBe('40g');
    expect(method.params.stages[0].water).toBe('40g');
  });

  it('normalizes a stale espresso extraction stage from the ratio-derived yield on load', () => {
    const staleStage: BeanBrewSuggestion = {
      id: 'espresso-stale-stage',
      params: { coffee: '18g', ratio: '1:2.5' },
      stages: [
        {
          pourType: 'extraction',
          label: '萃取',
          water: '36g',
          duration: 28,
          detail: '',
        },
      ],
    };

    const draft = createMethodDraftFromSuggestion(staleStage, {
      isEspresso: true,
    });
    expect(draft.params.liquidWeight).toBe('45g');
    expect(draft.params.water).toBe('45g');
    expect(draft.params.stages[0].water).toBe('45g');
  });

  it('normalizes a stale espresso extraction stage from the saved total water', () => {
    const savedWaterOnly: BeanBrewSuggestion = {
      id: 'espresso-saved-water',
      params: { water: '40' },
      stages: [
        {
          pourType: 'extraction',
          label: '萃取',
          water: '36g',
          duration: 28,
          detail: '',
        },
      ],
    };

    const draft = createMethodDraftFromSuggestion(savedWaterOnly, {
      isEspresso: true,
    });
    expect(draft.params.liquidWeight).toBe('40g');
    expect(draft.params.water).toBe('40g');
    expect(draft.params.stages[0].water).toBe('40g');
  });

  it('applies a four-parameter espresso suggestion with native precision', () => {
    const espresso: Method = {
      name: '浓缩',
      params: {
        coffee: '18g',
        water: '36g',
        ratio: '1:2',
        grindSize: '细',
        temp: '93°C',
        liquidWeight: '36g',
        stages: [
          {
            pourType: 'extraction',
            label: '萃取',
            water: '36g',
            duration: 25,
            detail: '',
          },
        ],
      },
    };
    const applied = applySuggestionToMethod(espresso, {
      id: 'espresso-four-params',
      params: { coffee: '19g', ratio: '1:2.3', temp: '94°C', grindSize: '细' },
    });
    expect(applied.params.water).toBe('43.7g');
    expect(applied.params.liquidWeight).toBe('43.7g');
    expect(applied.params.ratio).toBe('1:2.3');
    expect(applied.params.stages[0].water).toBe('43.7g');
  });
});
