import React from 'react';

export type WorkspaceTab = 'library' | 'reader' | 'atlas' | 'memory' | 'lab';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenImport: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'library', label: 'المكتبة' },
  { id: 'reader', label: 'القارئ' },
  { id: 'atlas', label: 'الأطلس' },
  { id: 'memory', label: 'المعجم والذاكرة' },
  { id: 'lab', label: 'المختبر والمحرك' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenImport,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E4DDD0] bg-[#FBF9F5]/95 backdrop-blur-sm dark:border-[#2E2A24] dark:bg-[#121110]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:gap-8 px-3 py-2.5 sm:px-6 sm:py-3.5">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('reader')}
          className="font-editorial-ar text-xl sm:text-2xl font-bold tracking-tight text-[#1C1917] dark:text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer"
        >
          مِداد
        </button>

        {/* Zone 2: Concise single-line navigation tabs */}
        <nav
          aria-label="التنقل الرئيسي"
          className="flex items-center gap-3.5 sm:gap-7 overflow-x-auto py-0.5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#1E3A8A] dark:text-[#93C5FD]'
                    : 'text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-2.5 sm:-bottom-3.5 h-0.5 bg-[#1E3A8A] dark:bg-[#93C5FD]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenImport}
            className="rounded-lg bg-[#1E3A8A] px-2.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-sm font-medium text-white transition-colors hover:bg-[#172D6B] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            استيراد نص
          </button>
        </div>
      </div>
    </header>
  );
};
