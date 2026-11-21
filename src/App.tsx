import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Download,
  FileClock,
  GripVertical,
  PanelRightOpen,
  Settings,
  Sparkles,
  UserCircle2,
  Zap,
} from 'lucide-react';
import { AssistantPanel } from './components/AssistantPanel';
import { ExportView } from './components/ExportView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import type { NavigationTab } from './domain/types';
import { AppStateProvider, useAppState } from './state/AppStateContext';

const NAV_ITEMS: { id: NavigationTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Сегодня', shortLabel: 'Сегодня', icon: CalendarDays },
  { id: 'history', label: 'История и отчёты', shortLabel: 'История', icon: FileClock },
  { id: 'export', label: 'Экспорт', shortLabel: 'Экспорт', icon: Download },
  { id: 'settings', label: 'Настройки', shortLabel: 'Настройки', icon: Settings },
];

const AppShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    uiPrefs,
    updateUIPrefs,
    mobileChatOpen,
    setMobileChatOpen,
    authUser,
    syncStatus,
  } = useAppState();

  const [isDragging, setIsDragging] = useState(false);
  const [mobileFullscreen, setMobileFullscreen] = useState(false);
  const dragStartRef = useRef<{ x: number; startWidth: number } | null>(null);

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!dragStartRef.current) return;
      const dx = dragStartRef.current.x - e.clientX;
      const maxAllowed = Math.min(680, Math.round(window.innerWidth * 0.55));
      const nextWidth = Math.max(320, Math.min(maxAllowed, dragStartRef.current.startWidth + dx));
      updateUIPrefs({ assistantWidth: nextWidth });
    },
    [updateUIPrefs],
  );

  const handlePointerUp = useCallback(() => {
    dragStartRef.current = null;
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDragging, handlePointerMove, handlePointerUp]);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    dragStartRef.current = { x: e.clientX, startWidth: uiPrefs.assistantWidth };
    setIsDragging(true);
  };

  const renderView = () => {
    switch (activeTab) {
      case 'today':
        return <TodayView />;
      case 'history':
        return <HistoryView />;
      case 'export':
        return <ExportView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D0F] text-zinc-100">
      {/* Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 h-14 border-b border-[#1E232B] bg-[#0B0D0F]/95 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#B8F935] text-[#0B0D0F] shadow-[0_0_20px_rgba(184,249,53,0.2)]">
            <Zap className="w-4 h-4 fill-current" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-wider uppercase text-zinc-100">
              FAST<span className="text-[#B8F935]">FITNESS</span>
            </div>
            <div className="hidden sm:block text-[10px] text-zinc-500 tracking-wide">
              FastFitnessAssistent · без рекламы
            </div>
          </div>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1 rounded-xl bg-[#121519] border border-[#20252E] p-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1D222B] text-[#B8F935]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {/* Clean Account Button */}
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#121519] border border-[#22272F] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 transition-colors cursor-pointer"
          >
            <UserCircle2 className="w-3.5 h-3.5 text-[#B8F935]" />
            <span className="max-w-[110px] truncate">
              {authUser ? authUser.name : 'Войти'}
            </span>
            {authUser && syncStatus === 'synced' && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#B8F935]" />
            )}
          </button>

          {/* Desktop Split-View Toggle */}
          <button
            type="button"
            onClick={() =>
              updateUIPrefs({ assistantOpenDesktop: !uiPrefs.assistantOpenDesktop })
            }
            className={`hidden lg:inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              uiPrefs.assistantOpenDesktop
                ? 'bg-[#B8F935]/12 border-[#B8F935]/40 text-[#B8F935]'
                : 'bg-[#15191F] border-[#262C36] text-zinc-300 hover:border-[#B8F935]/50'
            }`}
          >
            {uiPrefs.assistantOpenDesktop ? (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ассистент открыт</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="w-3.5 h-3.5 text-[#B8F935]" />
                <span>Открыть ассистента</span>
              </>
            )}
          </button>

          {/* Mobile quick open button in header too */}
          <button
            type="button"
            onClick={() => setMobileChatOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 rounded-xl bg-[#B8F935] text-[#0B0D0F] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Чат</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Main Content Pane */}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 py-5 pb-24 lg:pb-8">
          <div className="max-w-4xl mx-auto">{renderView()}</div>
        </main>

        {/* Desktop Resizable Split-View Assistant */}
        {uiPrefs.assistantOpenDesktop && (
          <div className="no-print hidden lg:flex shrink-0 h-[calc(100vh-3.5rem)] sticky top-14">
            {/* Drag Resize Handle */}
            <div
              onPointerDown={startResize}
              role="separator"
              aria-orientation="vertical"
              aria-label="Изменить ширину панели ассистента"
              title="Потяните, чтобы изменить ширину чата"
              className={`w-2.5 flex items-center justify-center cursor-col-resize select-none transition-colors group border-l border-[#1E232B] ${
                isDragging ? 'bg-[#B8F935]/20' : 'bg-[#0E1013] hover:bg-[#191E24]'
              }`}
            >
              <GripVertical
                className={`w-3.5 h-3.5 transition-colors ${
                  isDragging
                    ? 'text-[#B8F935]'
                    : 'text-zinc-600 group-hover:text-[#B8F935]'
                }`}
              />
            </div>

            {/* Resizable Chat Panel */}
            <aside
              style={{ width: `${uiPrefs.assistantWidth}px` }}
              className="h-full shrink-0 border-l border-[#22272F]"
            >
              <AssistantPanel mode="desktop" />
            </aside>
          </div>
        )}
      </div>

      {/* Mobile Floating Chat Trigger (only when sheet is closed) */}
      {!mobileChatOpen && (
        <button
          type="button"
          onClick={() => setMobileChatOpen(true)}
          className="no-print lg:hidden fixed right-4 bottom-20 z-30 flex items-center gap-2 rounded-full bg-[#B8F935] text-[#0B0D0F] px-4 py-3 text-xs font-bold shadow-[0_8px_30px_rgba(184,249,53,0.3)] active:scale-95 transition-transform cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>ИИ-ассистент</span>
        </button>
      )}

      {/* Mobile Bottom Sheet / Fullscreen Chat Drawer */}
      {mobileChatOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            onClick={() => setMobileChatOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div
            className={`relative z-10 w-full bg-[#111418] border-t border-[#2A313C] overflow-hidden shadow-2xl transition-all ${
              mobileFullscreen
                ? 'h-[100dvh] rounded-none'
                : 'h-[82dvh] rounded-t-3xl'
            }`}
          >
            {!mobileFullscreen && (
              <div className="flex justify-center pt-2 pb-1 bg-[#111418]">
                <div className="w-10 h-1 rounded-full bg-zinc-700" />
              </div>
            )}
            <div className={mobileFullscreen ? 'h-full' : 'h-[calc(100%-16px)]'}>
              <AssistantPanel
                mode="mobile"
                onCloseMobile={() => setMobileChatOpen(false)}
                mobileFullscreen={mobileFullscreen}
                onToggleMobileFullscreen={() => setMobileFullscreen((v) => !v)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#0E1115]/95 backdrop-blur-md border-t border-[#1E232B] grid grid-cols-4 px-2">
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#B8F935]' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
};

export default App;
