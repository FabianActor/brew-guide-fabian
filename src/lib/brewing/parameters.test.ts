import { describe, expect, it } from 'vitest';
import type { Method } from '@/lib/core/config';
import { updateBrewingParameter } from './parameters';

const espresso: Method = {
  name: '浓缩',
  params: {
    coffee: '18g',
    water: '36g',
    ratio: '1:2',
    grindSize: '细',
    temp: '93°C',
    extractionTime: 25,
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

describe('updateBrewingParameter', () => {
  it('uses the native espresso water precision and keeps liquid weight in sync', () => {
    const byRatio = updateBrewingParameter(espresso, 'ratio', '2.3', espresso);
    expect(byRatio.params.water).toBe('41.4g');
    expect(byRatio.params.liquidWeight).toBe('41.4g');
    expect(byRatio.params.ratio).toBe('1:2.3');
    expect(byRatio.params.stages[0].water).toBe('41.4g');

    const byCoffee = updateBrewingParameter(espresso, 'coffee', '20', espresso);
    expect(byCoffee.params.water).toBe('40g');
    expect(byCoffee.params.liquidWeight).toBe('40g');
    expect(byCoffee.params.stages[0].water).toBe('40g');
  });

  it('updates extraction time and liquid weight on the extraction stage too', () => {
    const timed = updateBrewingParameter(espresso, 'time', '32', espresso);
    expect(timed.params.extractionTime).toBe(32);
    expect(timed.params.stages[0].duration).toBe(32);

    const reweighed = updateBrewingParameter(
      espresso,
      'water',
      '45.5',
      espresso
    );
    expect(reweighed.params.water).toBe('45.5g');
    expect(reweighed.params.liquidWeight).toBe('45.5g');
    expect(reweighed.params.ratio).toBe('1:2.5');
    expect(reweighed.params.stages[0].water).toBe('45.5g');
  });
});
