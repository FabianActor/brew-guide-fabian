// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { BeanBrewSuggestion } from '@/types/app';
import BrewingSuggestionList from './BrewingSuggestionList';

const suggestion: BeanBrewSuggestion = {
  id: 'params-only',
  name: '参数建议',
  params: {
    coffee: '15g',
    ratio: '1:15',
    temp: '92°C',
    grindSize: '中细',
  },
};

it('guides a parameter-only suggestion through applying it before choosing a method', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const onApply = vi.fn();
  const render = (activeSuggestionId: string | null) =>
    act(() =>
      root.render(
        <BrewingSuggestionList
          suggestions={[suggestion]}
          equipmentOptions={[]}
          activeSuggestionId={activeSuggestionId}
          onApply={onApply}
        />
      )
    );
  try {
    render(null);
    expect(host.textContent).toContain(
      '先点击「套用到常规方案」，再选下方一个方案，参数会自动套入并联动步骤水量。'
    );
    expect(host.textContent).not.toContain('先选下方一个常规方案');

    const applyButton = Array.from(host.querySelectorAll('button')).find(
      button => button.textContent === '套用到常规方案'
    );
    act(() => applyButton!.click());
    expect(onApply).toHaveBeenCalledWith(suggestion);

    render(suggestion.id);
    expect(host.textContent).toContain(
      '已选择此建议，请选下方一个方案，参数会自动套入并联动步骤水量。'
    );
    expect(host.textContent).not.toContain('先点击「套用到常规方案」');
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
