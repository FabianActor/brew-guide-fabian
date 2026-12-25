'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotebookPen, X } from 'lucide-react';

export const QUICK_MEMO_CHANGE_EVENT = 'brewingQuickMemoChange';

const LEGACY_QUICK_MEMO_STORAGE_KEY = 'brewingQuickMemoDraft';

// 只活在当前页面的冲煮会话里：刷新页面后计时状态会丢，速记也一起丢掉。
let quickMemoDraft = '';

// 清掉旧版本留在 sessionStorage 里的速记，避免它在新逻辑下继续“复活”。
if (typeof window !== 'undefined') {
  try {
    window.sessionStorage.removeItem(LEGACY_QUICK_MEMO_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** 只属于本次冲煮会话的速记，不写数据库、不参与同步，也不跨刷新保留。 */
export const readQuickMemoDraft = (): string => quickMemoDraft;

const writeQuickMemoDraft = (text: string) => {
  quickMemoDraft = text;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUICK_MEMO_CHANGE_EVENT));
  }
};

export const clearQuickMemoDraft = () => {
  quickMemoDraft = '';
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUICK_MEMO_CHANGE_EVENT));
  }
};

interface BrewingQuickMemoProps {
  /** 打开速记时暂停计时，避免遮住界面时错过下一步。 */
  onOpen?: () => void;
  wasRunning?: boolean;
}

const BrewingQuickMemo: React.FC<BrewingQuickMemoProps> = ({
  onOpen,
  wasRunning,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [pausedHint, setPausedHint] = useState(false);
  const [hasContent, setHasContent] = useState(false);

  useEffect(() => {
    const syncHasContent = () => setHasContent(Boolean(readQuickMemoDraft()));
    syncHasContent();
    window.addEventListener(QUICK_MEMO_CHANGE_EVENT, syncHasContent);
    return () =>
      window.removeEventListener(QUICK_MEMO_CHANGE_EVENT, syncHasContent);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setText(readQuickMemoDraft());
    setPausedHint(Boolean(wasRunning));
    setIsOpen(true);
    onOpen?.();
  }, [onOpen, wasRunning]);

  const handleChange = (value: string) => {
    setText(value);
    writeQuickMemoDraft(value);
  };

  const handleClose = () => setIsOpen(false);

  const handleClear = () => {
    setText('');
    writeQuickMemoDraft('');
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={
          hasContent ? '打开冲煮速记（已有内容）' : '打开冲煮速记'
        }
        className={`flex h-12 shrink-0 items-center gap-1 rounded-full px-3 text-xs transition-colors sm:h-14 sm:px-4 sm:text-sm ${
          hasContent
            ? 'bg-neutral-200 text-neutral-800 hover:bg-neutral-300 dark:bg-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-600'
            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
        }`}
      >
        <NotebookPen className="h-4 w-4" strokeWidth={1.5} />
        <span>速记</span>
        {hasContent && (
          <span
            className="ml-0.5 h-1.5 w-1.5 rounded-full bg-current"
            aria-hidden="true"
          />
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end justify-center bg-black/30 p-4 backdrop-blur-[2px] sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-label="冲煮速记"
            onClick={event => {
              if (event.target === event.currentTarget) handleClose();
            }}
          >
            <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-neutral-50 p-5 shadow-xl dark:bg-neutral-900">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-medium text-neutral-800 dark:text-neutral-100">
                    冲煮速记
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                    干香、湿香或中途感受都可以先记在这里。结束冲煮时会自动放进本次记录，保存后才清空。
                  </p>
                  {pausedHint && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      打开速记时已暂停计时，记完点击播放键继续。
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="关闭速记"
                  className="-mt-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <textarea
                autoFocus
                value={text}
                onChange={event => handleChange(event.target.value)}
                placeholder="例如：干香有很明显的柑橘和茉莉，湿香偏甜……"
                rows={7}
                className="mt-4 w-full resize-none rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm leading-relaxed text-neutral-800 outline-none placeholder:text-neutral-400 focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />

              <div className="mt-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!text}
                  className="text-xs text-neutral-500 underline-offset-2 hover:underline disabled:opacity-40 dark:text-neutral-400"
                >
                  清空速记
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-full bg-neutral-800 px-5 py-2 text-sm text-neutral-50 transition-colors hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
                >
                  完成
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default BrewingQuickMemo;
