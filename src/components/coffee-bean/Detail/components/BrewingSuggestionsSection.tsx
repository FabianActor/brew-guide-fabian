'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { BeanBrewSuggestion, CoffeeBean } from '@/types/app';
import type { CustomEquipment } from '@/lib/core/config';
import { equipmentList } from '@/lib/core/config';
import type { MethodWithStages } from '@/lib/types/method';
import { useCustomEquipmentStore } from '@/lib/stores/customEquipmentStore';
import { useEquipmentStore } from '@/lib/stores/equipmentStore';
import { createEditableEquipmentFromPreset } from '@/lib/equipment/editableEquipment';
import { isEspressoMachine } from '@/lib/utils/equipmentUtils';
import CustomMethodForm, {
  type CustomMethodFormHandle,
} from '@/components/method/forms/CustomMethodForm';
import PageStackDrawer from '@/components/common/ui/PageStackDrawer';
import { showToast } from '@/components/common/feedback/LightToast';
import {
  modalHistory,
  useMultiStepModalHistory,
} from '@/lib/hooks/useModalHistory';
import {
  createEmptySuggestion,
  createMethodDraftFromSuggestion,
  createSuggestionFromMethod,
  formatSuggestionTargetTime,
  getSuggestionStageTargets,
  SUGGESTION_PARAM_KEYS,
} from '@/lib/brewing/beanSuggestions';

interface BrewingSuggestionsSectionProps {
  bean: CoffeeBean;
  handleUpdateField: (updates: Partial<CoffeeBean>) => Promise<void>;
}

const PARAM_FIELDS: {
  key: (typeof SUGGESTION_PARAM_KEYS)[number];
  label: string;
}[] = [
  { key: 'coffee', label: '粉量' },
  { key: 'ratio', label: '水粉比' },
  { key: 'temp', label: '水温' },
  { key: 'grindSize', label: '研磨度' },
];

const inputClass =
  'w-full border-b border-neutral-300 bg-transparent py-2 text-base text-neutral-800 outline-hidden placeholder:text-neutral-400 focus:border-neutral-800/50 dark:border-neutral-700 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:border-neutral-400';

const SUGGESTION_EDITOR_HISTORY_ID = 'bean-brew-suggestion-editor';
const DEFAULT_DRAWER_CHROME = {
  doneLabel: '下一步',
  doneDisabled: false,
  canGoBack: false,
};

const BrewingSuggestionsSection: React.FC<BrewingSuggestionsSectionProps> = ({
  bean,
  handleUpdateField,
}) => {
  const customEquipments = useCustomEquipmentStore(state => state.equipments);
  const selectedEquipment = useEquipmentStore(state => state.selectedEquipment);
  const suggestions = bean?.brewSuggestions || [];
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<BeanBrewSuggestion | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 切换器具时重挂原生表单，用当前草稿重新生成器具对应的初值。
  const [formRevision, setFormRevision] = useState(0);
  const [currentFormStep, setCurrentFormStep] = useState(1);
  const [drawerChrome, setDrawerChrome] = useState(DEFAULT_DRAWER_CHROME);
  const formRef = useRef<CustomMethodFormHandle>(null);
  const workingMethodRef = useRef<MethodWithStages | null>(null);

  const equipmentOptions = useMemo(
    () => [
      ...equipmentList.map(item => ({ id: item.id, name: item.name })),
      ...customEquipments.map(item => ({ id: item.id, name: item.name })),
    ],
    [customEquipments]
  );

  const resolveEquipmentId = useCallback(
    (value?: string) => {
      const target = value?.trim();
      if (target) {
        return (
          equipmentOptions.find(
            item => item.id === target || item.name === target
          )?.id || target
        );
      }
      if (equipmentOptions.some(item => item.id === selectedEquipment)) {
        return selectedEquipment;
      }
      return equipmentOptions[0]?.id || 'V60';
    },
    [equipmentOptions, selectedEquipment]
  );

  const getEditableEquipment = useCallback(
    (id: string): CustomEquipment => {
      const custom = customEquipments.find(item => item.id === id);
      if (custom) return custom;
      const preset =
        equipmentList.find(item => item.id === id) || equipmentList[0];
      return createEditableEquipmentFromPreset(preset);
    },
    [customEquipments]
  );

  const formEquipment = useMemo(
    () => getEditableEquipment(resolveEquipmentId(draft?.equipment)),
    [draft?.equipment, getEditableEquipment, resolveEquipmentId]
  );

  const initialMethod = useMemo(
    () =>
      draft
        ? createMethodDraftFromSuggestion(draft, {
            isEspresso: isEspressoMachine(formEquipment),
          })
        : undefined,
    [draft, formEquipment]
  );

  const closeEditor = useCallback(() => {
    workingMethodRef.current = null;
    setEditorOpen(false);
    setEditingIndex(null);
    setDraft(null);
    setCurrentFormStep(1);
    setDrawerChrome(DEFAULT_DRAWER_CHROME);
  }, []);

  useMultiStepModalHistory({
    id: SUGGESTION_EDITOR_HISTORY_ID,
    isOpen: editorOpen,
    step: currentFormStep,
    onStepChange: setCurrentFormStep,
    onClose: closeEditor,
  });

  const requestCloseEditor = useCallback(() => {
    modalHistory.back();
  }, []);

  /** 不改变外层名称/器具字段，由原生表单自己维护参数与步骤。 */
  const handleMethodChange = useCallback((method: MethodWithStages) => {
    workingMethodRef.current = method;
  }, []);

  const startAdd = () => {
    workingMethodRef.current = null;
    setEditingIndex(-1);
    setDraft(createEmptySuggestion());
    setFormRevision(version => version + 1);
    setCurrentFormStep(1);
    setDrawerChrome(DEFAULT_DRAWER_CHROME);
    setConfirmDeleteId(null);
    setEditorOpen(true);
  };

  const startEdit = (index: number) => {
    const suggestion = suggestions[index];
    if (!suggestion) return;
    workingMethodRef.current = null;
    setEditingIndex(index);
    setDraft({
      ...suggestion,
      params: { ...suggestion.params },
      stages: suggestion.stages?.map(stage => ({ ...stage })),
    });
    setFormRevision(version => version + 1);
    setCurrentFormStep(1);
    setDrawerChrome(DEFAULT_DRAWER_CHROME);
    setConfirmDeleteId(null);
    setEditorOpen(true);
  };

  const handleEquipmentChange = (equipmentId: string) => {
    if (!draft) return;
    const previousId = resolveEquipmentId(draft.equipment);
    const nextId = resolveEquipmentId(equipmentId);
    const crossingBrewType =
      isEspressoMachine(getEditableEquipment(previousId)) !==
      isEspressoMachine(getEditableEquipment(nextId));
    const workingMethod = workingMethodRef.current;
    let nextDraft: BeanBrewSuggestion = workingMethod
      ? createSuggestionFromMethod(draft, workingMethod)
      : draft;

    if (crossingBrewType) {
      // 手冲与意式的步骤含义不同，切换时保留能通用的参数，按新器具重新填步骤。
      const commonParams: BeanBrewSuggestion['params'] = {};
      for (const key of SUGGESTION_PARAM_KEYS) {
        const value = nextDraft.params[key]?.trim();
        if (value) commonParams[key] = value;
      }
      nextDraft = { ...nextDraft, params: commonParams, stages: undefined };
    }

    workingMethodRef.current = null;
    setDraft({ ...nextDraft, equipment: equipmentId });
    setFormRevision(version => version + 1);
  };

  const handleFormSave = async (method: MethodWithStages) => {
    if (!draft || saving) return;
    const isAdding = editingIndex === -1;
    const normalized = createSuggestionFromMethod(draft, method);
    const next = [...suggestions];
    if (isAdding) {
      next.push(normalized);
    } else if (editingIndex !== null) {
      next[editingIndex] = normalized;
    }

    setSaving(true);
    try {
      await handleUpdateField({ brewSuggestions: next });
      closeEditor();
      showToast({
        type: 'success',
        title: isAdding ? '已添加萃取建议' : '已更新萃取建议',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    await handleUpdateField({
      brewSuggestions: suggestions.filter(item => item.id !== id),
    });
    setConfirmDeleteId(null);
    showToast({ type: 'success', title: '已删除萃取建议' });
  };

  const getEquipmentName = (value?: string) => {
    if (!value) return '跟随当前器具';
    return (
      equipmentOptions.find(item => item.id === value || item.name === value)
        ?.name || value
    );
  };

  const getSuggestionExtras = (suggestion: BeanBrewSuggestion) => {
    const extras: string[] = [];
    if (typeof suggestion.params.extractionTime === 'number') {
      extras.push(`萃取时间：${suggestion.params.extractionTime}秒`);
    }
    if (suggestion.params.liquidWeight?.trim()) {
      extras.push(`液重：${suggestion.params.liquidWeight}`);
    }
    return extras;
  };

  return (
    <>
      <div className="flex items-start">
        <div className="flex w-16 shrink-0 items-center gap-1 pt-0.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">
          <span>萃取建议</span>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          {suggestions.length === 0 && (
            <p className="text-xs leading-relaxed text-neutral-400 dark:text-neutral-500">
              把烘焙商给的冲煮参数或步骤记在这里，选豆后会显示在方案页顶部。
            </p>
          )}

          {suggestions.map((suggestion, index) => {
            const isConfirming = confirmDeleteId === suggestion.id;
            return (
              <div
                key={suggestion.id || index}
                className="rounded-lg border border-neutral-200 bg-neutral-50/60 p-2.5 dark:border-neutral-800 dark:bg-neutral-800/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-neutral-800 dark:text-neutral-100">
                        {suggestion.name || '萃取建议'}
                      </span>
                      <span className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {getEquipmentName(suggestion.equipment)}
                      </span>
                      <span className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {suggestion.stages?.length
                          ? `完整步骤 · ${suggestion.stages.length} 段`
                          : '参数建议'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-300">
                      {PARAM_FIELDS.filter(item =>
                        suggestion.params?.[item.key]?.trim()
                      ).map(item => (
                        <span key={item.key}>
                          {item.label}：{suggestion.params[item.key]}
                        </span>
                      ))}
                      {getSuggestionExtras(suggestion).map(extra => (
                        <span key={extra}>{extra}</span>
                      ))}
                    </div>
                    {suggestion.stages?.length ? (
                      <div className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                        {getSuggestionStageTargets(suggestion.stages)
                          .map(stage =>
                            [
                              stage.label,
                              stage.isWait
                                ? null
                                : `${Number(stage.targetWater.toFixed(1))}g`,
                              formatSuggestionTargetTime(stage.targetTime),
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          )
                          .join(' → ')}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label="编辑萃取建议"
                      onClick={() => startEdit(index)}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="删除萃取建议"
                      onClick={() => handleDelete(suggestion.id)}
                      className={`flex h-7 items-center justify-center gap-1 rounded-full px-1.5 text-[10px] ${
                        isConfirming
                          ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                          : 'text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isConfirming && <span>确认删除</span>}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={startAdd}
            className="flex items-center gap-1 rounded-full border border-dashed border-neutral-300 px-2.5 py-1 text-[11px] text-neutral-500 transition-colors hover:border-neutral-400 hover:text-neutral-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-500 dark:hover:text-neutral-200"
          >
            <Plus className="h-3 w-3" />
            添加萃取建议
          </button>
        </div>
      </div>

      <PageStackDrawer
        isOpen={editorOpen}
        dismissible={false}
        title={editingIndex === -1 ? '添加萃取建议' : '编辑萃取建议'}
        activeKey={`bean-brew-suggestion-${currentFormStep}`}
        canGoBack={drawerChrome.canGoBack}
        backLabel="上一步"
        doneLabel={drawerChrome.doneLabel}
        doneDisabled={drawerChrome.doneDisabled || saving}
        onCancel={requestCloseEditor}
        onBack={requestCloseEditor}
        onDone={() => formRef.current?.done()}
        historyId={SUGGESTION_EDITOR_HISTORY_ID}
      >
        {editorOpen && draft && initialMethod && (
          <div
            data-modal="bean-brew-suggestion-form"
            className="flex min-h-[calc(88vh-76px)] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+32px)]"
          >
            {currentFormStep === 1 && (
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 pt-4 sm:grid-cols-2">
                <label className="block space-y-2">
                  <span className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    建议名称（可选）
                  </span>
                  <input
                    value={draft.name || ''}
                    onChange={event =>
                      setDraft(prev =>
                        prev ? { ...prev, name: event.target.value } : prev
                      )
                    }
                    placeholder="例如：烘焙商推荐 / 冰手冲"
                    className={inputClass}
                  />
                </label>
                <label className="block space-y-2">
                  <span className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    适用器具（可选）
                  </span>
                  <select
                    value={draft.equipment || ''}
                    onChange={event =>
                      handleEquipmentChange(event.target.value)
                    }
                    className={inputClass}
                  >
                    <option value="">跟随当前器具</option>
                    {equipmentOptions.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <CustomMethodForm
              ref={formRef}
              key={formRevision}
              mode="suggestion"
              initialMethod={initialMethod}
              customEquipment={formEquipment}
              enableStageEditing
              chromeMode="drawer"
              currentStep={currentFormStep}
              onStepChange={setCurrentFormStep}
              onChromeChange={setDrawerChrome}
              onSave={handleFormSave}
              onBack={requestCloseEditor}
              onMethodChange={handleMethodChange}
            />
          </div>
        )}
      </PageStackDrawer>
    </>
  );
};

export default BrewingSuggestionsSection;
