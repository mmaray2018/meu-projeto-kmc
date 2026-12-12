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
  Music,
  Square,
  Star,
  WifiOff,
  X,
} from 'lucide-react';
import type { Categoria, ConfigRow, Conteudos, Horario, LangCode, Message, Task, Volunteer } from './types';
import { TRANSLATIONS, type TranslationKeys } from './i18n/translations';
import { KMC_LOGO_PATH } from './constants/programa';
import {
  ALL_SYNC_TABLES,
  CORE_SYNC_TABLES,
  getConfiguracoesTable,
  getTable,
  getVolunteersTable,
  isPendenteVol,
  patchTarefa,
  postSeguro,
  subscribeToLocalSync,
  subscribeToRealtimeChanges,
  type SyncTableName,
} from './services/supabase';
import { signOutGoogle } from './services/googleAuth';
import { lsGet, lsRemove, lsSet } from './utils/storage';
import { detectGlobalPreferredLanguage } from './utils/localeDetect';
import { getCachedRealtimeTranslation, requestRealtimeTranslations } from './utils/realtimeTranslate';
import {
  applyPendingTogglesToTasks,
  clearVolunteerEntryList,
  loadPendingTaskQueue,
  loadVolunteerOfflineSnapshot,
  queueOfflineTaskToggle,
  saveVolunteerOfflineSnapshot,
  setPendingTaskQueue,
} from './utils/offlineCache';
import {
  registerAppServiceWorker,
  unsubscribeFromWebPush,
} from './utils/pushNotifications';
import {
  playIncomingMessageAlert,
  playNotificationSound,
  stopNotificationSound,
  subscribeSoundPlayback,
  unlockAudioContext,
} from './utils/soundAlert';
import {
  isIndividualAdminMessage,
  messageBelongsToVolunteer,
  normalizeText,
  taskBelongsToVolunteer,
} from './utils/volunteerScope';
import { EntryView } from './components/EntryView';
import { PendingView } from './components/PendingView';
import { DashboardView } from './components/DashboardView';
import { FlagIcon } from './components/FlagIcon';
import { AdminView } from './components/AdminView';
import { PortalEntryView } from './components/PortalEntryView';
import { CustomSoundModal, SOUND_BUTTON_LABELS } from './components/CustomSoundModal';
import { ConfidentialOverlay } from './components/ConfidentialOverlay';
import {
  EXPERIENCE_TAB_LABELS,
  VolunteerReviewsModal,
} from './components/VolunteerReviewsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AdminAuthGate } from './components/AdminAuthGate';
import { logoutAdminSession, type AdminAuthMode } from './services/adminAuth';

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
    search.get('qr') === '1' ||
    search.get('cadastro') === '1' ||
    Boolean(search.get('vid') || search.get('volid')) ||
    hash === '#voluntario' ||
    hash === '#cadastro'
  ) {
    return 'volunteer';
  }
  return 'portal';
}

function hasForceVolunteerEntryParam(): boolean {
  if (typeof window === 'undefined') return false;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  return (
    search.get('inicio') === '1' ||
    search.get('entrar') === '1' ||
    search.get('login') === '1' ||
    search.get('novo') === '1' ||
    search.get('reset') === '1' ||
    hash === '#inicio'
  );
}

function hasQrOnboardingParam(): boolean {
  if (typeof window === 'undefined') return false;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash.toLowerCase();
  return (
    search.get('qr') === '1' ||
    search.get('cadastro') === '1' ||
    hash === '#cadastro'
  );
}

function getQrVolunteerIdParam(): string {
  if (typeof window === 'undefined') return '';
  const search = new URLSearchParams(window.location.search);
  return (search.get('vid') || search.get('volid') || '').trim();
}

type ActiveTab = 'inicio' | 'tarefas' | 'horarios' | 'mensagens';

const LANG_OPTIONS: { code: LangCode; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'ca', name: 'Català' },
];

export default function App() {
  const [lang, setLang] = useState<LangCode>(() => detectGlobalPreferredLanguage());

  const forceEntryOnBoot = useMemo(() => hasForceVolunteerEntryParam(), []);
  const qrOnboardingOnBoot = useMemo(() => hasQrOnboardingParam(), []);
  const [qrVolunteerIdParam, setQrVolunteerIdParam] = useState<string>(() =>
    getQrVolunteerIdParam()
  );
  const [qrSignupDefault, setQrSignupDefault] = useState<boolean>(() => qrOnboardingOnBoot);

  const [volId, setVolId] = useState<string>(() => {
    if (forceEntryOnBoot) {
      lsRemove('kmc_vol_id');
      return '';
    }
    const saved = lsGet('kmc_vol_id') || '';
    if (saved.startsWith('nome:')) {
      lsRemove('kmc_vol_id');
      lsRemove('kmc_vol_nome');
      return '';
    }
    return saved;
  });
  const [volNome, setVolNome] = useState<string>(() => {
    if (forceEntryOnBoot) {
      lsRemove('kmc_vol_nome');
      return '';
    }
    const savedId = lsGet('kmc_vol_id') || '';
    if (!savedId || savedId.startsWith('nome:')) {
      return '';
    }
    return lsGet('kmc_vol_nome') || '';
  });
  const [pendingId, setPendingId] = useState<string>(() => {
    if (forceEntryOnBoot) {
      lsRemove('kmc_vol_pendente_id');
      return '';
    }
    return lsGet('kmc_vol_pendente_id') || '';
  });
  const [pendingNome, setPendingNome] = useState<string>(() => {
    if (forceEntryOnBoot) {
      lsRemove('kmc_vol_pendente_nome');
      return '';
    }
    return lsGet('kmc_vol_pendente_nome') || '';
  });

  const [appMode, setAppMode] = useState<AppMode>(() => detectModeFromLocation());
  const [adminAuthed, setAdminAuthed] = useState<boolean>(false);
  const [adminAuthMode, setAdminAuthMode] = useState<AdminAuthMode>('unconfigured');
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
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [usingCachedData, setUsingCachedData] = useState<boolean>(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = lsGet('kmc_sound_enabled');
    return saved !== 'false';
  });
  const [soundModalOpen, setSoundModalOpen] = useState<boolean>(false);
  const [reviewsModalOpen, setReviewsModalOpen] = useState<boolean>(false);
  const [soundPlaying, setSoundPlaying] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [newMessageBanner, setNewMessageBanner] = useState<Message | null>(null);
  const [rtBannerTick, setRtBannerTick] = useState<number>(0);

  const knownMsgIdsRef = useRef<Set<string> | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const langRef = useRef<LangCode>(lang);
  langRef.current = lang;
  const activeScopeRef = useRef<{
    volId: string;
    volNome: string;
    volunteer: Volunteer | null;
    isDashboardVisible: boolean;
  }>({ volId: '', volNome: '', volunteer: null, isDashboardVisible: false });
  const hasHydratedStateRef = useRef<boolean>(false);
  const appModeRef = useRef<AppMode>(appMode);
  appModeRef.current = appMode;
  const realtimeConnectedRef = useRef<boolean>(false);
  const tableInFlightStartedRef = useRef<Partial<Record<SyncTableName, number>>>({});
  const tableQueuedRef = useRef<Set<SyncTableName>>(new Set());
  const refreshingCountRef = useRef<number>(0);
  const lastCoreSyncAtRef = useRef<number>(0);
  const lastHeavySyncAtRef = useRef<number>(0);
  const lastResumeAtRef = useRef<number>(0);
  const consecutiveSyncFailCountRef = useRef<number>(0);
  const snapshotSaveTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef({
    volunteers,
    tasks,
    categories,
    messages,
    horarios,
    conteudos,
  });
  latestDataRef.current = {
    volunteers,
    tasks,
    categories,
    messages,
    horarios,
    conteudos,
  };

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

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  useEffect(() => {
    const raw = (newMessageBanner?.message || newMessageBanner?.content || '').trim();
    if (!raw) return;
    let active = true;
    void requestRealtimeTranslations([raw], lang).then((res) => {
      if (active && Object.keys(res).length > 0) {
        setRtBannerTick((n) => n + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [newMessageBanner, lang]);

  const bannerPreviewText = useMemo(() => {
    const raw = newMessageBanner?.message || newMessageBanner?.content || '';
    if (!raw) return '';
    void rtBannerTick;
    return getCachedRealtimeTranslation(raw, lang);
  }, [newMessageBanner, lang, rtBannerTick]);

  const handleToggleSound = () => {
    unlockAudioContext();
    const next = !soundEnabled;
    setSoundEnabled(next);
    lsSet('kmc_sound_enabled', String(next));
    if (next) {
      void playNotificationSound('volunteer', conteudos.custom_message_sound);
    } else {
      stopNotificationSound();
    }
  };

  useEffect(() => {
    return subscribeSoundPlayback((playing) => {
      setSoundPlaying(playing);
    });
  }, []);

  useEffect(() => {
    const unlock = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const hydrateFromOfflineCache = useCallback(
    async (targetVolId: string, targetVolNome: string): Promise<boolean> => {
      try {
        if (targetVolId) {
          const [snap, queue] = await Promise.all([
            loadVolunteerOfflineSnapshot(targetVolId, targetVolNome),
            loadPendingTaskQueue(targetVolId, targetVolNome),
          ]);
          setPendingSyncCount(queue.length);
          if (snap) {
            setVolunteers((prev) => {
              const exists = prev.some(
                (v) => String(v.id) === String(snap.volunteer.id)
              );
              return exists ? prev : [snap.volunteer, ...prev];
            });
            setTasks(applyPendingTogglesToTasks(snap.tasks, queue));
            setHorarios(snap.horarios);
            setMessages(snap.messages);
            setConteudos(snap.conteudos);
            setCachedAt(snap.cachedAt);
            setUsingCachedData(true);
            hasHydratedStateRef.current = true;
            if (knownMsgIdsRef.current === null) {
              knownMsgIdsRef.current = new Set(
                snap.messages.map((item) => String(item.id))
              );
            }
            return true;
          }
        }
        await clearVolunteerEntryList();
      } catch {
        // Ignore offline cache read failures
      }
      return false;
    },
    []
  );

  const flushPendingOfflineToggles = useCallback(
    async (
      targetVolId: string,
      targetVolNome: string,
      targetVol: Volunteer | null,
      latestTasks: Task[]
    ): Promise<Task[]> => {
      if (!targetVolId) return latestTasks;
      const queue = await loadPendingTaskQueue(targetVolId, targetVolNome);
      if (queue.length === 0) {
        setPendingSyncCount(0);
        return latestTasks;
      }

      const remaining = [...queue];
      const patchedById = new Map<string, Task>();

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        const target = latestTasks.find((tk) => String(tk.id) === item.taskId);
        if (!target) {
          const idx = remaining.findIndex((r) => r.taskId === item.taskId);
          if (idx >= 0) remaining.splice(idx, 1);
          continue;
        }
        if (!taskBelongsToVolunteer(target, targetVol, targetVolId)) {
          const idx = remaining.findIndex((r) => r.taskId === item.taskId);
          if (idx >= 0) remaining.splice(idx, 1);
          continue;
        }
        try {
          const updated = await patchTarefa(item.taskId, {
            status: item.done ? 'concluida' : 'pendente',
            concluida: item.done,
          });
          patchedById.set(item.taskId, updated);
          const idx = remaining.findIndex((r) => r.taskId === item.taskId);
          if (idx >= 0) remaining.splice(idx, 1);
        } catch {
          break;
        }
      }

      await setPendingTaskQueue(targetVolId, targetVolNome, remaining);
      setPendingSyncCount(remaining.length);

      const withPatched = latestTasks.map(
        (tk) => patchedById.get(String(tk.id)) ?? tk
      );
      return applyPendingTogglesToTasks(withPatched, remaining);
    },
    []
  );

  const scheduleOfflineSnapshotSave = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (snapshotSaveTimerRef.current !== null) {
      window.clearTimeout(snapshotSaveTimerRef.current);
    }
    snapshotSaveTimerRef.current = window.setTimeout(() => {
      snapshotSaveTimerRef.current = null;
      const currentVolId = lsGet('kmc_vol_id') || activeScopeRef.current.volId;
      const currentVolNome = lsGet('kmc_vol_nome') || activeScopeRef.current.volNome;
      const snapData = latestDataRef.current;
      const effectiveVol =
        currentVolId && !currentVolId.startsWith('nome:')
          ? snapData.volunteers.find((x) => String(x.id) === String(currentVolId)) ||
            activeScopeRef.current.volunteer
          : null;
      if (currentVolId && effectiveVol && !isPendenteVol(effectiveVol)) {
        void saveVolunteerOfflineSnapshot({
          volId: currentVolId,
          volNome: currentVolNome,
          volunteer: effectiveVol,
          tasks: snapData.tasks,
          horarios: snapData.horarios,
          messages: snapData.messages,
          conteudos: snapData.conteudos,
        }).then((savedIso) => {
          if (savedIso) {
            setCachedAt(savedIso);
          }
        });
      }
    }, 300);
  }, []);

  const syncTables = useCallback(
    async (
      requestedTables: SyncTableName[] = ALL_SYNC_TABLES,
      reason: 'init' | 'realtime' | 'poll' | 'resume' | 'manual' = 'manual'
    ) => {
      const currentVolId = lsGet('kmc_vol_id') || activeScopeRef.current.volId;
      const currentVolNome = lsGet('kmc_vol_nome') || activeScopeRef.current.volNome;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
        setSyncError(true);
        if (!hasHydratedStateRef.current) {
          await hydrateFromOfflineCache(currentVolId, currentVolNome);
        } else {
          setUsingCachedData(true);
        }
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const uniqueTables = Array.from(new Set(requestedTables));
      const now = Date.now();
      const toFetch: SyncTableName[] = [];

      for (const tbl of uniqueTables) {
        const startedAt = tableInFlightStartedRef.current[tbl];
        if (startedAt && now - startedAt < 11000) {
          tableQueuedRef.current.add(tbl);
        } else {
          tableInFlightStartedRef.current[tbl] = now;
          toFetch.push(tbl);
        }
      }

      if (toFetch.length === 0) {
        return;
      }

      const showSpinner = reason === 'manual' || reason === 'init' || reason === 'resume';
      if (showSpinner) {
        refreshingCountRef.current += 1;
        setRefreshing(true);
      }

      const timeoutForTable = reason === 'init' || reason === 'manual' ? 12000 : 8500;
      let anySuccess = false;
      let failures = 0;

      const fetchSingleTable = async (tbl: SyncTableName): Promise<void> => {
        try {
          if (tbl === 'voluntarios') {
            const v = await getVolunteersTable(timeoutForTable);
            anySuccess = true;
            lastCoreSyncAtRef.current = Date.now();
            latestDataRef.current.volunteers = v;
            setVolunteers(v);
            void clearVolunteerEntryList();

            const curPendId = lsGet('kmc_vol_pendente_id');
            if (curPendId) {
              const match = curPendId.startsWith('nome:')
                ? v.find(
                    (item) =>
                      normalizeText(item.nome || item.name) ===
                      normalizeText(curPendId.slice(5))
                  )
                : v.find((item) => String(item.id) === String(curPendId));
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
            scheduleOfflineSnapshotSave();
          } else if (tbl === 'tarefas') {
            let ta = await getTable<Task>('tarefas', timeoutForTable);
            anySuccess = true;
            lastCoreSyncAtRef.current = Date.now();
            const curVolId = lsGet('kmc_vol_id') || activeScopeRef.current.volId;
            const curVolNome = lsGet('kmc_vol_nome') || activeScopeRef.current.volNome;
            if (curVolId && !curVolId.startsWith('nome:')) {
              const resolvedVol =
                latestDataRef.current.volunteers.find(
                  (x) => String(x.id) === String(curVolId)
                ) || activeScopeRef.current.volunteer;
              ta = await flushPendingOfflineToggles(
                curVolId,
                curVolNome,
                resolvedVol,
                ta
              );
            }
            latestDataRef.current.tasks = ta;
            setTasks(ta);
            scheduleOfflineSnapshotSave();
          } else if (tbl === 'categoria') {
            const cat = await getTable<Categoria>('categoria', timeoutForTable);
            anySuccess = true;
            lastHeavySyncAtRef.current = Date.now();
            latestDataRef.current.categories = cat;
            setCategories(cat);
          } else if (tbl === 'mensagens') {
            const m = await getTable<Message>('mensagens', timeoutForTable);
            anySuccess = true;
            lastCoreSyncAtRef.current = Date.now();
            latestDataRef.current.messages = m;
            setMessages(m);

            const incomingIds = m.map((item) => String(item.id));
            if (knownMsgIdsRef.current === null) {
              knownMsgIdsRef.current = new Set(incomingIds);
            } else {
              const newlyArrived = m.filter(
                (item) => !knownMsgIdsRef.current?.has(String(item.id))
              );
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
                      const hasIndividual =
                        newlyArrivedForMe.some(isIndividualAdminMessage);
                      void playIncomingMessageAlert({
                        scope: 'volunteer',
                        lang: langRef.current,
                        isIndividual: hasIndividual,
                        globalFallbackRaw:
                          latestDataRef.current.conteudos.custom_message_sound,
                      });
                    }
                  }
                }
              }
            }
            scheduleOfflineSnapshotSave();
          } else if (tbl === 'horarios') {
            const h = await getTable<Horario>('horarios', timeoutForTable);
            anySuccess = true;
            lastCoreSyncAtRef.current = Date.now();
            latestDataRef.current.horarios = h;
            setHorarios(h);
            scheduleOfflineSnapshotSave();
          } else if (tbl === 'configuracoes') {
            const rows = await getConfiguracoesTable(
              appModeRef.current === 'admin',
              Math.max(timeoutForTable, 12000)
            );
            anySuccess = true;
            lastHeavySyncAtRef.current = Date.now();
            const parsedConteudos: Conteudos = {
              ...latestDataRef.current.conteudos,
            };
            rows.forEach((row) => {
              if (row.chave) parsedConteudos[row.chave] = row.valor;
            });
            latestDataRef.current.conteudos = parsedConteudos;
            setConteudos(parsedConteudos);
            scheduleOfflineSnapshotSave();
          }
        } catch {
          failures += 1;
        } finally {
          delete tableInFlightStartedRef.current[tbl];
        }
      };

      try {
        await Promise.allSettled(toFetch.map((tbl) => fetchSingleTable(tbl)));

        if (anySuccess) {
          consecutiveSyncFailCountRef.current = 0;
          hasHydratedStateRef.current = true;
          setIsOffline(false);
          setUsingCachedData(false);
          setSyncError(false);
          setLastSyncTime(
            new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } else if (failures === toFetch.length) {
          consecutiveSyncFailCountRef.current += 1;
          const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
          setIsOffline(offlineNow);
          if (offlineNow || consecutiveSyncFailCountRef.current >= 2) {
            setSyncError(true);
            if (!hasHydratedStateRef.current) {
              await hydrateFromOfflineCache(currentVolId, currentVolNome);
            } else {
              setUsingCachedData(true);
            }
          }
        }
      } finally {
        setLoading(false);
        if (showSpinner) {
          refreshingCountRef.current = Math.max(0, refreshingCountRef.current - 1);
          if (refreshingCountRef.current === 0) {
            setRefreshing(false);
          }
        }
        const followUp: SyncTableName[] = [];
        toFetch.forEach((tbl) => {
          if (tableQueuedRef.current.has(tbl)) {
            tableQueuedRef.current.delete(tbl);
            followUp.push(tbl);
          }
        });
        if (followUp.length > 0) {
          void syncTables(followUp, 'realtime');
        }
      }
    },
    [flushPendingOfflineToggles, hydrateFromOfflineCache, scheduleOfflineSnapshotSave]
  );

  const loadAll = useCallback(async () => {
    await syncTables(ALL_SYNC_TABLES, 'manual');
  }, [syncTables]);

  // Hydrate immediately from local cache on mount & register Service Worker for Push/Offline
  useEffect(() => {
    void registerAppServiceWorker();
    const savedId = lsGet('kmc_vol_id') || '';
    const savedNome = lsGet('kmc_vol_nome') || '';
    void hydrateFromOfflineCache(savedId, savedNome).then((hydrated) => {
      if (hydrated) {
        setLoading(false);
      }
    });
  }, [hydrateFromOfflineCache]);

  useEffect(() => {
    void syncTables(ALL_SYNC_TABLES, 'init');

    let realtimeBurstTimer: number | null = null;
    const pendingBurstTables = new Set<SyncTableName>();

    const triggerTableSync = (table?: SyncTableName) => {
      if (table) {
        pendingBurstTables.add(table);
      } else {
        ALL_SYNC_TABLES.forEach((tName) => pendingBurstTables.add(tName));
      }
      if (realtimeBurstTimer !== null) return;
      realtimeBurstTimer = window.setTimeout(() => {
        realtimeBurstTimer = null;
        const batch = Array.from(pendingBurstTables);
        pendingBurstTables.clear();
        if (batch.length > 0) {
          void syncTables(batch, 'realtime');
        }
      }, 65);
    };

    const realtimeHandle = subscribeToRealtimeChanges(triggerTableSync, (connected) => {
      realtimeConnectedRef.current = connected;
    });
    const unsubscribeLocalSync = subscribeToLocalSync(triggerTableSync);

    const handleResume = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastResumeAtRef.current < 450) return;
      lastResumeAtRef.current = now;
      realtimeHandle.ensureConnected();
      void syncTables(ALL_SYNC_TABLES, 'resume');
    };
    const handleOnline = () => {
      setIsOffline(false);
      realtimeHandle.ensureConnected();
      void syncTables(ALL_SYNC_TABLES, 'resume');
    };
    const handleOffline = () => {
      setIsOffline(true);
      setUsingCachedData(true);
      realtimeConnectedRef.current = false;
    };

    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = window.setInterval(() => {
      if (document.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return;
      }
      const now = Date.now();
      const coreCadenceMs = realtimeConnectedRef.current ? 4500 : 2200;
      const heavyCadenceMs = 20000;

      if (!realtimeConnectedRef.current) {
        realtimeHandle.ensureConnected();
      }

      const tablesToPoll: SyncTableName[] = [];
      if (now - lastCoreSyncAtRef.current >= coreCadenceMs) {
        tablesToPoll.push(...CORE_SYNC_TABLES);
      }
      if (now - lastHeavySyncAtRef.current >= heavyCadenceMs) {
        tablesToPoll.push('categoria', 'configuracoes');
      }
      if (tablesToPoll.length > 0) {
        void syncTables(tablesToPoll, 'poll');
      }
    }, 2000);

    return () => {
      if (realtimeBurstTimer !== null) {
        window.clearTimeout(realtimeBurstTimer);
      }
      realtimeHandle.unsubscribe();
      unsubscribeLocalSync();
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, [syncTables]);

  useEffect(() => {
    if (appMode === 'admin') {
      void syncTables(['configuracoes', ...CORE_SYNC_TABLES], 'resume');
    }
  }, [appMode, syncTables]);

  useEffect(() => {
    if ((forceEntryOnBoot || qrOnboardingOnBoot) && typeof window !== 'undefined') {
      try {
        window.history.replaceState({}, '', '/voluntario');
      } catch {
        // Ignore history errors
      }
    }
  }, [forceEntryOnBoot, qrOnboardingOnBoot]);

  useEffect(() => {
    if (!qrVolunteerIdParam) return;
    const requestedVid = qrVolunteerIdParam;
    setQrVolunteerIdParam('');
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState({}, '', '/voluntario');
      } catch {
        // Ignore history errors
      }
    }
    // Never auto-authenticate into another volunteer's account from a bare ?vid= URL parameter.
    if (volId && String(volId) !== String(requestedVid)) {
      lsRemove('kmc_vol_id');
      lsRemove('kmc_vol_nome');
      lsRemove('kmc_vol_pendente_id');
      lsRemove('kmc_vol_pendente_nome');
      setVolId('');
      setVolNome('');
      setPendingId('');
      setPendingNome('');
      setActiveTab('inicio');
    }
  }, [qrVolunteerIdParam, volId]);

  useEffect(() => {
    const onPopState = () => {
      setAppMode(detectModeFromLocation());
      if (hasQrOnboardingParam()) {
        setQrSignupDefault(true);
      }
      const nextVid = getQrVolunteerIdParam();
      if (nextVid) {
        setQrVolunteerIdParam(nextVid);
      }
      if (hasForceVolunteerEntryParam()) {
        lsRemove('kmc_vol_id');
        lsRemove('kmc_vol_nome');
        lsRemove('kmc_vol_pendente_id');
        lsRemove('kmc_vol_pendente_nome');
        setVolId('');
        setVolNome('');
        setPendingId('');
        setPendingNome('');
        setActiveTab('inicio');
      }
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
    if (!volId || volId.startsWith('nome:')) return null;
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

  const isDashboardVisible =
    Boolean(volId) &&
    !volId.startsWith('nome:') &&
    !isPendingScreen &&
    Boolean(activeVolunteer) &&
    !isPendenteVol(activeVolunteer);

  activeScopeRef.current = {
    volId,
    volNome,
    volunteer: activeVolunteer,
    isDashboardVisible,
  };

  useEffect(() => {
    if (volId.startsWith('nome:')) {
      lsRemove('kmc_vol_id');
      lsRemove('kmc_vol_nome');
      setVolId('');
      setVolNome('');
      setUnreadCount(0);
      setNewMessageBanner(null);
      return;
    }
    if (
      !loading &&
      !isOffline &&
      !usingCachedData &&
      volunteers.length > 0 &&
      volId &&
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
  }, [loading, isOffline, usingCachedData, volunteers.length, volId, pendingId, activeVolunteer]);

  const resetVolunteerNotifications = useCallback(() => {
    setUnreadCount(0);
    setNewMessageBanner(null);
    knownMsgIdsRef.current = new Set(messages.map((item) => String(item.id)));
  }, [messages]);

  const handleEnterVolunteer = (
    id: string,
    nome: string,
    verifiedVolunteer?: Volunteer
  ) => {
    if (!id || id.startsWith('nome:')) return;
    const targetVol =
      volunteers.find((x) => String(x.id) === String(id)) ||
      (verifiedVolunteer && String(verifiedVolunteer.id) === String(id)
        ? verifiedVolunteer
        : null);
    if (!targetVol) return;
    if (isPendenteVol(targetVol)) {
      handleEnterPending(String(targetVol.id), targetVol.nome || targetVol.name || nome);
      return;
    }

    if (!volunteers.some((x) => String(x.id) === String(targetVol.id))) {
      setVolunteers((prev) => [targetVol, ...prev]);
    }

    const verifiedId = String(targetVol.id);
    const verifiedName = targetVol.nome || targetVol.name || nome;

    lsRemove('kmc_vol_pendente_id');
    lsRemove('kmc_vol_pendente_nome');
    lsSet('kmc_vol_id', verifiedId);
    if (verifiedName) lsSet('kmc_vol_nome', verifiedName);
    setPendingId('');
    setPendingNome('');
    setVolId(verifiedId);
    setVolNome(verifiedName);
    setActiveTab('inicio');
    resetVolunteerNotifications();
    if (isOffline || usingCachedData) {
      void hydrateFromOfflineCache(verifiedId, verifiedName);
    } else {
      void saveVolunteerOfflineSnapshot({
        volId: verifiedId,
        volNome: verifiedName,
        volunteer: targetVol,
        tasks,
        horarios,
        messages,
        conteudos,
      }).then((savedIso) => {
        if (savedIso) setCachedAt(savedIso);
      });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnterPending = (id: string, nome: string) => {
    lsRemove('kmc_vol_id');
    lsRemove('kmc_vol_nome');
    lsSet('kmc_vol_pendente_id', id);
    lsSet('kmc_vol_pendente_nome', nome);
    setPendingId(id);
    setPendingNome(nome);
    setVolId('');
    setVolNome('');
    resetVolunteerNotifications();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchVolunteer = () => {
    void unsubscribeFromWebPush();
    void signOutGoogle();
    lsRemove('kmc_vol_id');
    lsRemove('kmc_vol_nome');
    lsRemove('kmc_vol_pendente_id');
    lsRemove('kmc_vol_pendente_nome');
    setVolId('');
    setVolNome('');
    setPendingId('');
    setPendingNome('');
    setPendingSyncCount(0);
    setCachedAt(null);
    setActiveTab('inicio');
    resetVolunteerNotifications();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openVolunteerEntry = () => {
    logoutAdminSession();
    setAdminAuthed(false);
    handleSwitchVolunteer();
    navigateMode('volunteer');
  };

  const handleCheckApproval = async (): Promise<'approved' | 'pending' | 'error'> => {
    try {
      const latestVols = await getVolunteersTable(8000);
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

  const handleMarkTask = async (
    id: string | number,
    done: boolean
  ): Promise<'synced' | 'offline'> => {
    const target = tasks.find((tk) => String(tk.id) === String(id));
    if (!target || !taskBelongsToVolunteer(target, activeVolunteer, volId)) {
      throw new Error('Unauthorized task scope');
    }

    const applyOptimisticAndCache = async () => {
      const nextTasks = tasks.map((item) =>
        String(item.id) === String(id)
          ? { ...item, status: done ? 'concluida' : 'pendente', concluida: done }
          : item
      );
      setTasks(nextTasks);
      const q = await queueOfflineTaskToggle(volId, volNome, id, done);
      setPendingSyncCount(q.length);
    };

    if (isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      await applyOptimisticAndCache();
      return 'offline';
    }

    try {
      const updatedTask = await patchTarefa(id, {
        status: done ? 'concluida' : 'pendente',
        concluida: done,
      });
      const nextTasks = tasks.map((item) =>
        String(item.id) === String(updatedTask.id) ? updatedTask : item
      );
      setTasks(nextTasks);
      if (activeVolunteer) {
        void saveVolunteerOfflineSnapshot({
          volId,
          volNome,
          volunteer: activeVolunteer,
          tasks: nextTasks,
          horarios,
          messages,
          conteudos,
        }).then((savedIso) => {
          if (savedIso) setCachedAt(savedIso);
        });
      }
      void syncTables(['tarefas'], 'realtime');
      return 'synced';
    } catch (err) {
      const offlineFailure =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        err instanceof TypeError ||
        (err instanceof DOMException && err.name === 'AbortError');
      if (offlineFailure) {
        setIsOffline(true);
        await applyOptimisticAndCache();
        return 'offline';
      }
      throw err;
    }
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
    await syncTables(['mensagens'], 'realtime');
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
      <>
        <PortalEntryView
          lang={lang}
          activeVolunteersCount={activeVolsCount}
          pendingVolunteersCount={pendingVolsCount}
          onSetLang={handleSetLang}
          onEnterAdmin={() => navigateMode('admin')}
          onEnterVolunteer={openVolunteerEntry}
        />
        <ConfidentialOverlay lang={lang} />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (appMode === 'admin') {
    if (!adminAuthed) {
      return (
        <>
          <AdminAuthGate
            lang={lang}
            onAuthenticated={(mode) => {
              setAdminAuthMode(mode);
              setAdminAuthed(true);
            }}
            onGoVolunteer={openVolunteerEntry}
            onGoPortal={() => navigateMode('portal')}
          />
          <ConfidentialOverlay lang={lang} />
          <OfflineIndicator lang={lang} />
        </>
      );
    }

    return (
      <>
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
          adminAuthMode={adminAuthMode}
          onLockAdmin={() => {
            logoutAdminSession();
            setAdminAuthed(false);
          }}
          onSetLang={handleSetLang}
          onReload={loadAll}
          onSwitchToVolunteerApp={openVolunteerEntry}
          onSwitchToPortal={() => navigateMode('portal')}
        />
        <ConfidentialOverlay lang={lang} />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  return (
    <div className="min-h-dvh text-[#1E2E2E]">
      {/* Sticky Top Bar (compact 56px, frosted glass header) */}
      <header className="sticky top-0 z-30 border-b border-[#E6DDD6]/90 bg-white/80 backdrop-blur-xl pt-safe">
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
              className="h-8 w-8 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0] object-contain p-0.5"
            />
            <span className="font-display text-sm font-bold tracking-tight text-[#1E2E2E]">
              KMC Barcelona
            </span>
          </a>

          {/* Zone 2: Concise single-line desktop nav links when dashboard is active */}
          {isDashboardVisible ? (
            <nav className="hidden items-center gap-6 text-sm font-medium text-[#5A6E71] md:flex">
              <button
                type="button"
                onClick={() => scrollToSection('volMyCard', 'inicio')}
                className={`shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-[#1E2E2E] ${
                  activeTab === 'inicio' ? 'font-bold text-[#006D79]' : ''
                }`}
              >
                {t('navInicio')}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyTasks', 'tarefas')}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#1E2E2E] ${
                  activeTab === 'tarefas'
                    ? 'font-bold text-[#9A6E00]'
                    : ''
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-[#fab80e]" aria-hidden="true" />
                <span>{t('navTarefas')}</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyHorarios', 'horarios')}
                className={`shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-[#1E2E2E] ${
                  activeTab === 'horarios' ? 'font-bold text-[#528e9b]' : ''
                }`}
              >
                {t('navHorarios')}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#1E2E2E] ${
                  activeTab === 'mensagens' ? 'font-bold text-[#167E77]' : ''
                }`}
              >
                {unreadCount > 0 ? (
                  <BellRing className="h-4 w-4 text-[#31b9b0]" />
                ) : (
                  <Bell className="h-4 w-4 text-[#31b9b0]" />
                )}
                <span>{t('navMensagens')}</span>
                {unreadCount > 0 && (
                  <span className="font-mono text-xs font-bold text-[#167E77] tabular-nums">
                    ({unreadCount})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setReviewsModalOpen(true)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#1E2E2E]"
              >
                <Star className="h-3.5 w-3.5 fill-[#FAB80E] text-[#E09F00]" />
                <span>{EXPERIENCE_TAB_LABELS[lang]?.nav || 'Experiência'}</span>
              </button>
            </nav>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* Zone 3: Install App & Volunteer Switch Action */}
          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton lang={lang} compact />
            {(volId || isPendingScreen) && (
              <button
                type="button"
                onClick={handleSwitchVolunteer}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E6DDD6] bg-white px-3 text-xs font-semibold text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[#006D79]" />
                <span>{t('trocar')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main
        className={`mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-6 ${
          isDashboardVisible ? 'pb-24 md:pb-12' : 'pb-12'
        }`}
      >
        {/* Scrollable Toolbar: Language Switcher + Refresh */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-0.5 rounded-xl border border-[#E6DDD6] bg-white/85 p-0.5 backdrop-blur-md"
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
                  className={`flex h-8 min-w-[38px] cursor-pointer items-center justify-center rounded-lg px-2 transition-all ${
                    active
                      ? 'bg-[#E6F3F5] ring-1 ring-[#9ECBD0]'
                      : 'opacity-70 hover:opacity-100'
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
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-medium backdrop-blur-md transition-colors ${
                soundEnabled
                  ? 'border-[#9ECBD0] bg-white/90 text-[#1E2E2E] hover:bg-white'
                  : 'border-[#E6DDD6] bg-white/75 text-[#5A6E71] hover:bg-white'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#006D79]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#5A6E71]" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? t('soundOn') : t('soundOff')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSoundModalOpen(true)}
              title={SOUND_BUTTON_LABELS[lang].ringtoneTitle}
              aria-label={SOUND_BUTTON_LABELS[lang].ringtoneTitle}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white/90 px-2.5 text-xs font-medium text-[#1E2E2E] backdrop-blur-md transition-colors hover:border-[#9ECBD0] hover:bg-white"
            >
              <Music className="h-3.5 w-3.5 shrink-0 text-[#006D79]" />
              <span className="hidden sm:inline">{SOUND_BUTTON_LABELS[lang].ringtone}</span>
            </button>

            {soundPlaying && (
              <button
                type="button"
                onClick={stopNotificationSound}
                title={SOUND_BUTTON_LABELS[lang].stop}
                aria-label={SOUND_BUTTON_LABELS[lang].stop}
                className="inline-flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[#F2B8B5] bg-[#FDECEC] px-2.5 text-xs font-semibold text-[#9E2A2B] transition-colors hover:bg-[#fbdcdc]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">{SOUND_BUTTON_LABELS[lang].stop}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => loadAll()}
              disabled={refreshing}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white/90 px-3.5 text-xs font-semibold text-[#1E2E2E] backdrop-blur-md transition-colors hover:border-[#9ECBD0] hover:bg-white disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#006D79] ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>{t('atualizar')}</span>
            </button>
          </div>
        </div>

        {/* Offline Cache Indicator (shown only when offline, using cached fallback, or pending sync) */}
        {(isOffline || (syncError && usingCachedData) || pendingSyncCount > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3D17A] bg-[#FFFBF2]/95 px-4 py-3 text-xs text-[#6B4B00] backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#B47800]" />
              <div>
                <p className="font-semibold text-[#1E2E2E]">{t('offlineBannerTitle')}</p>
                <p className="mt-0.5 text-[#5A6E71]">
                  {t('offlineBannerDesc')}
                  {cachedAt
                    ? ` · ${t('offlineSavedAt')} ${new Date(cachedAt).toLocaleString(
                        lang === 'es'
                          ? 'es-ES'
                          : lang === 'en'
                          ? 'en-GB'
                          : lang === 'ca'
                          ? 'ca-ES'
                          : 'pt-BR',
                        { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
                      )}`
                    : ''}
                </p>
              </div>
            </div>
            {pendingSyncCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-[#8A6200] tabular-nums">
                {pendingSyncCount} {t('offlinePendingSync')}
              </span>
            )}
          </div>
        )}

        {/* Incoming New Message Alert Banner */}
        {isDashboardVisible && newMessageBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 flex flex-col gap-3 rounded-2xl border border-[#31b9b0]/50 border-l-4 border-l-[#31b9b0] bg-[#EFFBFA]/95 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#31b9b0]/45 bg-[#31b9b0]/18 text-[#147A73]">
                <BellRing className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1E2E2E]">{t('newMessageTitle')}</p>
                <p className="mt-0.5 truncate text-xs text-[#5A6E71]">
                  <span className="font-semibold text-[#1E2E2E]">
                    {newMessageBanner.recipient_name || t('groupFallback')}:{' '}
                  </span>
                  {bannerPreviewText}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
                className="h-9 cursor-pointer whitespace-nowrap rounded-xl bg-[#31b9b0] px-3.5 text-xs font-bold text-[#092927] shadow-xs transition-colors hover:bg-[#27a39b]"
              >
                {t('viewMessages')}
              </button>
              <button
                type="button"
                aria-label={t('dismiss')}
                onClick={handleSeenMessages}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E6DDD6] bg-white text-[#5A6E71] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Route States: Entry vs Pending vs Dashboard */}
        {(!volId || (!loading && !activeVolunteer)) && !isPendingScreen && (
          <EntryView
            volunteers={volunteers}
            loading={loading}
            lang={lang}
            initialShowSignup={qrSignupDefault}
            t={t}
            onEnterVolunteer={handleEnterVolunteer}
            onEnterPending={handleEnterPending}
            onReload={loadAll}
          />
        )}

        {Boolean(volId) && loading && !activeVolunteer && !isPendingScreen && (
          <div className="mx-auto flex w-full max-w-md items-center justify-center rounded-2xl border border-[#E6DDD6] bg-white/90 px-5 py-8 text-sm font-medium text-[#5A6E71]">
            <RefreshCw className="mr-2.5 h-4 w-4 animate-spin text-[#006D79]" />
            <span>{t('loadingData')}</span>
          </div>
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
            onOpenReviews={() => setReviewsModalOpen(true)}
          />
        )}

        <footer className="mt-10 border-t border-[#E6DDD6] pt-6 text-center">
          <blockquote className="mx-auto max-w-xl font-display text-base font-medium leading-relaxed text-[#1E2E2E] sm:text-lg">
            {t('quoteText')}
          </blockquote>
          <p className="mt-2.5 text-xs italic text-[#5A6E71]">
            {t('quoteAuthorPrefix')}
          </p>
          <p className="mt-0.5 text-xs font-semibold italic text-[#006D79]">
            {t('quoteAuthorName')}
          </p>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (only on mobile when volunteer dashboard is active; <= 60px) */}
      {isDashboardVisible && (
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E6DDD6] bg-white/88 backdrop-blur-xl md:hidden pb-safe"
        >
          <div className="mx-auto grid h-[58px] max-w-md grid-cols-5 items-center px-1.5">
            <button
              type="button"
              onClick={() => scrollToSection('volMyCard', 'inicio')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                activeTab === 'inicio'
                  ? 'bg-[#E6F3F5] font-bold text-[#006D79]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <Home className="h-4.5 w-4.5" />
              <span className="truncate">{t('navInicio')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyTasks', 'tarefas')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                activeTab === 'tarefas'
                  ? 'bg-[#fab80e]/18 font-bold text-[#8A6100]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <CalendarCheck2
                className={`h-4.5 w-4.5 ${
                  activeTab === 'tarefas' ? 'text-[#D99B00]' : ''
                }`}
              />
              <span className="truncate">{t('navTarefas')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyHorarios', 'horarios')}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                activeTab === 'horarios'
                  ? 'bg-[#528e9b]/15 font-bold text-[#3D727E]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <Clock className="h-4.5 w-4.5" />
              <span className="truncate">{t('navHorarios')}</span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('volMyMsgs', 'mensagens')}
              className={`relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors ${
                activeTab === 'mensagens'
                  ? 'bg-[#31b9b0]/16 font-bold text-[#147A73]'
                  : 'text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              <span className="relative inline-flex">
                {unreadCount > 0 ? (
                  <BellRing className="h-4.5 w-4.5 text-[#31b9b0]" />
                ) : (
                  <Bell
                    className={`h-4.5 w-4.5 ${
                      activeTab === 'mensagens' ? 'text-[#31b9b0]' : ''
                    }`}
                  />
                )}
                {unreadCount > 0 && (
                  <span className="absolute -right-2.5 -top-1 font-mono text-[10px] font-bold leading-none text-[#147A73] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </span>
              <span className="truncate">{t('navMensagens')}</span>
            </button>

            <button
              type="button"
              onClick={() => setReviewsModalOpen(true)}
              className="flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-medium text-[#5A6E71] transition-colors hover:text-[#1E2E2E]"
            >
              <Star className="h-4.5 w-4.5 fill-[#FAB80E] text-[#E09F00]" />
              <span className="truncate">
                {EXPERIENCE_TAB_LABELS[lang]?.nav || 'Experiência'}
              </span>
            </button>
          </div>
        </nav>
      )}
      <CustomSoundModal
        open={soundModalOpen}
        onClose={() => setSoundModalOpen(false)}
        scope="volunteer"
        lang={lang}
        globalSoundRaw={conteudos.custom_message_sound}
      />
      <VolunteerReviewsModal
        open={reviewsModalOpen}
        onClose={() => setReviewsModalOpen(false)}
        volunteer={activeVolunteer}
        volId={volId}
        lang={lang}
        reviewsRaw={conteudos.volunteer_reviews}
        onSubmitted={loadAll}
      />
      <ConfidentialOverlay lang={lang} />
      <OfflineIndicator lang={lang} />
    </div>
  );
}
