import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Crown,
  Download,
  FileClock,
  GripVertical,
  Moon,
  Settings,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { AmbientBackground } from './components/AmbientBackground';
import { AssistantPanel } from './components/AssistantPanel';
import { BrandLogo } from './components/BrandLogo';
import { ExportView } from './components/ExportView';
import { HistoryView } from './components/HistoryView';
import { LandingPage } from './components/LandingPage';
import { ProModal } from './components/ProModal';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import type { NavigationTab } from './domain/types';
import { AppStateProvider, useAppState } from './state/AppStateContext';

const PRIMARY_NAV: {
  id: Exclude<NavigationTab, 'settings'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'today', label: 'Сегодня', icon: CalendarDays },
  { id: 'history', label: 'История', icon: FileClock },
  { id: 'export', label: 'Экспорт', icon: Download },
];

const AppShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    uiPrefs,
    updateUIPrefs,
    toggleTheme,
    mobileChatOpen,
    setMobileChatOpen,
    setProModalOpen,
    isPro,
    authUser,
    authLoading,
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

  const handleToggleChat = () => {
    if (window.innerWidth < 1024) {
      setMobileChatOpen(!mobileChatOpen);
    } else {
      updateUIPrefs({ assistantOpenDesktop: !uiPrefs.assistantOpenDesktop });
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center">
        <AmbientBackground variant="landing" />
        <div className="relative z-10 animate-pulse-soft">
          <BrandLogo size="lg" />
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <LandingPage />;
  }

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
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-canvas text-ink relative">
      <AmbientBackground variant="app" />

      {/* Clean, balanced Top Header (fits 320px portrait mobile through zoomed desktop without overflow) */}
      <header
        className="no-print sticky top-0 z-30 h-16 w-full max-w-full border-b border-line backdrop-blur-md px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--ff-header)' }}
      >
        {/* Left: Brand */}
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className="cursor-pointer focus:outline-none shrink-0 min-w-0"
          aria-label="FastFitnessAssistant"
        >
          <BrandLogo size="sm" textVisibility="app-header" />
        </button>

        {/* Center: Clean 3-section pill (Desktop) */}
        <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-xl bg-card-inner border border-line p-1 shrink-0">
          {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 lg:gap-2 h-8 px-2.5 lg:px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-card-elevated text-accent-text shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Prominent AI-chat + PRO + Theme + User & Settings Icon */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          {/* Prominent AI-chat button */}
          <button
            type="button"
            onClick={handleToggleChat}
            className={`inline-flex items-center gap-1.5 sm:gap-2 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
              uiPrefs.assistantOpenDesktop
                ? 'bg-accent text-accent-ink shadow-[0_4px_18px_rgba(184,249,53,0.28)] hover:bg-accent-hover'
                : 'bg-accent text-accent-ink shadow-[0_6px_22px_rgba(184,249,53,0.34)] hover:bg-accent-hover'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>AI-чат</span>
          </button>

          {/* Unobtrusive PRO button */}
          <button
            type="button"
            onClick={() => setProModalOpen(true)}
            className={`inline-flex items-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
              isPro
                ? 'bg-accent-soft border-accent-border text-accent-text'
                : 'bg-card-inner border-line text-ink-secondary hover:text-ink hover:border-accent-border'
            }`}
            title={isPro ? 'PRO-версия активна' : 'Узнать о PRO-версии'}
          >
            <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>PRO</span>
          </button>

          {/* Theme icon */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-card-inner border border-line text-ink-muted hover:text-ink hover:border-line-strong transition-colors cursor-pointer shrink-0"
            title={uiPrefs.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            aria-label="Переключить тему"
          >
            {uiPrefs.theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {/* User name (shown on wide xl+ screens so it never clips when zoomed) + Settings icon */}
          <div className="flex items-center rounded-xl bg-card-inner border border-line p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              title={authUser.name}
            >
              <User className="w-4 h-4 text-accent-text shrink-0" />
              <span className="max-w-[84px] truncate">{authUser.name}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-card-elevated text-accent-text'
                  : 'text-ink-muted hover:text-ink hover:bg-card-elevated'
              }`}
              title={`Настройки (${authUser.name})`}
              aria-label="Настройки"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="relative z-10 flex-1 flex min-h-0 min-w-0 w-full">
        <main className="flex-1 min-w-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-8">
          <div key={activeTab} className="max-w-4xl mx-auto min-w-0 animate-fade-up">
            {renderView()}
          </div>
        </main>

        {/* Desktop Resizable Split-View Chat */}
        {uiPrefs.assistantOpenDesktop && (
          <div className="no-print hidden lg:flex shrink-0 h-[calc(100vh-4rem)] sticky top-16">
            <div
              onPointerDown={startResize}
              role="separator"
              aria-orientation="vertical"
              aria-label="Изменить ширину чата"
              title="Потяните, чтобы изменить ширину чата"
              className={`w-2.5 flex items-center justify-center cursor-col-resize select-none transition-colors group border-l border-line ${
                isDragging ? 'bg-accent-soft' : 'bg-canvas/70 hover:bg-card-elevated'
              }`}
            >
              <GripVertical
                className={`w-3.5 h-3.5 transition-colors ${
                  isDragging ? 'text-accent-text' : 'text-ink-faint group-hover:text-accent-text'
                }`}
              />
            </div>

            <aside
              style={{ width: `${uiPrefs.assistantWidth}px` }}
              className="h-full shrink-0 border-l border-line"
            >
              <AssistantPanel mode="desktop" />
            </aside>
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet / Fullscreen Chat Drawer (opened from header AI-чат button; no floating button) */}
      {mobileChatOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            onClick={() => setMobileChatOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />
          <div
            className={`relative z-10 w-full bg-card-solid border-t border-line overflow-hidden shadow-2xl transition-all ${
              mobileFullscreen ? 'h-[100dvh] rounded-none' : 'h-[82dvh] rounded-t-3xl'
            }`}
          >
            {!mobileFullscreen && (
              <div className="flex justify-center pt-2 pb-1 bg-card-solid">
                <div className="w-10 h-1 rounded-full bg-line-strong" />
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

      {/* Mobile Bottom Navigation (3 clean primary sections) */}
      <nav
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-16 backdrop-blur-md border-t border-line grid grid-cols-3 px-2"
        style={{ backgroundColor: 'var(--ff-header)' }}
      >
        {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-accent-text' : 'text-ink-faint hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
      {/* PRO Modal (only opens when user clicks PRO) */}
      <ProModal />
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
