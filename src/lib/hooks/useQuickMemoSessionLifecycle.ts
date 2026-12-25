import { useEffect, useRef } from 'react';
import type { BrewingStep } from '@/lib/hooks/useBrewingState';
import { clearQuickMemoDraft } from '@/components/brewing/BrewingQuickMemo';

/**
 * 速记跟随一次冲煮会话，而不是计时器组件或整页的挂载时长：
 * - 回到咖啡豆选择（放弃本次冲煮）时清空；
 * - 直接换了一支豆子开始新会话时清空；
 * - 正常保存/自动完成由对应完成路径清空；
 * - 重计时、暂停、切主标签去看记录再回来都不清空。
 */
export const useQuickMemoSessionLifecycle = (
  brewingStep: BrewingStep,
  selectedCoffeeBean: string | null
) => {
  const previousBeanRef = useRef(selectedCoffeeBean);

  useEffect(() => {
    if (brewingStep === 'coffeeBean') {
      clearQuickMemoDraft();
    }
  }, [brewingStep]);

  useEffect(() => {
    const previousBean = previousBeanRef.current;
    previousBeanRef.current = selectedCoffeeBean;
    if (previousBean && previousBean !== selectedCoffeeBean) {
      clearQuickMemoDraft();
    }
  }, [selectedCoffeeBean]);
};
