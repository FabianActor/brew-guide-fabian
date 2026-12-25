// @vitest-environment jsdom
import React, { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { CustomEquipment, Method } from '@/lib/core/config';
import type { MethodWithStages } from '@/lib/types/method';
import { createMethodDraftFromSuggestion } from '@/lib/brewing/beanSuggestions';
import CustomMethodForm, {
  type CustomMethodFormHandle,
} from './CustomMethodForm';

const equipment: CustomEquipment = {
  id: 'v60',
  name: 'V60',
  isCustom: true,
  animationType: 'v60',
};
const method: Method = {
  id: 'recipe',
  name: 'Original',
  params: {
    coffee: '15g',
    water: '225g',
    ratio: '1:15',
    grindSize: '中',
    temp: '93°C',
    stages: [],
  },
};

it.each([undefined, method])(
  'keeps the typed name when the equipment refreshes',
  initialMethod => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const host = document.createElement('div');
    const root = createRoot(host);
    const onSave = vi.fn();
    const onBack = vi.fn();
    const render = (current: CustomEquipment) =>
      act(() =>
        root.render(
          <CustomMethodForm
            customEquipment={current}
            initialMethod={initialMethod}
            onSave={onSave}
            onBack={onBack}
          />
        )
      );
    try {
      render(equipment);
      const input = host.querySelector('input')!;
      act(() => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value'
        )!.set!.call(input, 'My recipe');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      expect(input.value).toBe('My recipe');
      render({ ...equipment });
      expect(host.querySelector('input')?.value).toBe('My recipe');
      expect(onSave).not.toHaveBeenCalled();
      expect(onBack).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  }
);

it('keeps recipe water as the target and scales partial suggestion stages like the native form', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const onMethodChange = vi.fn<(method: MethodWithStages) => void>();
  const initialMethod = createMethodDraftFromSuggestion({
    id: 'partial-pour',
    params: { coffee: '15g', ratio: '1:15', temp: '92°C', grindSize: '中细' },
    stages: [
      {
        pourType: 'circle',
        label: '第一段',
        water: '30g',
        duration: 10,
        detail: '',
      },
      {
        pourType: 'circle',
        label: '第二段',
        water: '50g',
        duration: 20,
        detail: '',
      },
    ],
  });
  const changeNumberInput = (input: HTMLInputElement, value: string) => {
    act(() => {
      input.focus();
      input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  try {
    act(() =>
      root.render(
        <CustomMethodForm
          customEquipment={{ ...equipment, animationType: 'v60' }}
          initialMethod={initialMethod}
          mode="suggestion"
          onSave={vi.fn()}
          onBack={vi.fn()}
          onMethodChange={onMethodChange}
        />
      )
    );
    expect(initialMethod.params.water).toBe('225g');
    const inputs = Array.from(
      host.querySelectorAll<HTMLInputElement>('input[type="number"]')
    );
    expect(inputs.map(input => input.value)).toEqual(['15', '15', '92']);

    changeNumberInput(inputs[0], '18');
    const afterCoffee = onMethodChange.mock.calls.at(-1)?.[0];
    expect(afterCoffee?.params.water).toBe('270g');
    expect(afterCoffee?.params.stages.map(stage => stage.water)).toEqual([
      '36g',
      '60g',
    ]);

    changeNumberInput(inputs[1], '16');
    const afterRatio = onMethodChange.mock.calls.at(-1)?.[0];
    expect(afterRatio?.params.water).toBe('288g');
    expect(afterRatio?.params.stages.map(stage => stage.water)).toEqual([
      '38g',
      '64g',
    ]);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it('saves an unchanged loaded espresso suggestion with the normalized liquid weight', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const formRef = createRef<CustomMethodFormHandle>();
  const onSave = vi.fn();
  const initialMethod = createMethodDraftFromSuggestion(
    {
      id: 'espresso-loaded-boundary',
      name: '浓缩边界',
      params: {
        coffee: '18g',
        ratio: '1:2.2',
        liquidWeight: '40g',
        temp: '93°C',
        grindSize: '细',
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
    },
    { isEspresso: true }
  );
  try {
    act(() =>
      root.render(
        <CustomMethodForm
          ref={formRef}
          customEquipment={{
            ...equipment,
            id: 'espresso',
            name: '意式机',
            animationType: 'espresso',
          }}
          initialMethod={initialMethod}
          mode="suggestion"
          chromeMode="drawer"
          currentStep={2}
          onStepChange={vi.fn()}
          onSave={onSave}
          onBack={vi.fn()}
        />
      )
    );

    act(() => formRef.current?.done());

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0] as MethodWithStages;
    expect(saved.params.liquidWeight).toBe('40g');
    expect(saved.params.water).toBe('40g');
    expect(saved.params.stages[0].water).toBe('40g');
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it('validates steps as a complete recipe before the suggestion drawer saves', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const formRef = createRef<CustomMethodFormHandle>();
  const onSave = vi.fn();
  const initialMethod = createMethodDraftFromSuggestion({
    id: 'incomplete-pour',
    params: { coffee: '15g', ratio: '1:15', temp: '92°C', grindSize: '' },
    stages: [
      {
        pourType: 'circle',
        label: '第一段',
        water: '30g',
        duration: 10,
        detail: '',
      },
    ],
  });
  try {
    act(() =>
      root.render(
        <CustomMethodForm
          ref={formRef}
          customEquipment={equipment}
          initialMethod={initialMethod}
          mode="suggestion"
          chromeMode="drawer"
          currentStep={2}
          onStepChange={vi.fn()}
          onSave={onSave}
          onBack={vi.fn()}
        />
      )
    );

    act(() => formRef.current?.done());

    expect(initialMethod.params.grindSize).toBe('');
    expect(onSave).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
