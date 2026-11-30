import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  Home,
  CalendarCheck2,
  Clock,
  Bell,
  BellRing,
  ArrowLeftRight,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Categoria, ConfigRow, Conteudos, Horario, LangCode, Message, Task, Volunteer } from './types';
import { TRANSLATIONS, type TranslationKeys } from './i18n/translations';
import { KMC_LOGO_PATH } from './constants/programa';
import { getTable, isPendenteVol, patchTarefa, postSeguro, subscribeToRealtimeChanges } from './services/supabase';
import { lsGet, lsRemove, lsSet } from './utils/storage';
import { playBellChime, unlockAudioContext } from './utils/soundAlert';
import { messageBelongsToVolunteer, normalizeText, taskBelongsToVolunteer } from './utils/volunteerScope';
import { EntryView } from './components/EntryView';
import { PendingView } from './components/PendingView';
import { DashboardView } from './components/DashboardView';
import { FlagIcon } from './components/FlagIcon';
import { AdminView } from './components/AdminView';
import { PortalEntryView } from './components/PortalEntryView';

type AppMode = 'portal' | 'admin' | 'volunteer';

function detectModeFromLocation(): AppMode {
  if (typeof window === 'undefined') return 'portal';
  const path = window.location.pathname.toLowerCase();
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  if (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    search.get('admin') === '1' ||
    search.get('mode') === 'admin' ||
    hash === '#admin'
  ) {
    return 'admin';
  }
  if (
    path === '/voluntario' ||
    path.startsWith('/voluntario/') ||
    search.get('vol') === '1' ||
    search.get('mode') === 'voluntario' ||
    hash === '#voluntario'
  ) {
    return 'volunteer';
  }
  return 'portal';
}

type ActiveTab = 'inicio' | 'tarefas' | 'horarios' | 'mensagens';

const LANG_OPTIONS: { code: LangCode; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'ca', name: 'Català' },
];

export default function App() {
  const [lang, setLang] = useState<LangCode>(() => {
    const saved = lsGet('kmc_lang');
    if (saved === 'pt' || saved === 'es' || saved === 'en' || saved === 'ca') return saved;
    return 'pt';
  });

  const [volId, setVolId] = useState<string>(() => lsGet('kmc_vol_id') || '');
  const [volNome, setVolNome] = useState<string>(() => lsGet('kmc_vol_nome') || '');
  const [pendingId, setPendingId] = useState<string>(() => lsGet('kmc_vol_pendente_id') || '');
  const [pendingNome, setPendingNome] = useState<string>(
    () => lsGet('kmc_vol_pendente_nome') || ''
  );

  const [appMode, setAppMode] = useState<AppMode>(() => detectModeFromLocation());
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [conteudos, setConteudos] = useState<Conteudos>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');
  const [syncError, setSyncError] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = lsGet('kmc_sound_enabled');
    return saved !== 'false';
  });
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [newMessageBanner, setNewMessageBanner] = useState<Message | null>(null);

  const knownMsgIdsRef = useRef<Set<string> | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const activeScopeRef = useRef<{
    volId: string;
    volunteer: Volunteer | null;
    isDashboardVisible: boolean;
  }>({ volId: '', volunteer: null, isDashboardVisible: false });

  const t = useCallback(
    (key: TranslationKeys): string => {
      return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.pt[key] ?? key;
    },
    [lang]
  );

  const handleSetLang = (next: LangCode) => {
    setLang(next);
    lsSet('kmc_lang', next);
  };

  const handleToggleSound = () => {
    unlockAudioContext();
    const next = !soundEnabled;
    setSoundEnabled(next);
    lsSet('kmc_sound_enabled', String(next));
    if (next) {
      void playBellChime();
    }
  };

  useEffect(() => {
    const unlock = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [v, ta, cat, m, h, cfg] = await Promise.all([
        getTable<Volunteer>('voluntarios').catch(() => []),
        getTable<Task>('tarefas').catch(() => []),
        getTable<Categoria>('categoria').catch(() => []),
        getTable<Message>('mensagens').catch(() => []),
        getTable<Horario>('horarios').catch(() => []),
        getTable<ConfigRow>('configuracoes').catch(() => []),
      ]);

      setVolunteers(v);
      setTasks(ta);
      setCategories(cat);
      setMessages(m);
      setHorarios(h);
      setSyncError(false);
      setLastSyncTime(
        new Date().toLocaleTimeString('pt-PT', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );

      // Detect new arriving messages belonging ONLY to the active logged-in volunteer
      const incomingIds = m.map((item) => String(item.id));
      if (knownMsgIdsRef.current === null) {
        knownMsgIdsRef.current = new Set(incomingIds);
      } else {
        const newlyArrived = m.filter((item) => !knownMsgIdsRef.current?.has(String(item.id)));
        if (newlyArrived.length > 0) {
          newlyArrived.forEach((item) => knownMsgIdsRef.current?.add(String(item.id)));
          const scope = activeScopeRef.current;
          if (scope.isDashboardVisible) {
            const newlyArrivedForMe = newlyArrived.filter(
              (item) =>
                item.type !== 'vol_admin' &&
                messageBelongsToVolunteer(item, scope.volunteer, scope.volId)
            );
            if (newlyArrivedForMe.length > 0) {
              setUnreadCount((prev) => prev + newlyArrivedForMe.length);
              setNewMessageBanner(newlyArrivedForMe[0]);
              if (soundEnabledRef.current) {
                void playBellChime();
              }
            }
          }
        }
      }

      const parsedConteudos: Conteudos = {};
      cfg.forEach((row) => {
        if (row.chave) parsedConteudos[row.chave] = row.valor;
      });
      setConteudos(parsedConteudos);

      // Auto-promote if pending volunteer was approved by Admin
      const currentPendId = lsGet('kmc_vol_pendente_id');
      if (currentPendId) {
        const match = v.find((item) => String(item.id) === String(currentPendId));
        if (match && !isPendenteVol(match)) {
          lsRemove('kmc_vol_pendente_id');
          lsRemove('kmc_vol_pendente_nome');
          const approvedId = String(match.id);
          const approvedName = match.nome || match.name || '';
          lsSet('kmc_vol_id', approvedId);
          lsSet('kmc_vol_nome', approvedName);
          setPendingId('');
          setPendingNome('');
          setVolId(approvedId);
          setVolNome(approvedName);
        }
      }
    } catch {
      setSyncError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const unsubscribeRealtime = subscribeToRealtimeChanges(() => {
      void loadAll();
    });
    const handleVisibilityOrFocus = () => {
      if (!document.hidden) {
        void loadAll();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void loadAll();
      }
    }, 5000);

    return () => {
      unsubscribeRealtime();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(interval);
    };
  }, [loadAll]);

  useEffect(() => {
    const onPopState = () => {
      setAppMode(detectModeFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateMode = useCallback((next: AppMode) => {
    setAppMode(next);
    if (typeof window !== 'undefined') {
      const targetUrl =
        next === 'admin' ? '/admin' : next === 'volunteer' ? '/voluntario' : '/';
      if (window.location.pathname !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const activeVolunteer = useMemo<Volunteer | null>(() => {
    if (!volId) return null;
    if (volId.startsWith('nome:')) {
      const n = normalizeText(volId.slice(5));
      const real = volunteers.find(
        (x) => normalizeText(x.nome || x.name) === n
      );
      return real || { id: volId, nome: volId.slice(5), funcao: 'Voluntário' };
    }
    return volunteers.find((x) => String(x.id) === String(volId)) || null;
  }, [volId, volunteers]);

  const isPendingScreen = useMemo(() => {
    if (pendingId) {
      const vPend = volunteers.find((x) => String(x.id) === String(pendingId));
      if (!vPend || isPendenteVol(vPend)) return true;
    }
    if (volId && volunteers.length > 0) {
      const vPend = volunteers.find((x) => String(x.id) === String(volId));
      if (vPend && isPendenteVol(vPend)) return true;
    }
    return false;
  }, [pendingId, volId, volunteers]);

  const isDashboardVisible = Boolean(volId) && !isPendingScreen;

  activeScopeRef.current = {
    volId,
    volunteer: activeVolunteer,
    isDashboardVisible,
  };

  useEffect(() => {
    if (
      !loading &&
      volunteers.length > 0 &&
      volId &&
      !volId.startsWith('nome:') &&
      !pendingId &&
      !activeVolunteer
    ) {
      lsRemove('kmc_vol_id');
      lsRemove('kmc_vol_nome');
      setVolId('');
      setVolNome('');
      setUnreadCount(0);
      setNewMessageBanner(null);
    }
  }, [loading, volunteers.length, volId, pendingId, activeVolunteer]);

  const resetVolunteerNotifications = useCallback(() => {
    setUnreadCount(0);
    setNewMessageBanner(null);
    knownMsgIdsRef.current = new Set(messages.map((item) => String(item.id)));
  }, [messages]);

  const handleEnterVolunteer = (id: string, nome: string) => {
    lsRemove('kmc_vol_pendente_id');
    lsRemove('kmc_vol_pendente_nome');
    lsSet('kmc_vol_id', id);
    if (nome) lsSet('kmc_vol_nome', nome);
    setPendingId('');
    setPendingNome('');
    setVolId(id);
    setVolNome(nome);
    setActiveTab('inicio');
    resetVolunteerNotifications();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnterPending = (id: string, nome: string) => {
    lsSet('kmc_vol_pendente_id', id);
    lsSet('kmc_vol_pendente_nome', nome);
    lsSet('kmc_vol_id', id);
    setPendingId(id);
    setPendingNome(nome);
    setVolId(id);
    setVolNome(nome);
    resetVolunteerNotifications();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchVolunteer = () => {
    lsRemove('kmc_vol_id');
    lsRemove('kmc_vol_nome');
    lsRemove('kmc_vol_pendente_id');
    lsRemove('kmc_vol_pendente_nome');
    setVolId('');
    setVolNome('');
    setPendingId('');
    setPendingNome('');
    setActiveTab('inicio');
    resetVolunteerNotifications();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCheckApproval = async (): Promise<'approved' | 'pending' | 'error'> => {
    try {
      const latestVols = await getTable<Volunteer>('voluntarios');
      setVolunteers(latestVols);
      const idToCheck = lsGet('kmc_vol_pendente_id') || lsGet('kmc_vol_id') || pendingId || volId;
      let match: Volunteer | undefined;
      if (idToCheck.startsWith('nome:')) {
        const n = normalizeText(idToCheck.slice(5));
        match = latestVols.find(
          (x) => normalizeText(x.nome || x.name) === n
        );
      } else {
        match = latestVols.find((x) => String(x.id) === String(idToCheck));
      }

      if (match && !isPendenteVol(match)) {
        const approvedId = String(match.id);
        const approvedNome = match.nome || match.name || '';
        lsRemove('kmc_vol_pendente_id');
        lsRemove('kmc_vol_pendente_nome');
        lsSet('kmc_vol_id', approvedId);
        lsSet('kmc_vol_nome', approvedNome);
        setPendingId('');
        setPendingNome('');
        setVolId(approvedId);
        setVolNome(approvedNome);
        return 'approved';
      }
      return 'pending';
    } catch {
      return 'error';
    }
  };

  const handleMarkTask = async (id: string | number, done: boolean) => {
    const target = tasks.find((tk) => String(tk.id) === String(id));
    if (!target || !taskBelongsToVolunteer(target, activeVolunteer, volId)) {
      throw new Error('Unauthorized task scope');
    }
    const updatedTask = await patchTarefa(id, {
      status: done ? 'concluida' : 'pendente',
      concluida: done,
    });
    setTasks((prev) =>
      prev.map((item) => (String(item.id) === String(updatedTask.id) ? updatedTask : item))
    );
    await loadAll();
  };

  const handleSendVolunteerNote = async (text: string, taskTitle?: string) => {
    const clean = text.trim();
    if (!clean) return;
    const senderName = activeVolunteer?.nome || activeVolunteer?.name || volNome || 'Voluntário';
    const resolvedId =
      activeVolunteer && !String(activeVolunteer.id).startsWith('nome:')
        ? activeVolunteer.id
        : null;
    const body = taskTitle ? `[${taskTitle}] ${clean}` : clean;
    await postSeguro('mensagens', {
      volunteer_id: resolvedId,
      recipient_name: senderName,
      message: body,
      content: body,
      is_group: false,
      type: 'vol_admin',
    });
    await loadAll();
  };

  const handleSeenMessages = useCallback(() => {
    setUnreadCount(0);
    setNewMessageBanner(null);
  }, []);

  const scrollToSection = (sectionId: string, tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'mensagens') {
      handleSeenMessages();
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (appMode === 'portal') {
    const activeVolsCount = volunteers.filter((v) => !isPendenteVol(v)).length;
    const pendingVolsCount = volunteers.filter((v) => isPendenteVol(v)).length;
    return (
      <PortalEntryView
        lang={lang}
        activeVolunteersCount={activeVolsCount}
        pendingVolunteersCount={pendingVolsCount}
        onSetLang={handleSetLang}
        onEnterAdmin={() => navigateMode('admin')}
        onEnterVolunteer={() => navigateMode('volunteer')}
      />
    );
  }

  if (appMode === 'admin') {
    return (
      <AdminView
        volunteers={volunteers}
        tasks={tasks}
        categories={categories}
        messages={messages}
        horarios={horarios}
        conteudos={conteudos}
        lang={lang}
        lastSyncTime={lastSyncTime}
        syncError={syncError}
        onSetLang={handleSetLang}
        onReload={loadAll}
        onSwitchToVolunteerApp={() => navigateMode('volunteer')}
        onSwitchToPortal={() => navigateMode('portal')}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#F6F5F3] text-[#1E2E2E]">
      {/* Sticky Top Bar (compact 56px, 3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#3E7480] text-white pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <img
              src={KMC_LOGO_PATH}
              alt="Budisme Kadampa NKT-IKBU Barcelona"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg bg-[#F6F6F6] object-contain p-0.5"
            />
            <span className="font-display text-base font-bold tracking-tight text-white">
              KMC Barcelona
            </span>
          </a>

          {/* Zone 2: Concise single-line desktop nav links when dashboard is active */}
          {isDashboardVisible ? (
            <nav className="hidden items-center gap-6 text-sm font-medium text-white/85 md:flex">
              <button
                type="button"
                onClick={() => scrollToSection('volMyCard', 'inicio')}
                className="shrink-0 cursor-pointer whitespace-nowrap hover:text-white hover:underline"
              >
                {t('navInicio')}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyTasks', 'tarefas')}
                className="shrink-0 cursor-pointer whitespace-nowrap hover:text-white hover:underline"
              >
                {t('navTarefas')}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyHorarios', 'horarios')}
                className="shrink-0 cursor-pointer whitespace-nowrap hover:text-white hover:underline"
              >
                {t('navHorarios')}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap hover:text-white hover:underline"
              >
                {unreadCount > 0 ? (
                  <BellRing className="h-4 w-4 text-[#FAB80E]" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
                <span>{t('navMensagens')}</span>
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-bold text-[#FAB80E] tabular-nums">
                    ({unreadCount})
                  </span>
                )}
              </button>
            </nav>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* Zone 3: Volunteer Switch Action */}
          <div className="flex shrink-0 items-center gap-2">
            {volId && (
              <button
                type="button"
                onClick={handleSwitchVolunteer}
                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/25"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                <span>{t('trocar')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main
        className={`mx-auto max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6 ${
          isDashboardVisible ? 'pb-24 md:pb-12' : 'pb-12'
        }`}
      >
        {/* Scrollable Toolbar: Language Switcher + Refresh */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1 rounded-xl border border-[#E6DDD6] bg-white p-1"
          >
            {LANG_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  title={opt.name}
                  aria-label={opt.name}
                  aria-pressed={active}
                  onClick={() => handleSetLang(opt.code)}
                  className={`flex min-h-[40px] min-w-[46px] cursor-pointer items-center justify-center rounded-lg px-2.5 py-1.5 transition-colors ${
                    active
                      ? 'bg-[#3E7480] shadow-xs'
                      : 'hover:bg-[#F6F5F3]'
                  }`}
                >
                  <FlagIcon code={opt.code} />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              title={soundEnabled ? t('soundOn') : t('soundOff')}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                soundEnabled
                  ? 'border-[#3E7480]/30 bg-[#EAF2F4] text-[#1E2E2E] hover:bg-[#dce9ec]'
                  : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:bg-[#FFFBF2]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 shrink-0 text-[#3E7480]" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0 text-[#6B7E80]" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? t('soundOn') : t('soundOff')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => loadAll()}
              disabled={refreshing}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-bold text-[#1E2E2E] transition-colors hover:bg-[#FFFBF2] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#3E7480] ${refreshing ? 'animate-spin' : ''}`} />
              <span>{t('atualizar')}</span>
            </button>
          </div>
        </div>

        {/* Incoming New Message Alert Banner */}
        {isDashboardVisible && newMessageBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 flex flex-col gap-3 rounded-2xl border-2 border-[#FAB80E] bg-[#FFFBF2] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAB80E]/20 text-[#8A6200]">
                <BellRing className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1E2E2E]">{t('newMessageTitle')}</p>
                <p className="mt-0.5 truncate text-xs text-[#435659]">
                  <span className="font-semibold">
                    {newMessageBanner.recipient_name || t('groupFallback')}:{' '}
                  </span>
                  {newMessageBanner.message || newMessageBanner.content || ''}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
                className="min-h-[40px] cursor-pointer whitespace-nowrap rounded-xl bg-[#3E7480] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#34636e]"
              >
                {t('viewMessages')}
              </button>
              <button
                type="button"
                aria-label={t('dismiss')}
                onClick={handleSeenMessages}
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-[#E6DDD6] bg-white text-[#5A6E71] hover:bg-[#F6F5F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Route States: Entry vs Pending vs Dashboard */}
        {!volId && !isPendingScreen && (
          <EntryView
            volunteers={volunteers}
            loading={loading}
            t={t}
            onEnterVolunteer={handleEnterVolunteer}
            onEnterPending={handleEnterPending}
            onReload={loadAll}
          />
        )}

        {isPendingScreen && (
          <PendingView
            pendingName={pendingNome || volNome}
            t={t}
            onCheckApproval={handleCheckApproval}
            onBack={handleSwitchVolunteer}
          />
        )}

        {isDashboardVisible && (
          <DashboardView
            volunteer={activeVolunteer}
            volId={volId}
            tasks={tasks}
            horarios={horarios}
            messages={messages}
            conteudos={conteudos}
            lang={lang}
            t={t}
            unreadCount={unreadCount}
            onSeenMessages={handleSeenMessages}
            onMarkTask={handleMarkTask}
            onSendNote={handleSendVolunteerNote}
          />
        )}

        <footer className="mt-10 border-t border-[#E6DDD6] pt-6 text-center">
          <blockquote className="mx-auto max-w-xl font-display text-lg font-medium leading-relaxed text-[#1E2E2E] sm:text-xl">
            “El propósito de la meditación es pacificar y calmar la mente”
          </blockquote>
          <p className="mt-2.5 text-sm italic text-[#3E7480]">
            Por el maestro de meditación budista
          </p>
          <p className="mt-0.5 text-sm font-bold italic text-[#3E7480]">
            venerable Gueshe Kelsang Gyatso Rimpoché
          </p>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (only on mobile when volunteer dashboard is active; <= 60px) */}
      {isDashboardVisible && (
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E6DDD6] bg-white/95 backdrop-blur-md md:hidden pb-safe"
        >
          <div className="mx-auto grid h-[58px] max-w-md grid-cols-4 items-center px-2">
            <button
              type="button"
              onClick={() => scrollToSection('volMyCard', 'inicio')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                activeTab === 'inicio'
                  ? 'bg-[#EAF2F4] text-[#3E7480]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <Home className="h-5 w-5" />
              <span className="truncate">{t('navInicio')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyTasks', 'tarefas')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                activeTab === 'tarefas'
                  ? 'bg-[#EAF2F4] text-[#3E7480]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <CalendarCheck2 className="h-5 w-5" />
              <span className="truncate">{t('navTarefas')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyHorarios', 'horarios')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                activeTab === 'horarios'
                  ? 'bg-[#EAF2F4] text-[#3E7480]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <Clock className="h-5 w-5" />
              <span className="truncate">{t('navHorarios')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
              className={`relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
                activeTab === 'mensagens'
                  ? 'bg-[#EAF2F4] text-[#3E7480]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <span className="relative inline-flex">
                {unreadCount > 0 ? (
                  <BellRing className="h-5 w-5 text-[#B37E00]" />
                ) : (
                  <Bell className="h-5 w-5" />
                )}
                {unreadCount > 0 && (
                  <span className="absolute -right-2.5 -top-1 font-mono text-[10px] font-bold leading-none text-[#B37E00] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </span>
              <span className="truncate">{t('navMensagens')}</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
