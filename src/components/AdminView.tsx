import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  Users,
  ClipboardCheck,
  Calendar,
  Clock,
  Bell,
  Tag,
  FileText,
  Eye,
  Volume2,
  VolumeX,
  RefreshCw,
  Menu,
  X,
  Pencil,
  Check,
  Send,
  ArrowLeft,
  Copy,
  Home,
  MessageCircle,
  Archive,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Search,
  Sparkles,
  Plus,
  Trash2,
  RotateCw,
  QrCode,
  Music,
  Square,
  Star,
  Lock,
  KeyRound,
} from 'lucide-react';
import type {
  AiPlanTemplate,
  AiPlanningCardData,
  Categoria,
  Conteudos,
  Horario,
  LangCode,
  Message,
  MultilingualTaskMap,
  Task,
  Volunteer,
  VolunteerHistoryRecord,
  VolunteerHistoryStatus,
} from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import {
  deleteRow,
  getConfigKey,
  getTable,
  isPendenteVol,
  patchSeguro,
  postSeguro,
  uploadFoto,
  upsertConfigKey,
} from '../services/supabase';
import {
  archiveVolunteerInHistory,
  cleanVolunteerReadableNotes,
  extractVolunteerMetadata,
  parseVolunteerHistory,
  reactivateVolunteerFromHistory,
  recordVolunteerHistory,
  syncVolunteersToHistory,
  VOL_HISTORY_KEY,
} from '../services/volunteerHistory';
import {
  playNotificationSound,
  stopNotificationSound,
  subscribeSoundPlayback,
  unlockAudioContext,
} from '../utils/soundAlert';
import { lsGet, lsSet } from '../utils/storage';
import {
  horarioBelongsToVolunteer,
  messageBelongsToVolunteer,
  normalizeText,
  taskBelongsToVolunteer,
} from '../utils/volunteerScope';
import { PWAInstallButton } from './PWAInstallButton';
import { AdminPasswordModal } from './AdminPasswordModal';
import type { AdminAuthMode } from '../services/adminAuth';
import {
  CATEGORIAS_PADRAO,
  CAT_SVG_OPTIONS,
  MODELOS_TAREFAS,
  SVG_ICONS,
  TASK_CATEGORY_CARDS,
  type TaskModelo,
  getTaskVisual,
} from '../utils/taskVisuals';
import { FlagIcon } from './FlagIcon';
import { VolunteerQrModal } from './VolunteerQrModal';
import { CustomSoundModal, SOUND_BUTTON_LABELS } from './CustomSoundModal';
import { AdminAiTab } from './admin/AdminAiTab';
import { AdminProgramaTab } from './admin/AdminProgramaTab';
import { AdminReviewsTab } from './admin/AdminReviewsTab';
import {
  VolunteerApprovalModal,
  type VolunteerApprovalOverrides,
} from './admin/VolunteerApprovalModal';
import { parseVolunteerReviews } from '../services/reviews';
import { AiPlanningSection, collectPlanningTaskIds } from './AiPlanningCard';
import { WeeklyProgramme } from './WeeklyProgramme';
import {
  ADMIN_LOCALE_MAP,
  ADMIN_TRAD,
  DIA_LABELS,
  FUNCAO_LABELS,
} from '../i18n/adminTranslations';
import { TRANSLATIONS } from '../i18n/translations';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  splitSchedulePrefix,
  translateTaskTextFallback,
} from '../utils/planI18n';
import {
  buildVolunteerLinkShareUrl,
  buildWhatsAppUrl,
  getWhatsAppLinkTarget,
  getWhatsAppOpenMode,
  hasContactedWhatsApp,
  markWhatsAppContacted,
  setWhatsAppOpenMode,
  type WhatsAppOpenMode,
} from '../utils/whatsapp';
import {
  getPushStats,
  sendPushNotification,
  type PushStats,
} from '../utils/pushNotifications';

type AdminTab =
  | 'admin'
  | 'voluntarios'
  | 'historico'
  | 'atividades'
  | 'horarios'
  | 'tarefas-semanais'
  | 'mensagens'
  | 'avaliacoes'
  | 'categorias'
  | 'conteudos'
  | 'volpanel';

type TaskSubtab = 'lista' | 'ia' | 'nova' | 'biblio';

interface AdminViewProps {
  volunteers: Volunteer[];
  tasks: Task[];
  categories: Categoria[];
  messages: Message[];
  horarios: Horario[];
  conteudos: Conteudos;
  lang: LangCode;
  lastSyncTime: string;
  syncError: boolean;
  adminAuthMode?: AdminAuthMode;
  onLockAdmin?: () => void;
  onSetLang: (lang: LangCode) => void;
  onReload: () => Promise<void>;
  onSwitchToVolunteerApp: () => void;
  onSwitchToPortal?: () => void;
}

const LANG_OPTIONS: { code: LangCode; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'ca', name: 'Català' },
];

const FUNCAO_OPTIONS = [
  'Recepção',
  'Cozinha',
  'Limpeza',
  'Meditação / Sala',
  'Loja / Livraria',
  'Som / Técnica',
  'Tradução',
  'Eventos',
  'Jardim',
  'Outro',
];

const DIAS_SEMANA = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

function hojeISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function diasRestantes(d?: string | null): number | null {
  if (!d) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const fim = new Date(`${d}T00:00:00`);
  if (Number.isNaN(fim.getTime())) return null;
  return Math.ceil((fim.getTime() - hoje.getTime()) / 86400000);
}

function initials(nome?: string | null): string {
  return (nome || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function VolunteerAvatar({
  src,
  nome,
  sizeClass = 'h-10 w-10 rounded-xl text-xs',
}: {
  src?: string | null;
  nome?: string | null;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={nome || 'Voluntário'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`shrink-0 border border-[#E6DDD6] bg-white object-cover ${sizeClass}`}
      />
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center border border-[#9ECBD0] bg-[#E6F3F5] font-bold text-[#006D79] ${sizeClass}`}
    >
      {initials(nome)}
    </div>
  );
}

function isTaskDone(t: Task): boolean {
  return t.status === 'concluida' || t.concluida === true;
}

export const AdminView: React.FC<AdminViewProps> = ({
  volunteers,
  tasks,
  categories,
  messages,
  horarios,
  conteudos,
  lang,
  lastSyncTime,
  syncError,
  adminAuthMode = 'stored',
  onLockAdmin,
  onSetLang,
  onReload,
  onSwitchToVolunteerApp,
  onSwitchToPortal,
}) => {
  const [adminPasswordModalOpen, setAdminPasswordModalOpen] = useState(false);
  const [copiedVolLink, setCopiedVolLink] = useState(false);
  const [showManualVolLink, setShowManualVolLink] = useState(false);
  const [customWaPhone, setCustomWaPhone] = useState('');
  const [waMode, setWaMode] = useState<WhatsAppOpenMode>(() => getWhatsAppOpenMode());
  const [waTick, setWaTick] = useState(0);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrInitialVolId, setQrInitialVolId] = useState('');

  const openVolunteerQr = (volIdToFocus = '') => {
    setQrInitialVolId(volIdToFocus);
    setQrModalOpen(true);
  };

  const stripUiEmoji = (text: string) =>
    text
      .replace(
        /^[\s\u2705\u23F3\u{1F50D}\u{1F4CB}\u21A9\uFE0F\u2728\u26A1\u{1F5D1}\u{1F4AC}\u{1F5C4}\u{1F512}\u{1F504}\u{1F4E5}\u{1F552}\u{1F514}\u{1F3F7}\u{1F4DD}\u{1F4BE}\u2795\u270D\u{1F680}\u{1F389}\u26A0\u274C\u267B\u{1F4F1}\u{1F4E3}\u{1F4E9}\u{1F64B}\u27A1\u{1F517}\u{1F464}\u{1F4C5}\u25CF\u2715]+/gu,
        ''
      )
      .replace(/[\u{1F389}\u{1F512}\u2728\u26A1]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

  const tr = (key: string) =>
    stripUiEmoji(ADMIN_TRAD[lang]?.[key] || ADMIN_TRAD.pt[key] || key);
  const volLinkUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/voluntario?inicio=1`
      : '/voluntario?inicio=1';
  const waAnyVolLinkUrl = buildVolunteerLinkShareUrl(
    volLinkUrl,
    tr('waInviteVolPrefix'),
    customWaPhone
  );
  const waSidebarVolLinkUrl = buildVolunteerLinkShareUrl(volLinkUrl, tr('waInviteVolPrefix'));

  const handleChangeWaMode = (next: WhatsAppOpenMode) => {
    setWaMode(next);
    setWhatsAppOpenMode(next);
  };

  const handleCopyVolLink = async () => {
    const ok = await copyTextToClipboard(volLinkUrl);
    if (ok) {
      setCopiedVolLink(true);
      setShowManualVolLink(false);
      window.setTimeout(() => setCopiedVolLink(false), 2400);
    } else {
      setCopiedVolLink(false);
      setShowManualVolLink(true);
    }
  };
  const localeCode = ADMIN_LOCALE_MAP[lang] || 'pt-BR';
  const trRole = (val?: string | null) => {
    const raw = (val || '').trim();
    if (!raw) return tr('volunteerRoleDefault');
    return FUNCAO_LABELS[lang]?.[raw] || raw;
  };
  const trDay = (val?: string | null) => {
    const raw = (val || '').trim();
    if (!raw) return '—';
    return DIA_LABELS[lang]?.[raw] || raw;
  };

  const [abaAtual, setAbaAtual] = useState<AdminTab>('admin');
  const [taskSubtab, setTaskSubtab] = useState<TaskSubtab>('lista');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(
    () => lsGet('kmc_admin_sound') !== 'false'
  );
  const [adminSoundModalOpen, setAdminSoundModalOpen] = useState(false);
  const [adminSoundPlaying, setAdminSoundPlaying] = useState(false);
  const [liveBanner, setLiveBanner] = useState<{
    title: string;
    desc: string;
    reviewVol?: Volunteer;
  } | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [approvalReviewVolId, setApprovalReviewVolId] = useState<string | null>(null);

  // Live change detection refs
  const knownDoneIdsRef = useRef<Set<string> | null>(null);
  const knownPendVolIdsRef = useRef<Set<string> | null>(null);
  const knownVolNoteIdsRef = useRef<Set<string> | null>(null);
  const [todayOnlyPending, setTodayOnlyPending] = useState(true);
  const [overviewTab, setOverviewTab] = useState<'today' | 'pending' | 'done'>('today');
  const [expandedAlertSection, setExpandedAlertSection] = useState<
    'none' | 'approvals' | 'notes' | 'radar'
  >('none');
  const [expandedTodayVolId, setExpandedTodayVolId] = useState<string | null>(null);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  useEffect(() => {
    const doneIds = new Set(tasks.filter(isTaskDone).map((x) => String(x.id)));
    if (knownDoneIdsRef.current === null) {
      knownDoneIdsRef.current = doneIds;
    } else {
      const newlyDone = tasks.filter(
        (x) => isTaskDone(x) && !knownDoneIdsRef.current?.has(String(x.id))
      );
      knownDoneIdsRef.current = doneIds;
      if (newlyDone.length > 0) {
        const first = newlyDone[0];
        setLiveBanner({
          title: tr('liveTaskDone'),
          desc: `${first.titulo}${first.responsavel ? ` — ${tr('liveTaskBy')} ${first.responsavel}` : ''}`,
        });
        if (soundOnRef.current) {
          void playNotificationSound('admin', conteudos.custom_message_sound);
        }
      }
    }

    const pendIds = new Set(volunteers.filter(isPendenteVol).map((x) => String(x.id)));
    if (knownPendVolIdsRef.current === null) {
      knownPendVolIdsRef.current = pendIds;
    } else {
      const newlyPend = volunteers.filter(
        (x) => isPendenteVol(x) && !knownPendVolIdsRef.current?.has(String(x.id))
      );
      knownPendVolIdsRef.current = pendIds;
      if (newlyPend.length > 0) {
        const firstPend = newlyPend[0];
        const firstMeta = extractVolunteerMetadata(firstPend);
        const summaryParts = [
          firstMeta.nome,
          firstMeta.telefone,
          firstMeta.email,
          firstMeta.dataEntrada
            ? `${firstMeta.dataEntrada}${firstMeta.dataSaida ? ` → ${firstMeta.dataSaida}` : ''}`
            : '',
        ].filter(Boolean);
        setLiveBanner({
          title: tr('liveNewPending'),
          desc: summaryParts.join(' · ') || tr('volunteerRoleDefault'),
          reviewVol: firstPend,
        });
        if (soundOnRef.current) {
          void playNotificationSound('admin', conteudos.custom_message_sound);
        }
      }
    }

    const volNotes = messages.filter((m) => m.type === 'vol_admin');
    const volNoteIds = new Set(volNotes.map((m) => String(m.id)));
    if (knownVolNoteIdsRef.current === null) {
      knownVolNoteIdsRef.current = volNoteIds;
    } else {
      const newlyNotes = volNotes.filter((m) => !knownVolNoteIdsRef.current?.has(String(m.id)));
      knownVolNoteIdsRef.current = volNoteIds;
      if (newlyNotes.length > 0) {
        const n = newlyNotes[0];
        setLiveBanner({
          title: `${tr('liveNoteFrom')} ${n.recipient_name || tr('volunteerRoleDefault')}`,
          desc: n.message || n.content || '',
        });
        if (soundOnRef.current) {
          void playNotificationSound('admin', conteudos.custom_message_sound);
        }
      }
    }
  }, [tasks, volunteers, messages, lang, conteudos.custom_message_sound]);

  useEffect(() => {
    return subscribeSoundPlayback((playing) => {
      setAdminSoundPlaying(playing);
    });
  }, []);

  const handleToggleSound = () => {
    unlockAudioContext();
    const next = !soundOn;
    setSoundOn(next);
    lsSet('kmc_admin_sound', String(next));
    if (next) {
      void playNotificationSound('admin', conteudos.custom_message_sound);
    } else {
      stopNotificationSound();
    }
  };

  // Volunteers state
  const [searchVol, setSearchVol] = useState('');
  const [editVolId, setEditVolId] = useState<string | number | null>(null);
  const [vNome, setVNome] = useState('');
  const [vFuncao, setVFuncao] = useState('Recepção');
  const [vTel, setVTel] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vEntrada, setVEntrada] = useState(() => hojeISO());
  const [vSaida, setVSaida] = useState('');
  const [vNotas, setVNotas] = useState('');
  const [vFoto, setVFoto] = useState<File | null>(null);
  const [volStatus, setVolStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savingVol, setSavingVol] = useState(false);

  // Tasks state
  const [filterStatus, setFilterStatus] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [filterVol, setFilterVol] = useState('');
  const [searchTask, setSearchTask] = useState('');
  const [editTaskId, setEditTaskId] = useState<string | number | null>(null);
  const [tTitulo, setTTitulo] = useState('');
  const [tCategoria, setTCategoria] = useState('');
  const [tVoluntario, setTVoluntario] = useState('');
  const [tData, setTData] = useState(() => hojeISO());
  const [tInicio, setTInicio] = useState('');
  const [tFim, setTFim] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [catManuallyEdited, setCatManuallyEdited] = useState(false);
  const [descManuallyEdited, setDescManuallyEdited] = useState(false);
  const [tarStatus, setTarStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // Quick category creator inside Atividades
  const [cNomeRapido, setCNomeRapido] = useState('');
  const [cIconeRapido, setCIconeRapido] = useState('general');
  const [cCorRapido, setCCorRapido] = useState('#006D79');
  const [catRapidoStatus, setCatRapidoStatus] = useState<{ ok: boolean; msg: string } | null>(
    null
  );

  // Library & batch state
  const [searchModelo, setSearchModelo] = useState('');
  const [modeloCatFilter, setModeloCatFilter] = useState('Todas');
  const [selectedBatchIndices, setSelectedBatchIndices] = useState<Set<number>>(new Set());
  const [batchVol, setBatchVol] = useState('');
  const [batchData, setBatchData] = useState(() => hojeISO());
  const [assignStatus, setAssignStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [quickAssignModelo, setQuickAssignModelo] = useState<TaskModelo | null>(null);
  const [quickAssignVol, setQuickAssignVol] = useState('');
  const [quickAssignDate, setQuickAssignDate] = useState(() => hojeISO());

  // Horários state
  const [horSubtitulo, setHorSubtitulo] = useState(conteudos.horarios_subtitle || '');
  const [hTitulo, setHTitulo] = useState('');
  const [hDia, setHDia] = useState('Segunda');
  const [hInicio, setHInicio] = useState('10:00');
  const [hFim, setHFim] = useState('11:00');
  const [hResp, setHResp] = useState('');
  const [horStatus, setHorStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // Messages state
  const [msgMode, setMsgMode] = useState<'ind' | 'grp'>('ind');
  const [msgVolId, setMsgVolId] = useState('');
  const [msgIndText, setMsgIndText] = useState('');
  const [msgGroupText, setMsgGroupText] = useState('');
  const [msgIndStatus, setMsgIndStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [msgGroupStatus, setMsgGroupStatus] = useState<{ ok: boolean; msg: string } | null>(
    null
  );
  const [sendPushEnabled, setSendPushEnabled] = useState<boolean>(true);
  const [pushStats, setPushStats] = useState<PushStats>({
    totalDevices: 0,
    volunteerNames: [],
  });

  useEffect(() => {
    if (abaAtual === 'mensagens') {
      void getPushStats().then(setPushStats);
    }
  }, [abaAtual]);

  // Categories state
  const [cNome, setCNome] = useState('');
  const [cIcone, setCIcone] = useState('temple');
  const [cCor, setCCor] = useState('#006D79');
  const [cImagem, setCImagem] = useState('');
  const [catStatus, setCatStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // Contents state
  const [ctBienvenida, setCtBienvenida] = useState(
    conteudos.bienvenida || 'Bem-vindo ao KMC Barcelona'
  );
  const [ctRecomendacoes, setCtRecomendacoes] = useState(conteudos.recomendacoes || '');
  const [ctNota, setCtNota] = useState(conteudos.nota || '');
  const [ctStatus, setCtStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // Volunteer preview & permanent admin-only history state
  const [volPanelId, setVolPanelId] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | VolunteerHistoryStatus>(
    'all'
  );
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [confirmFinishVolKey, setConfirmFinishVolKey] = useState<string | null>(null);
  const [reactivatingHistoryId, setReactivatingHistoryId] = useState<string | null>(null);
  const [historyActionStatus, setHistoryActionStatus] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  const [lazyHistoryRaw, setLazyHistoryRaw] = useState<string>('');
  const [lazyHistoryLoaded, setLazyHistoryLoaded] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    void getConfigKey(VOL_HISTORY_KEY, 9000)
      .then((row) => {
        if (!active) return;
        setLazyHistoryRaw(row?.valor || '');
        setLazyHistoryLoaded(true);
      })
      .catch(() => {
        if (active) setLazyHistoryLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [abaAtual]);

  const volunteerHistory = useMemo<VolunteerHistoryRecord[]>(
    () => parseVolunteerHistory(conteudos.voluntarios_historico_admin || lazyHistoryRaw),
    [conteudos.voluntarios_historico_admin, lazyHistoryRaw]
  );

  // Sync loaded contents when props change
  useEffect(() => {
    setHorSubtitulo((prev) => prev || conteudos.horarios_subtitle || '');
    setCtBienvenida((prev) =>
      conteudos.bienvenida !== undefined ? conteudos.bienvenida : prev
    );
    setCtRecomendacoes((prev) =>
      conteudos.recomendacoes !== undefined ? conteudos.recomendacoes : prev
    );
    setCtNota((prev) => (conteudos.nota !== undefined ? conteudos.nota : prev));
  }, [conteudos.bienvenida, conteudos.horarios_subtitle, conteudos.nota, conteudos.recomendacoes]);

  const activeVolunteers = useMemo(
    () => volunteers.filter((v) => !isPendenteVol(v)),
    [volunteers]
  );
  const pendingVolunteers = useMemo(
    () => volunteers.filter(isPendenteVol),
    [volunteers]
  );

  const autoRenewConfig = useMemo<{ enabled: boolean; days: number }>(() => {
    try {
      const raw = conteudos.auto_renew_weekly_vols;
      if (!raw) return { enabled: false, days: 7 };
      const parsed = JSON.parse(raw) as { enabled?: unknown; days?: unknown };
      const parsedDays = Number(parsed.days);
      return {
        enabled: Boolean(parsed.enabled),
        days:
          Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 365
            ? Math.round(parsedDays)
            : 7,
      };
    } catch {
      return { enabled: false, days: 7 };
    }
  }, [conteudos.auto_renew_weekly_vols]);

  const [autoRenewDaysDraft, setAutoRenewDaysDraft] = useState<string>(() =>
    String(autoRenewConfig.days)
  );
  const [savingAutoRenew, setSavingAutoRenew] = useState(false);
  const [customRenewVolId, setCustomRenewVolId] = useState<string | null>(null);
  const [customRenewDaysInput, setCustomRenewDaysInput] = useState<string>('7');
  const autoRenewProcessedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setAutoRenewDaysDraft(String(autoRenewConfig.days));
  }, [autoRenewConfig.days]);

  useEffect(() => {
    if (!autoRenewConfig.enabled || activeVolunteers.length === 0) return;
    const todayStr = hojeISO();
    const stepDays = autoRenewConfig.days || 7;
    const candidates = activeVolunteers.filter((v) => {
      if (!v.data_saida) return false;
      if (v.data_saida > todayStr) return false;
      const sig = `${String(v.id)}:${v.data_saida}:${stepDays}`;
      return !autoRenewProcessedRef.current.has(sig);
    });
    if (candidates.length === 0) return;

    let active = true;
    candidates.forEach((v) => {
      autoRenewProcessedRef.current.add(`${String(v.id)}:${v.data_saida}:${stepDays}`);
    });

    void (async () => {
      const renewedNames: string[] = [];
      for (const v of candidates) {
        const base = new Date(`${v.data_saida}T00:00:00`);
        base.setDate(base.getDate() + stepDays);
        let nova = base.toISOString().slice(0, 10);
        if (nova <= todayStr) {
          const fromToday = new Date(`${todayStr}T00:00:00`);
          fromToday.setDate(fromToday.getDate() + stepDays);
          nova = fromToday.toISOString().slice(0, 10);
        }
        try {
          await patchSeguro('voluntarios', v.id, { data_saida: nova });
          void recordVolunteerHistory(
            { ...v, data_saida: nova },
            { status: 'ativo', tasks }
          ).catch(() => {});
          renewedNames.push(`${v.nome || v.name || '—'} → ${nova}`);
        } catch {
          autoRenewProcessedRef.current.delete(`${String(v.id)}:${v.data_saida}:${stepDays}`);
        }
      }
      if (active && renewedNames.length > 0) {
        setVolStatus({
          ok: true,
          msg: `${tr('autoRenewedNotice').replace('{days}', String(stepDays))} ${renewedNames.join(', ')}`,
        });
        await onReload();
      }
    })();

    return () => {
      active = false;
    };
  }, [activeVolunteers, autoRenewConfig.days, autoRenewConfig.enabled, onReload, tasks, tr]);

  const lastHistorySyncSigRef = useRef<string>('');
  useEffect(() => {
    if (volunteers.length === 0 || !lazyHistoryLoaded) return;
    const rawHistory = conteudos.voluntarios_historico_admin || lazyHistoryRaw || '';
    const sig = JSON.stringify({
      v: volunteers.map((x) => [
        x.id,
        x.nome || x.name,
        x.funcao,
        x.telefone || x.whatsapp,
        x.email,
        x.data_entrada,
        x.data_saida,
        x.status_aprovacao,
        x.aprovado,
        x.notas,
      ]),
      t: tasks.map((tk) => [tk.id, tk.responsavel, tk.status, tk.concluida, tk.titulo]),
      hLen: volunteerHistory.length,
    });
    if (lastHistorySyncSigRef.current === sig) return;
    lastHistorySyncSigRef.current = sig;

    let active = true;
    const timer = window.setTimeout(() => {
      void syncVolunteersToHistory(volunteers, tasks, rawHistory)
        .then((res) => {
          if (active && res.changed) {
            setLazyHistoryRaw(JSON.stringify(res.list));
          }
        })
        .catch(() => {});
    }, 1200);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    volunteers,
    tasks,
    conteudos.voluntarios_historico_admin,
    lazyHistoryRaw,
    lazyHistoryLoaded,
    volunteerHistory.length,
  ]);

  useEffect(() => {
    if (!msgVolId && activeVolunteers.length > 0) {
      setMsgVolId(String(activeVolunteers[0].id));
    }
    if (!quickAssignVol && activeVolunteers.length > 0) {
      setQuickAssignVol(activeVolunteers[0].nome || activeVolunteers[0].name || '');
    }
  }, [activeVolunteers, msgVolId, quickAssignVol]);

  const doneTasks = useMemo(() => tasks.filter(isTaskDone), [tasks]);
  const openTasks = useMemo(() => tasks.filter((x) => !isTaskDone(x)), [tasks]);
  const donePercent = tasks.length
    ? Math.round((doneTasks.length / tasks.length) * 100)
    : 0;

  const publishedPlannings = useMemo<AiPlanningCardData[]>(() => {
    try {
      if (!conteudos.ai_plannings) return [];
      const parsed = JSON.parse(conteudos.ai_plannings);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [conteudos.ai_plannings]);

  const planTemplates = useMemo<AiPlanTemplate[]>(() => {
    try {
      if (!conteudos.ai_plan_templates) return [];
      const parsed = JSON.parse(conteudos.ai_plan_templates);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [conteudos.ai_plan_templates]);

  const volFeedbackMessages = useMemo(
    () => messages.filter((m) => m.type === 'vol_admin'),
    [messages]
  );

  const arrivalDepartureRadar = useMemo(() => {
    const todayStr = hojeISO();
    const arriving = activeVolunteers.filter((v) => {
      if (!v.data_entrada) return false;
      const diff = diasRestantes(v.data_entrada);
      return v.data_entrada === todayStr || (diff !== null && diff >= 0 && diff <= 2);
    });
    const leaving = activeVolunteers.filter((v) => {
      const diff = diasRestantes(v.data_saida);
      return diff !== null && diff <= 3;
    });
    return { arriving, leaving };
  }, [activeVolunteers]);

  const buildVolunteerWaLink = (v: Volunteer, volTasks?: Task[]) => {
    void waTick;
    const tel = v.telefone || v.whatsapp || '';
    if (!tel) return '';
    if (hasContactedWhatsApp(tel)) {
      return buildWhatsAppUrl(tel, undefined, waMode);
    }
    const nome = v.nome || v.name || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const list = (volTasks || tasks.filter((tk) => taskBelongsToVolunteer(tk, v, String(v.id))))
      .filter((tk) => !isTaskDone(tk))
      .slice(0, 8);
    const lines = [
      `${tr('waHello')} ${nome}!`,
      list.length > 0
        ? `${tr('waPendingIntro')}\n${list
            .map((tk) => `• ${tk.hora_inicio ? `${tk.hora_inicio} ` : ''}${tk.titulo}`)
            .join('\n')}`
        : tr('waCheckIntro'),
      origin ? `Link: ${origin}/voluntario` : '',
    ].filter(Boolean);
    return buildWhatsAppUrl(tel, lines.join('\n\n'), waMode);
  };

  const todaySummary = useMemo(() => {
    const todayStr = hojeISO();
    return activeVolunteers
      .map((v) => {
        const allMine = tasks.filter((tk) => taskBelongsToVolunteer(tk, v, String(v.id)));
        const todayMine = allMine.filter((tk) => {
          const d = tk.data_limite || tk.data;
          return !d || d === todayStr;
        });
        const pendingToday = todayMine.filter((tk) => !isTaskDone(tk));
        const doneToday = todayMine.filter(isTaskDone);
        return {
          volunteer: v,
          todayTasks: todayMine,
          pendingToday,
          doneToday,
        };
      })
      .filter((row) => row.todayTasks.length > 0);
  }, [activeVolunteers, tasks]);

  const allCategoryNames = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    [
      ...categories.map((c) => c.nome),
      ...TASK_CATEGORY_CARDS.map((c) => c.categoria),
      ...MODELOS_TAREFAS.map((m) => m.categoria),
    ].forEach((n) => {
      const clean = String(n || '').trim();
      if (clean && !seen.has(normalizeText(clean))) {
        seen.add(normalizeText(clean));
        list.push(clean);
      }
    });
    return list;
  }, [categories]);

  const menuGo = (tab: AdminTab) => {
    setAbaAtual(tab);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalSearch = (val: string) => {
    setGlobalSearch(val);
    setSearchVol(val);
    setSearchTask(val);
  };

  const execDelete = async (table: string, id: string | number) => {
    setConfirmDeleteKey(null);
    setConfirmFinishVolKey(null);
    try {
      if (table === 'voluntarios') {
        const targetVol = volunteers.find((x) => String(x.id) === String(id));
        if (targetVol) {
          await archiveVolunteerInHistory(
            targetVol,
            tasks,
            'removido',
            isPendenteVol(targetVol)
              ? 'Cadastro pendente rejeitado/removido'
              : 'Removido da lista ativa pelo Admin'
          );
        }
      }
      await deleteRow(table, id);
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errDelete')}`,
      });
    }
  };

  const handleFinishVolunteerStay = async (v: Volunteer) => {
    setConfirmFinishVolKey(null);
    setConfirmDeleteKey(null);
    try {
      await archiveVolunteerInHistory(
        v,
        tasks,
        'concluido',
        `Estadia concluída em ${hojeISO()}`
      );
      await deleteRow('voluntarios', v.id);
      setVolStatus({ ok: true, msg: tr('stayConcludedOk') });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errDelete')}`,
      });
    }
  };

  const handleReactivateFromHistory = async (record: VolunteerHistoryRecord) => {
    setReactivatingHistoryId(record.historyId);
    setHistoryActionStatus(null);
    try {
      await reactivateVolunteerFromHistory(record);
      setHistoryActionStatus({ ok: true, msg: tr('reactivatedOk') });
      await onReload();
    } catch (err) {
      setHistoryActionStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errReactivate')}`,
      });
    } finally {
      setReactivatingHistoryId(null);
    }
  };

  // Volunteers handlers
  const handleApproveVolunteer = async (
    v: Volunteer,
    overrides?: VolunteerApprovalOverrides
  ) => {
    try {
      const notas = (v.notas || '').replace('PENDENTE_APROVACAO', 'APROVADO');
      const nextFuncao = overrides?.funcao?.trim() || v.funcao || 'Voluntário';
      const nextEntrada =
        overrides && overrides.data_entrada !== undefined
          ? overrides.data_entrada
          : v.data_entrada ?? null;
      const nextSaida =
        overrides && overrides.data_saida !== undefined
          ? overrides.data_saida
          : v.data_saida ?? null;

      await patchSeguro('voluntarios', v.id, {
        ativo: true,
        aprovado: true,
        status_aprovacao: 'aprovado',
        funcao: nextFuncao,
        data_entrada: nextEntrada,
        data_saida: nextSaida,
        notas,
      });

      void recordVolunteerHistory(
        {
          ...v,
          ativo: true,
          aprovado: true,
          status_aprovacao: 'aprovado',
          funcao: nextFuncao,
          data_entrada: nextEntrada,
          data_saida: nextSaida,
          notas,
        },
        { status: 'ativo', tasks }
      ).catch(() => {});

      // Automatic welcome message on approval
      const volName = v.nome || v.name || 'Voluntário';
      const welcomeBase = conteudos.bienvenida?.trim() || 'Bem-vindo(a) ao KMC Barcelona!';
      const recs = conteudos.recomendacoes?.trim();
      const welcomeBody = recs
        ? `Olá ${volName}! O seu acesso foi aprovado.\n\n${welcomeBase}\n${recs}`
        : `Olá ${volName}! O seu acesso foi aprovado.\n\n${welcomeBase}`;
      try {
        await postSeguro('mensagens', {
          volunteer_id: v.id,
          recipient_name: volName,
          message: welcomeBody,
          content: welcomeBody,
          is_group: false,
          type: 'individual',
        });
        void sendPushNotification({
          targetType: 'individual',
          volunteerId: v.id,
          volunteerName: volName,
          title: 'KMC Barcelona · Acesso aprovado',
          body: welcomeBody,
          url: '/voluntario',
          tag: `kmc-welcome-${String(v.id)}`,
        });
      } catch {
        // Welcome message is secondary; approval succeeded
      }

      const remainingPend = pendingVolunteers.filter((item) => String(item.id) !== String(v.id));
      if (approvalReviewVolId && String(approvalReviewVolId) === String(v.id)) {
        setApprovalReviewVolId(remainingPend[0] ? String(remainingPend[0].id) : null);
      }

      setVolStatus({
        ok: true,
        msg:
          lang === 'es'
            ? `✅ ¡${volName} aprobado/a y mensaje de bienvenida enviado!`
            : lang === 'en'
            ? `✅ ${volName} approved and welcome message sent!`
            : lang === 'ca'
            ? `✅ ${volName} aprovat/da i missatge de benvinguda enviat!`
            : `✅ ${volName} aprovado(a) e mensagem de boas-vindas enviada!`,
      });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errApprove')}`,
      });
    }
  };

  const startEditVolunteer = (v: Volunteer) => {
    setEditVolId(v.id);
    setVNome(v.nome || v.name || '');
    setVFuncao(v.funcao || 'Recepção');
    setVTel(v.telefone || v.whatsapp || '');
    setVEmail(v.email || '');
    setVEntrada(v.data_entrada || '');
    setVSaida(v.data_saida || '');
    setVNotas(v.notas || '');
    menuGo('voluntarios');
  };

  const cancelVolunteerEdit = () => {
    setEditVolId(null);
    setVNome('');
    setVFuncao('Recepção');
    setVTel('');
    setVEmail('');
    setVEntrada(hojeISO());
    setVSaida('');
    setVNotas('');
    setVFoto(null);
  };

  const handleSaveVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vNome.trim()) {
      setVolStatus({ ok: false, msg: tr('warnFillName') });
      return;
    }
    setSavingVol(true);
    try {
      let notasFinal = vNotas.trim();
      if (vFoto) {
        const url = await uploadFoto(vFoto, true);
        if (url) {
          notasFinal = `${notasFinal ? `${notasFinal} | ` : ''}foto:${url}`;
        }
      }
      const tel = vTel.trim() || null;
      const payload = {
        nome: vNome.trim(),
        funcao: vFuncao,
        telefone: tel,
        whatsapp: tel,
        email: vEmail.trim() || null,
        data_entrada: vEntrada || null,
        data_saida: vSaida || null,
        notas: notasFinal || null,
        ativo: true,
        aprovado: true,
        status_aprovacao: 'aprovado',
      };
      if (editVolId != null) {
        const updatedRows = await patchSeguro<Volunteer>('voluntarios', editVolId, payload);
        const savedRow =
          (Array.isArray(updatedRows) && updatedRows[0]) || { id: editVolId, ...payload };
        void recordVolunteerHistory(savedRow, { status: 'ativo', tasks }).catch(() => {});
        setVolStatus({ ok: true, msg: tr('okVolUpdated') });
      } else {
        const createdRows = await postSeguro<Volunteer>('voluntarios', payload);
        const savedRow = (Array.isArray(createdRows) && createdRows[0]) || payload;
        void recordVolunteerHistory(savedRow, {
          status: 'ativo',
          origem: 'admin',
          tasks,
        }).catch(() => {});
        setVolStatus({ ok: true, msg: tr('okVolSaved') });
      }
      cancelVolunteerEdit();
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSaveVol')}`,
      });
    } finally {
      setSavingVol(false);
    }
  };

  const handleSaveAutoRenewConfig = async (nextEnabled: boolean, overrideDays?: number) => {
    const rawDays = overrideDays ?? Number(autoRenewDaysDraft);
    const safeDays =
      Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.round(rawDays) : 7;
    setSavingAutoRenew(true);
    try {
      await upsertConfigKey(
        'auto_renew_weekly_vols',
        JSON.stringify({ enabled: nextEnabled, days: safeDays })
      );
      setAutoRenewDaysDraft(String(safeDays));
      setVolStatus({ ok: true, msg: tr('autoRenewSavedOk') });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errRenew')}`,
      });
    } finally {
      setSavingAutoRenew(false);
    }
  };

  const handleRenewVolunteer = async (v: Volunteer, days = 7) => {
    const safeDays = Number.isFinite(days) && days >= 1 ? Math.round(days) : 7;
    const base = v.data_saida ? new Date(`${v.data_saida}T00:00:00`) : new Date();
    base.setDate(base.getDate() + safeDays);
    const nova = base.toISOString().slice(0, 10);
    try {
      await patchSeguro('voluntarios', v.id, { data_saida: nova });
      void recordVolunteerHistory(
        { ...v, data_saida: nova },
        { status: isPendenteVol(v) ? 'pendente' : 'ativo', tasks }
      ).catch(() => {});
      setCustomRenewVolId(null);
      setVolStatus({ ok: true, msg: `${tr('okRenewedUntil')} ${nova} (+${safeDays}d)` });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errRenew')}`,
      });
    }
  };

  // Tasks handlers
  const handleToggleTask = async (tk: Task) => {
    const done = isTaskDone(tk);
    try {
      await patchSeguro('tarefas', tk.id, {
        status: done ? 'pendente' : 'concluida',
        concluida: !done,
      });
      await onReload();
    } catch (err) {
      setTarStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errUpdateTask')}`,
      });
    }
  };

  const resetTaskForm = () => {
    setEditTaskId(null);
    setCatManuallyEdited(false);
    setDescManuallyEdited(false);
    setTTitulo('');
    setTCategoria('');
    setTVoluntario('');
    setTData(hojeISO());
    setTInicio('');
    setTFim('');
    setTDesc('');
  };

  const openNewTask = () => {
    resetTaskForm();
    menuGo('atividades');
    setTaskSubtab('nova');
  };

  const startEditTask = (tk: Task) => {
    setEditTaskId(tk.id);
    setCatManuallyEdited(Boolean(tk.categoria));
    setDescManuallyEdited(Boolean(tk.descricao));
    setTTitulo(tk.titulo || '');
    setTCategoria(tk.categoria || '');
    setTVoluntario(tk.responsavel || '');
    setTData(tk.data_limite || tk.data || hojeISO());
    setTInicio(tk.hora_inicio || '');
    setTFim(tk.hora_fim || '');
    setTDesc(tk.descricao || '');
    menuGo('atividades');
    setTaskSubtab('nova');
  };

  const handleTaskTitleChange = (val: string) => {
    setTTitulo(val);
    const vis = getTaskVisual(val, '');
    if (!catManuallyEdited && vis.catAuto) {
      setTCategoria(vis.catAuto);
    }
    if (!descManuallyEdited && val.trim().length >= 3) {
      setTDesc(vis.descAuto);
    }
  };

  const selectVisualCategory = (catName: string) => {
    setCatManuallyEdited(true);
    setTCategoria(catName);
    const vis = getTaskVisual(catName, catName);
    if (!tTitulo.trim()) setTTitulo(catName);
    if (!descManuallyEdited) setTDesc(vis.descAuto);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitulo.trim()) {
      setTarStatus({ ok: false, msg: tr('warnFillTitle') });
      return;
    }
    const existing = editTaskId != null ? tasks.find((x) => x.id === editTaskId) : undefined;
    const doneNow = existing ? isTaskDone(existing) : false;
    const vis = getTaskVisual(tTitulo, tCategoria);
    const payload = {
      titulo: tTitulo.trim(),
      categoria: tCategoria || vis.catAuto || null,
      responsavel: tVoluntario || null,
      data_limite: tData || null,
      data: tData || null,
      hora_inicio: tInicio || null,
      hora_fim: tFim || null,
      descricao: tDesc.trim() || vis.descAuto || null,
      status: doneNow ? 'concluida' : 'pendente',
      concluida: doneNow,
    };

    try {
      if (editTaskId != null) {
        await patchSeguro('tarefas', editTaskId, payload);
        try {
          const row = await getConfigKey('ai_plannings').catch(() => null);
          if (row?.valor) {
            const parsed = JSON.parse(row.valor) as AiPlanningCardData[];
            if (Array.isArray(parsed)) {
              const split = splitSchedulePrefix(payload.titulo);
              const cleanTitle = split.body.trim() || payload.titulo;
              const horarioFromFields =
                tInicio || tFim
                  ? `${tInicio || ''}${tFim ? `-${tFim}` : 'h'}`
                  : split.prefix.replace(/\s*[·\-:]\s*$/, '').trim();
              const nextCat = String(payload.categoria || 'Geral');
              const nextDesc = String(payload.descricao || '');
              const newVis = getTaskVisual(cleanTitle, nextCat);
              const nextTranslations: MultilingualTaskMap = {
                pt: {
                  titulo:
                    lang === 'pt'
                      ? cleanTitle
                      : translateTaskTextFallback(cleanTitle, 'pt', 'titulo'),
                  categoria: translateTaskTextFallback(nextCat, 'pt', 'categoria'),
                  descricao: translateTaskTextFallback(nextDesc, 'pt', 'descricao'),
                },
                es: {
                  titulo:
                    lang === 'es'
                      ? cleanTitle
                      : translateTaskTextFallback(cleanTitle, 'es', 'titulo'),
                  categoria: translateTaskTextFallback(nextCat, 'es', 'categoria'),
                  descricao: translateTaskTextFallback(nextDesc, 'es', 'descricao'),
                },
                en: {
                  titulo:
                    lang === 'en'
                      ? cleanTitle
                      : translateTaskTextFallback(cleanTitle, 'en', 'titulo'),
                  categoria: translateTaskTextFallback(nextCat, 'en', 'categoria'),
                  descricao: translateTaskTextFallback(nextDesc, 'en', 'descricao'),
                },
                ca: {
                  titulo:
                    lang === 'ca'
                      ? cleanTitle
                      : translateTaskTextFallback(cleanTitle, 'ca', 'titulo'),
                  categoria: translateTaskTextFallback(nextCat, 'ca', 'categoria'),
                  descricao: translateTaskTextFallback(nextDesc, 'ca', 'descricao'),
                },
              };

              let changedPlan = false;
              const nextPlans = parsed.map((plan) => {
                let touched = false;
                const nextSteps = (plan.steps || []).map((st) => {
                  if (String(st.taskId ?? '') !== String(editTaskId)) return st;
                  touched = true;
                  changedPlan = true;
                  return {
                    ...st,
                    horario: horarioFromFields || st.horario || '',
                    titulo: cleanTitle,
                    categoria: nextCat,
                    iconKey: newVis.key || st.iconKey || 'general',
                    descricao: nextDesc,
                    translations: nextTranslations,
                  };
                });
                return touched ? { ...plan, steps: nextSteps } : plan;
              });

              if (changedPlan) {
                await upsertConfigKey('ai_plannings', JSON.stringify(nextPlans.slice(0, 40)));
              }
            }
          }
        } catch {
          // Non-fatal: task row itself already updated
        }
        setTarStatus({ ok: true, msg: tr('okTaskUpdated') });
      } else {
        await postSeguro('tarefas', payload);
        setTarStatus({ ok: true, msg: tr('okTaskSaved') });
      }
      resetTaskForm();
      await onReload();
      setTaskSubtab('lista');
    } catch (err) {
      setTarStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSaveTask')}`,
      });
    }
  };

  const handleQuickCategory = async () => {
    if (!cNomeRapido.trim()) {
      setCatRapidoStatus({ ok: false, msg: tr('warnFillCatName') });
      return;
    }
    try {
      await postSeguro('categoria', {
        nome: cNomeRapido.trim(),
        icone: cIconeRapido || 'general',
        cor: cCorRapido,
        tipo: 'tarefa',
        descricao: '',
        imagem_fundo: null,
      });
      setCatRapidoStatus({
        ok: true,
        msg: `${tr('okCatCreated')} (${cNomeRapido.trim()})`,
      });
      setCNomeRapido('');
      await onReload();
    } catch (err) {
      setCatRapidoStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errCreateCat')}`,
      });
    }
  };

  // Library handlers
  const useModelo = (m: TaskModelo) => {
    resetTaskForm();
    setCatManuallyEdited(true);
    setDescManuallyEdited(true);
    setTTitulo(m.titulo);
    setTCategoria(m.categoria);
    setTInicio(m.inicio);
    setTFim(m.fim);
    setTDesc(m.desc);
    setTData(hojeISO());
    setTaskSubtab('nova');
    setTarStatus({
      ok: true,
      msg:
        lang === 'es'
          ? `✅ Plantilla '${m.titulo}' cargada — elige el voluntario y guarda.`
          : lang === 'en'
          ? `✅ Template '${m.titulo}' loaded — pick a volunteer and save.`
          : lang === 'ca'
          ? `✅ Plantilla '${m.titulo}' carregada — tria el voluntari i desa.`
          : `✅ Modelo '${m.titulo}' carregado — escolha o voluntário e salve.`,
    });
  };

  const sendModeloNow = async (m: TaskModelo, volName: string, dataVal: string) => {
    try {
      await postSeguro('tarefas', {
        titulo: m.titulo,
        categoria: m.categoria,
        responsavel: volName || null,
        data_limite: dataVal || hojeISO(),
        data: dataVal || hojeISO(),
        hora_inicio: m.inicio || null,
        hora_fim: m.fim || null,
        descricao: m.desc,
        status: 'pendente',
        concluida: false,
      });
      setAssignStatus({
        ok: true,
        msg: `✅ "${m.titulo}" → ${volName || tr('allFilterWord')}`,
      });
      setQuickAssignModelo(null);
      await onReload();
    } catch (err) {
      setAssignStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSendTask')}`,
      });
    }
  };

  const createBatchTasks = async () => {
    if (selectedBatchIndices.size === 0) return;
    const dataVal = batchData || hojeISO();
    try {
      let criadas = 0;
      for (const idx of selectedBatchIndices) {
        const m = MODELOS_TAREFAS[idx];
        if (!m) continue;
        await postSeguro('tarefas', {
          titulo: m.titulo,
          categoria: m.categoria,
          responsavel: batchVol || null,
          data_limite: dataVal,
          data: dataVal,
          hora_inicio: m.inicio || null,
          hora_fim: m.fim || null,
          descricao: m.desc,
          status: 'pendente',
          concluida: false,
        });
        criadas++;
      }
      setSelectedBatchIndices(new Set());
      setAssignStatus({
        ok: true,
        msg:
          lang === 'es'
            ? `🚀 ¡${criadas} tarea(s) creada(s) y sincronizada(s) en tiempo real!`
            : lang === 'en'
            ? `🚀 ${criadas} task(s) created and synced in real time!`
            : lang === 'ca'
            ? `🚀 ${criadas} tasca/ques creada/es i sincronitzada/es en temps real!`
            : `🚀 ${criadas} tarefa(s) criada(s) e sincronizada(s) em tempo real!`,
      });
      await onReload();
      setTaskSubtab('lista');
    } catch (err) {
      setAssignStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errBatch')}`,
      });
    }
  };

  // Horários handlers
  const handleSaveHorario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hTitulo.trim()) {
      setHorStatus({ ok: false, msg: tr('warnFillTitle') });
      return;
    }
    try {
      await postSeguro('horarios', {
        titulo: hTitulo.trim(),
        dia_semana: hDia,
        data: null,
        hora_inicio: hInicio,
        hora_fim: hFim,
        responsavel: hResp || null,
        local: 'KMC Barcelona',
      });
      if (horSubtitulo.trim() !== (conteudos.horarios_subtitle || '').trim()) {
        await upsertConfigKey('horarios_subtitle', horSubtitulo.trim());
      }
      setHorStatus({ ok: true, msg: tr('okHorSaved') });
      setHTitulo('');
      await onReload();
    } catch (err) {
      setHorStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSaveHor')}`,
      });
    }
  };

  const handleSaveHorSubtitle = async () => {
    try {
      await upsertConfigKey('horarios_subtitle', horSubtitulo.trim());
      setHorStatus({ ok: true, msg: tr('okSubPublished') });
      await onReload();
    } catch (err) {
      setHorStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errPubSub')}`,
      });
    }
  };

  // Messages handlers
  const handleSendIndividualMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgVolId || !msgIndText.trim()) {
      setMsgIndStatus({
        ok: false,
        msg: tr('warnChooseVolMsg'),
      });
      return;
    }
    const v = volunteers.find((x) => String(x.id) === String(msgVolId));
    const recipientName = v ? v.nome || v.name || '' : '';
    const bodyText = msgIndText.trim();
    try {
      await postSeguro('mensagens', {
        volunteer_id: Number(msgVolId),
        message: bodyText,
        content: bodyText,
        is_group: false,
        type: 'individual',
        recipient_name: recipientName,
      });

      let pushInfo = '';
      if (sendPushEnabled) {
        const pushRes = await sendPushNotification({
          targetType: 'individual',
          volunteerId: msgVolId,
          volunteerName: recipientName,
          title: 'KMC Barcelona · Novo aviso da Coordenação',
          body: bodyText,
          url: '/voluntario',
          tag: `kmc-msg-${String(msgVolId)}`,
        });
        if (pushRes.sent > 0) {
          pushInfo = ` · 📱 Push (${pushRes.sent})`;
        }
        void getPushStats().then(setPushStats);
      }

      setMsgIndStatus({ ok: true, msg: `${tr('okMsgSent')}${pushInfo}` });
      setMsgIndText('');
      await onReload();
    } catch (err) {
      setMsgIndStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSend')}`,
      });
    }
  };

  const handleSendGroupMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgGroupText.trim()) {
      setMsgGroupStatus({ ok: false, msg: tr('warnWriteMsg') });
      return;
    }
    const bodyText = msgGroupText.trim();
    try {
      await postSeguro('mensagens', {
        message: bodyText,
        content: bodyText,
        is_group: true,
        type: 'group',
        recipient_name: 'Todos - Grupo',
      });

      let pushInfo = '';
      if (sendPushEnabled) {
        const pushRes = await sendPushNotification({
          targetType: 'group',
          title: 'KMC Barcelona · Aviso para Todos',
          body: bodyText,
          url: '/voluntario',
          tag: 'kmc-msg-group',
        });
        if (pushRes.sent > 0) {
          pushInfo = ` · 📱 Push (${pushRes.sent})`;
        }
        void getPushStats().then(setPushStats);
      }

      setMsgGroupStatus({
        ok: true,
        msg: `${tr('okGroupMsgSent')}${pushInfo}`,
      });
      setMsgGroupText('');
      await onReload();
    } catch (err) {
      setMsgGroupStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errSend')}`,
      });
    }
  };

  // Categories handlers
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cNome.trim()) {
      setCatStatus({ ok: false, msg: tr('warnFillName') });
      return;
    }
    try {
      await postSeguro('categoria', {
        nome: cNome.trim(),
        icone: cIcone || 'general',
        cor: cCor,
        tipo: 'tarefa',
        descricao: '',
        imagem_fundo: cImagem.trim() || null,
      });
      setCatStatus({ ok: true, msg: tr('okCatCreated') });
      setCNome('');
      setCImagem('');
      await onReload();
    } catch (err) {
      setCatStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errCreateCat')}`,
      });
    }
  };

  const handleCreateDefaultCategories = async () => {
    try {
      let criadas = 0;
      for (const c of CATEGORIAS_PADRAO) {
        if (!categories.some((x) => normalizeText(x.nome) === normalizeText(c.nome))) {
          await postSeguro('categoria', {
            nome: c.nome,
            icone: c.icone,
            cor: c.cor,
            tipo: 'tarefa',
            descricao: '',
            imagem_fundo: null,
          });
          criadas++;
        }
      }
      setCatStatus({ ok: true, msg: `${tr('okCatCreated')} (${criadas})` });
      await onReload();
    } catch (err) {
      setCatStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errDefaultCats')}`,
      });
    }
  };

  // Contents handlers
  const handleSaveContents = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertConfigKey('bienvenida', ctBienvenida);
      await upsertConfigKey('recomendacoes', ctRecomendacoes);
      await upsertConfigKey('nota', ctNota);
      await upsertConfigKey('horarios_subtitle', horSubtitulo);
      setCtStatus({ ok: true, msg: tr('okContentsPublished') });
      await onReload();
    } catch (err) {
      setCtStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tr('errPubContents')}`,
      });
    }
  };

  // Filtered lists
  const filteredVolunteers = useMemo(() => {
    const q = normalizeText(searchVol);
    return activeVolunteers.filter((v) =>
      normalizeText(`${v.nome || v.name || ''} ${v.funcao || ''}`).includes(q)
    );
  }, [activeVolunteers, searchVol]);

  const filteredTasks = useMemo(() => {
    const q = normalizeText(searchTask);
    return tasks.filter((x) => {
      const done = isTaskDone(x);
      if (filterStatus === 'pendente' && done) return false;
      if (filterStatus === 'concluida' && !done) return false;
      if (filterCat) {
        const vis = getTaskVisual(x.titulo, x.categoria);
        if (
          normalizeText(x.categoria) !== normalizeText(filterCat) &&
          normalizeText(vis.catAuto) !== normalizeText(filterCat)
        ) {
          return false;
        }
      }
      if (filterVol && normalizeText(x.responsavel) !== normalizeText(filterVol)) {
        return false;
      }
      return normalizeText(
        `${x.titulo || ''} ${x.descricao || ''} ${x.responsavel || ''} ${x.categoria || ''}`
      ).includes(q);
    });
  }, [tasks, filterStatus, filterCat, filterVol, searchTask]);

  const filteredModelos = useMemo(() => {
    const q = normalizeText(searchModelo);
    return MODELOS_TAREFAS.filter(
      (m) =>
        (modeloCatFilter === 'Todas' || m.categoria === modeloCatFilter) &&
        normalizeText(`${m.titulo} ${m.categoria} ${m.desc}`).includes(q)
    );
  }, [modeloCatFilter, searchModelo]);

  const currentTaskVisual = getTaskVisual(tTitulo, tCategoria);

  const pendingReviewsCount = useMemo(
    () => parseVolunteerReviews(conteudos.volunteer_reviews).filter((r) => r.status === 'pending').length,
    [conteudos.volunteer_reviews]
  );

  const previewVolunteer = useMemo(() => {
    if (!volPanelId) return null;
    return volunteers.find((v) => String(v.id) === String(volPanelId)) || null;
  }, [volPanelId, volunteers]);

  const navItems: { tab: AdminTab; label: string; icon: React.ReactNode; badge?: string | number }[] =
    [
      {
        tab: 'admin',
        label: tr('adminTab'),
        icon: <LayoutGrid className="h-4 w-4" />,
        badge: pendingVolunteers.length > 0 ? pendingVolunteers.length : undefined,
      },
      {
        tab: 'voluntarios',
        label: tr('volNav'),
        icon: <Users className="h-4 w-4" />,
        badge: pendingVolunteers.length > 0 ? pendingVolunteers.length : undefined,
      },
      {
        tab: 'historico',
        label: tr('histNav'),
        icon: <Archive className="h-4 w-4" />,
        badge: volunteerHistory.length > 0 ? volunteerHistory.length : undefined,
      },
      {
        tab: 'atividades',
        label: tr('taskNav'),
        icon: <ClipboardCheck className="h-4 w-4" />,
        badge: `${doneTasks.length}/${tasks.length}`,
      },
      {
        tab: 'horarios',
        label: tr('horNav'),
        icon: <Clock className="h-4 w-4" />,
        badge: horarios.length > 0 ? horarios.length : undefined,
      },
      {
        tab: 'tarefas-semanais',
        label: tr('progSemNav'),
        icon: <Calendar className="h-4 w-4" />,
      },
      {
        tab: 'mensagens',
        label: tr('msgNav'),
        icon: <Bell className="h-4 w-4" />,
      },
      {
        tab: 'avaliacoes',
        label: lang === 'es' ? 'Valoraciones' : lang === 'en' ? 'Reviews' : lang === 'ca' ? 'Valoracions' : 'Avaliações',
        icon: <Star className="h-4 w-4" />,
        badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
      },
      {
        tab: 'categorias',
        label: tr('catTitle'),
        icon: <Tag className="h-4 w-4" />,
      },
      {
        tab: 'conteudos',
        label: tr('contentsTitle'),
        icon: <FileText className="h-4 w-4" />,
      },
      {
        tab: 'volpanel',
        label: tr('volPanelTab'),
        icon: <Eye className="h-4 w-4" />,
      },
    ];

  return (
    <div className="flex min-h-dvh text-[#1E2E2E]">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-[#002F35]/45 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* Kadampa Obsidian-Teal Command Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col border-r border-white/10 bg-gradient-to-b from-[#002F35] via-[#00474F] to-[#005E68] px-3 py-4 text-white/90 transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-2 pb-3.5">
          <img
            src={KMC_LOGO_PATH}
            alt="Budisme Kadampa NKT-IKBU Barcelona"
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-xl border border-white/15 bg-white/95 object-contain p-0.5 ring-1 ring-[#FAB80E]/35 shadow-sm"
          />
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold tracking-tight text-white">
              KMC Barcelona
            </div>
            <div className="truncate text-[11px] font-medium text-[#FAB80E]/90">
              {tr('adminRealtime')}
            </div>
          </div>
        </div>

        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto pr-0.5">
          {navItems.map((item) => {
            const active = abaAtual === item.tab;
            const tabColorClass =
              item.tab === 'atividades'
                ? 'text-[#fab80e]'
                : item.tab === 'tarefas-semanais'
                ? 'text-[#528e9b]'
                : item.tab === 'mensagens'
                ? 'text-[#31b9b0]'
                : active
                ? 'text-[#FAB80E]'
                : 'text-white/50';
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => menuGo(item.tab)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] transition-all duration-150 ${
                  active
                    ? 'bg-white/12 font-semibold text-white ring-1 ring-white/15 shadow-xs'
                    : 'font-medium text-white/70 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={tabColorClass}>{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      active ? 'text-[#FAB80E]' : 'text-white/50'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-3 space-y-1 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => void handleCopyVolLink()}
            className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            {copiedVolLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300" />
                <span className="text-emerald-200">{tr('linkCopied')}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-white/50" />
                <span>{tr('copyVolLink')}</span>
              </>
            )}
          </button>
          {showManualVolLink && (
            <input
              type="text"
              readOnly
              value={volLinkUrl}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-white/15 bg-black/25 px-2.5 py-1.5 font-mono text-[11px] text-white/90"
            />
          )}
          <button
            type="button"
            onClick={() => openVolunteerQr('')}
            className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[#FAB80E] transition-colors hover:bg-white/10"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>
              {lang === 'es'
                ? 'QR Code Voluntario'
                : lang === 'en'
                ? 'Volunteer QR Code'
                : lang === 'ca'
                ? 'QR Code Voluntari'
                : 'QR Code Voluntário'}
            </span>
          </button>
          <a
            href={waSidebarVolLinkUrl}
            target={getWhatsAppLinkTarget(waSidebarVolLinkUrl)}
            rel="noopener noreferrer"
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-emerald-300 transition-colors hover:bg-emerald-500/15 hover:text-emerald-200"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{tr('sendVolLinkWa')}</span>
          </a>
          <button
            type="button"
            onClick={() => setAdminPasswordModalOpen(true)}
            className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#FAB80E]" />
            <span>
              {lang === 'es'
                ? 'Contraseña Admin'
                : lang === 'en'
                ? 'Admin Password'
                : lang === 'ca'
                ? 'Contrasenya Admin'
                : 'Senha do Admin'}
            </span>
          </button>
          {onLockAdmin && (
            <button
              type="button"
              onClick={onLockAdmin}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/15 hover:text-amber-100"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>
                {lang === 'es'
                  ? 'Bloquear Admin'
                  : lang === 'en'
                  ? 'Lock Admin'
                  : lang === 'ca'
                  ? 'Bloquejar Admin'
                  : 'Bloquear Admin'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToVolunteerApp}
            className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-white/50" />
            <span>{tr('volAppBtn')}</span>
          </button>
          {onSwitchToPortal && (
            <button
              type="button"
              onClick={onSwitchToPortal}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Home className="h-3.5 w-3.5 text-white/45" />
              <span>{tr('portalHome')}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Frosted Precision Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E6DDD6]/90 bg-white/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={tr('menuBtn')}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E6DDD6] bg-white text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate font-display text-[15px] font-semibold tracking-tight text-[#1E2E2E] sm:text-base">
                  {navItems.find((i) => i.tab === abaAtual)?.label || tr('adminTab')}
                </h1>
                <span className="hidden items-center gap-1.5 text-xs text-[#5A6E71] sm:inline-flex">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      syncError ? 'bg-red-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="font-mono text-[11px] tabular-nums">
                    {syncError ? tr('connError') : lastSyncTime || '...'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => handleGlobalSearch(e.target.value)}
                placeholder={tr('searchPh')}
                className="h-8 w-44 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 pl-8 pr-2.5 text-xs text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none md:w-52"
              />
            </div>

            <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-0.5">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  title={opt.name}
                  aria-label={opt.name}
                  onClick={() => onSetLang(opt.code)}
                  className={`flex h-7 min-w-[30px] cursor-pointer items-center justify-center rounded-lg px-1.5 transition-all ${
                    lang === opt.code
                      ? 'bg-white shadow-xs ring-1 ring-[#9ECBD0]'
                      : 'hover:bg-white/75'
                  }`}
                >
                  <FlagIcon code={opt.code} />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              title={soundOn ? tr('soundOn') : tr('soundOff')}
              aria-label={soundOn ? tr('soundOn') : tr('soundOff')}
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                soundOn
                  ? 'border-[#9ECBD0] bg-[#E6F3F5] text-[#006D79]'
                  : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:text-[#1E2E2E]'
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setAdminSoundModalOpen(true)}
              title={SOUND_BUTTON_LABELS[lang].ringtoneTitle}
              aria-label={SOUND_BUTTON_LABELS[lang].ringtoneTitle}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
            >
              <Music className="h-3.5 w-3.5 text-[#006D79]" />
              <span className="hidden xl:inline">{SOUND_BUTTON_LABELS[lang].ringtone}</span>
            </button>

            {adminSoundPlaying && (
              <button
                type="button"
                onClick={stopNotificationSound}
                title={SOUND_BUTTON_LABELS[lang].stop}
                aria-label={SOUND_BUTTON_LABELS[lang].stop}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#F2B8B5] bg-[#FDECEC] px-2 text-xs font-semibold text-[#9E2A2B] transition-colors hover:bg-[#fbdcdc]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="hidden xl:inline">{SOUND_BUTTON_LABELS[lang].stop}</span>
              </button>
            )}

            <PWAInstallButton lang={lang} compact />

            {onLockAdmin && (
              <button
                type="button"
                onClick={onLockAdmin}
                title={
                  lang === 'en'
                    ? 'Lock Admin'
                    : lang === 'ca'
                    ? 'Bloquejar Admin'
                    : 'Bloquear Admin'
                }
                aria-label="Lock Admin"
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#F3D17A] bg-[#FFF8E1] px-2.5 text-xs font-semibold text-[#8A6100] transition-colors hover:bg-[#FEF0C7]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">
                  {lang === 'en' ? 'Lock' : 'Bloquear'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void onReload()}
              title={tr('refreshBtn')}
              aria-label={tr('refreshBtn')}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#006D79]" />
              <span className="hidden md:inline">{tr('refreshBtn')}</span>
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Quick Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6DDD6]/90 bg-white/80 px-4 py-2 backdrop-blur-md sm:px-6 lg:hidden">
          {(
            [
              { tab: 'admin' as AdminTab, label: tr('adminTab') },
              {
                tab: 'voluntarios' as AdminTab,
                label: tr('volNav'),
                count: activeVolunteers.length,
              },
              {
                tab: 'historico' as AdminTab,
                label: tr('histNav'),
                count: volunteerHistory.length,
              },
              { tab: 'atividades' as AdminTab, label: tr('taskNav'), count: openTasks.length },
              { tab: 'horarios' as AdminTab, label: tr('horNav'), count: horarios.length },
              { tab: 'tarefas-semanais' as AdminTab, label: tr('progSemNav') },
              { tab: 'mensagens' as AdminTab, label: tr('msgNav') },
              {
                tab: 'avaliacoes' as AdminTab,
                label: lang === 'es' ? 'Valoraciones' : lang === 'en' ? 'Reviews' : lang === 'ca' ? 'Valoracions' : 'Avaliações',
                count: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
              },
            ] as const
          ).map((p) => {
            const active = abaAtual === p.tab;
            return (
              <button
                key={p.tab}
                type="button"
                onClick={() => menuGo(p.tab)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#006D79] text-white shadow-xs'
                    : 'text-[#5A6E71] hover:bg-[#FAF6F0] hover:text-[#1E2E2E]'
                }`}
              >
                <span>{p.label}</span>
                {'count' in p && p.count !== undefined && (
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      active ? 'text-[#FAB80E]' : 'text-[#5A6E71]/70'
                    }`}
                  >
                    {p.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:pb-10">
          {/* Live Toast Banner */}
          {liveBanner && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3D17A] bg-[#FFFBF2]/95 px-4 py-2.5 shadow-sm backdrop-blur-md">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#1E2E2E]">{liveBanner.title}</span>
                <span className="block truncate text-xs text-[#5A6E71]">{liveBanner.desc}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {liveBanner.reviewVol ? (
                  <button
                    type="button"
                    onClick={() => {
                      setApprovalReviewVolId(String(liveBanner.reviewVol!.id));
                      setLiveBanner(null);
                    }}
                    className="cursor-pointer rounded-xl bg-[#006D79] px-3 py-1 text-xs font-semibold text-white hover:bg-[#005862]"
                  >
                    {lang === 'es'
                      ? 'Revisar ficha'
                      : lang === 'en'
                      ? 'Review dossier'
                      : lang === 'ca'
                      ? 'Revisar fitxa'
                      : 'Revisar ficha'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      menuGo('atividades');
                      setLiveBanner(null);
                    }}
                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E2E2E] hover:border-[#9ECBD0]"
                  >
                    {tr('viewTasksBtn')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLiveBanner(null)}
                  className="cursor-pointer rounded-xl p-1 text-[#5A6E71] hover:bg-white hover:text-[#1E2E2E]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: PAINEL GERAL — CLEAN PROGRESSIVE DISCLOSURE WORKSPACE */}
          {abaAtual === 'admin' && (() => {
            const radarTotal =
              arrivalDepartureRadar.arriving.length + arrivalDepartureRadar.leaving.length;
            const todayRows = todaySummary.filter((row) =>
              todayOnlyPending ? row.pendingToday.length > 0 : true
            );
            const activeWorkspaceTab =
              overviewTab === 'today' && todaySummary.length === 0 && openTasks.length > 0
                ? 'pending'
                : overviewTab;

            return (
              <div className="space-y-4">
                {/* 1. Unified 4-Column Frosted Metric Bar */}
                <div className="kmc-glass grid grid-cols-2 divide-y divide-[#E6DDD6]/80 rounded-2xl lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                  <div className="p-4">
                    <div className="text-xs font-medium text-[#5A6E71]">{tr('volStat')}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-bold text-[#1E2E2E] tabular-nums">
                        {activeVolunteers.length}
                      </span>
                      <span className="text-[11px] text-[#5A6E71]">
                        {pendingVolunteers.length
                          ? `${pendingVolunteers.length} ${tr('pendingApprovalSuffix')}`
                          : tr('allApproved')}
                      </span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs font-medium text-[#5A6E71]">{tr('hoursStat')}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-bold text-[#1E2E2E] tabular-nums">
                        {doneTasks.length * 3}h
                      </span>
                      <span className="font-mono text-[11px] text-[#5A6E71] tabular-nums">
                        {doneTasks.length} {tr('tasksX3h')}
                      </span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs font-medium text-[#5A6E71]">{tr('pendStat')}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-bold text-[#B47800] tabular-nums">
                        {openTasks.length}
                      </span>
                      <span className="font-mono text-[11px] text-[#5A6E71] tabular-nums">
                        {tasks.length} {tr('totalTasksSuffix')}
                      </span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-[#5A6E71]">
                      <span>{tr('doneStat')}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#006D79] tabular-nums">
                        {donePercent}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
                        {doneTasks.length}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFECE6]">
                        <div
                          className="kmc-progress-fill h-full rounded-full transition-all duration-300"
                          style={{ width: `${donePercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Streamlined Quick Actions Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        menuGo('atividades');
                        setTaskSubtab('ia');
                      }}
                      className="kmc-btn-primary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#FAB80E]" />
                      <span>{tr('createWithAi')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={openNewTask}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#1E2E2E] backdrop-blur-sm transition-colors hover:border-[#9ECBD0] hover:bg-white"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#006D79]" />
                      <span>{tr('newTaskBtn').replace(/^\+\s*/, '')}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => menuGo('voluntarios')}
                      className="cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#5A6E71] transition-colors hover:bg-white/85 hover:text-[#1E2E2E]"
                    >
                      {tr('volNav')}
                    </button>
                    <button
                      type="button"
                      onClick={() => menuGo('horarios')}
                      className="cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#5A6E71] transition-colors hover:bg-white/85 hover:text-[#1E2E2E]"
                    >
                      {tr('horNav')}
                    </button>
                    <button
                      type="button"
                      onClick={() => menuGo('tarefas-semanais')}
                      className="cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#5A6E71] transition-colors hover:bg-white/85 hover:text-[#1E2E2E]"
                    >
                      {tr('progSemNav')}
                    </button>
                  </div>
                </div>

                {/* 3. Immediate Clean Pending Approvals Queue (when sign-ups await approval) */}
                {pendingVolunteers.length > 0 && (
                  <div className="kmc-glass overflow-hidden rounded-2xl border-[#F3D17A]/90">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD6] bg-[#FFFDF7] px-4 py-2.5">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-xs font-semibold text-[#1E2E2E]">
                          {tr('pendingSignupsTitle')}
                        </h2>
                        <span className="font-mono text-xs font-bold text-[#8A6200] tabular-nums">
                          {pendingVolunteers.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => menuGo('voluntarios')}
                        className="cursor-pointer text-xs font-semibold text-[#006D79] hover:underline"
                      >
                        {tr('manageInVols')}
                      </button>
                    </div>
                    <div className="divide-y divide-[#E6DDD6]/75">
                      {pendingVolunteers.slice(0, 5).map((v) => {
                        const histMatch = volunteerHistory.find(
                          (r) => r.volunteerId != null && String(r.volunteerId) === String(v.id)
                        );
                        const meta = extractVolunteerMetadata(v, histMatch);
                        const pendingWaUrl = meta.telefone
                          ? buildWhatsAppUrl(
                              meta.telefone,
                              hasContactedWhatsApp(meta.telefone)
                                ? undefined
                                : `${tr('waHello')} ${meta.nome}!`,
                              waMode
                            )
                          : '';
                        const docTag = meta.fotoDocumento
                          ? lang === 'es'
                            ? 'Doc. enviado'
                            : lang === 'en'
                            ? 'ID attached'
                            : lang === 'ca'
                            ? 'Doc. enviat'
                            : 'Doc. enviado'
                          : '';
                        const stayRange =
                          meta.dataEntrada || meta.dataSaida
                            ? `${meta.dataEntrada || '—'} → ${meta.dataSaida || '—'}`
                            : '';
                        const summaryLine = [
                          meta.telefone,
                          meta.email,
                          stayRange,
                          meta.googleVerified ? tr('histGoogleVerified') : '',
                          docTag,
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <div
                            key={String(v.id)}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[#FAF6F0]/60"
                          >
                            <button
                              type="button"
                              onClick={() => setApprovalReviewVolId(String(v.id))}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                            >
                              <VolunteerAvatar
                                src={meta.fotoPerfil}
                                nome={meta.nome}
                                sizeClass="h-10 w-10 rounded-xl text-xs"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-[#1E2E2E]">
                                  {meta.nome}
                                </div>
                                <div className="mt-0.5 truncate text-xs text-[#5A6E71] tabular-nums">
                                  {summaryLine || trRole(meta.funcao)}
                                </div>
                              </div>
                            </button>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {pendingWaUrl && (
                                <a
                                  href={pendingWaUrl}
                                  target={getWhatsAppLinkTarget(pendingWaUrl)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markWhatsAppContacted(meta.telefone);
                                    setWaTick((n) => n + 1);
                                  }}
                                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                  <span className="hidden sm:inline">WhatsApp</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setApprovalReviewVolId(String(v.id))}
                                className="h-8 cursor-pointer rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] px-3 text-xs font-semibold text-[#006D79] hover:bg-[#dcecef]"
                              >
                                {lang === 'es'
                                  ? 'Revisar'
                                  : lang === 'en'
                                  ? 'Review'
                                  : lang === 'ca'
                                  ? 'Revisar'
                                  : 'Revisar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApproveVolunteer(v)}
                                className="h-8 cursor-pointer rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                {tr('approveBtn')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 4. Compact Collapsible Attention Strip (Notes & Radar) */}
                {(volFeedbackMessages.length > 0 || radarTotal > 0) && (
                  <div className="kmc-glass rounded-2xl">
                    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                      {volFeedbackMessages.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAlertSection((prev) =>
                              prev === 'notes' ? 'none' : 'notes'
                            )
                          }
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
                            expandedAlertSection === 'notes'
                              ? 'border-[#9ECBD0] bg-[#E6F3F5] text-[#006D79]'
                              : 'border-[#E6DDD6] bg-[#FAF6F0]/80 text-[#1E2E2E] hover:border-[#9ECBD0]'
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#006D79]" />
                          <span>
                            {tr('volNotesTitle')} ({volFeedbackMessages.length})
                          </span>
                          {expandedAlertSection === 'notes' ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {radarTotal > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAlertSection((prev) =>
                              prev === 'radar' ? 'none' : 'radar'
                            )
                          }
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
                            expandedAlertSection === 'radar'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                              : 'border-[#E6DDD6] bg-[#FAF6F0]/80 text-[#1E2E2E] hover:border-emerald-200'
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                          <span>
                            {tr('radarTitle')} ({radarTotal})
                          </span>
                          {expandedAlertSection === 'radar' ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Expanded Drawer: Volunteer Notes */}
                    {expandedAlertSection === 'notes' && volFeedbackMessages.length > 0 && (
                      <div className="divide-y divide-[#E6DDD6]/75 border-t border-[#E6DDD6]/80">
                        {volFeedbackMessages.slice(0, 5).map((m) => {
                          const senderVol = activeVolunteers.find(
                            (v) =>
                              (m.volunteer_id != null && String(v.id) === String(m.volunteer_id)) ||
                              normalizeText(v.nome || v.name) === normalizeText(m.recipient_name)
                          );
                          const senderTel = senderVol?.telefone || senderVol?.whatsapp || '';
                          const waReply =
                            senderVol && senderTel
                              ? buildWhatsAppUrl(
                                  senderTel,
                                  hasContactedWhatsApp(senderTel)
                                    ? undefined
                                    : `Olá ${senderVol.nome || senderVol.name || ''}: "${m.message || m.content || ''}" `,
                                  waMode
                                )
                              : '';
                          return (
                            <div
                              key={`vf-${m.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-[#1E2E2E]">
                                  {m.recipient_name || tr('volunteerRoleDefault')}
                                </span>
                                {m.created_at && (
                                  <span className="ml-2 font-mono text-[11px] text-[#5A6E71]/70 tabular-nums">
                                    {new Date(m.created_at).toLocaleString(localeCode)}
                                  </span>
                                )}
                                <p className="mt-0.5 text-[#5A6E71]">{m.message || m.content}</p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {waReply && (
                                  <a
                                    href={waReply}
                                    target={getWhatsAppLinkTarget(waReply)}
                                    rel="noopener noreferrer"
                                    onClick={() => {
                                      markWhatsAppContacted(senderTel);
                                      setWaTick((n) => n + 1);
                                    }}
                                    className="rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E2E2E] hover:border-[#9ECBD0]"
                                  >
                                    {tr('replyBtn')}
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void execDelete('mensagens', m.id)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  {tr('resolveBtn')}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Expanded Drawer: Arrivals & Departures */}
                    {expandedAlertSection === 'radar' && radarTotal > 0 && (
                      <div className="divide-y divide-[#E6DDD6]/75 border-t border-[#E6DDD6]/80">
                        {arrivalDepartureRadar.arriving.map((v) => {
                          const d = diasRestantes(v.data_entrada);
                          const waUrl = buildVolunteerWaLink(v);
                          const tel = v.telefone || v.whatsapp || '';
                          return (
                            <div
                              key={`arr-${v.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-[#1E2E2E]">
                                  {v.nome || v.name}
                                </span>
                                <span className="ml-2 text-emerald-700">
                                  {d === 0
                                    ? tr('arrivesToday')
                                    : d === 1
                                    ? tr('arrivesTomorrow')
                                    : `${tr('arrivalLabel')} ${v.data_entrada}`}
                                </span>
                              </div>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target={getWhatsAppLinkTarget(waUrl)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markWhatsAppContacted(tel);
                                    setWaTick((n) => n + 1);
                                  }}
                                  className="rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          );
                        })}
                        {arrivalDepartureRadar.leaving.map((v) => {
                          const d = diasRestantes(v.data_saida);
                          const waUrl = buildVolunteerWaLink(v);
                          const tel = v.telefone || v.whatsapp || '';
                          return (
                            <div
                              key={`lv-${v.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-[#1E2E2E]">
                                  {v.nome || v.name}
                                </span>
                                <span className="ml-2 text-[#B47800]">
                                  {d !== null && d < 0
                                    ? `${tr('exitExpired')} (${v.data_saida})`
                                    : d === 0
                                    ? tr('leavesToday')
                                    : `${tr('leavesInDaysPrefix')} ${d} ${tr('leavesInDaysMid')} (${v.data_saida})`}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleRenewVolunteer(v, 7)}
                                  className="cursor-pointer rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 py-1 font-semibold text-[#006D79] hover:bg-[#dcecef]"
                                >
                                  {tr('plus7Days')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRenewVolunteer(v, 30)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  {tr('plus30Days')}
                                </button>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target={getWhatsAppLinkTarget(waUrl)}
                                    rel="noopener noreferrer"
                                    onClick={() => {
                                      markWhatsAppContacted(tel);
                                      setWaTick((n) => n + 1);
                                    }}
                                    className="rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                  >
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Unified Tabbed Activity Workspace (ONE view open at a time) */}
                <section className="kmc-glass overflow-hidden rounded-2xl border-[#fab80e]/40 border-t-[3px] border-t-[#fab80e]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DDD6]/80 px-4 py-3">
                    <div
                      role="tablist"
                      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/90 p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeWorkspaceTab === 'today'}
                        onClick={() => setOverviewTab('today')}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                          activeWorkspaceTab === 'today'
                            ? 'bg-white font-semibold text-[#1E2E2E] shadow-xs ring-1 ring-[#9ECBD0]/60'
                            : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        {tr('todaySummaryTitle').split('—')[0].trim()}
                        {todaySummary.length > 0 && (
                          <span className="ml-1.5 font-mono text-[11px] text-[#006D79] tabular-nums">
                            {todaySummary.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeWorkspaceTab === 'pending'}
                        onClick={() => setOverviewTab('pending')}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                          activeWorkspaceTab === 'pending'
                            ? 'bg-white font-semibold text-[#1E2E2E] shadow-xs ring-1 ring-[#9ECBD0]/60'
                            : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        {tr('awaitingDoneTitle')}
                        <span className="ml-1.5 font-mono text-[11px] text-[#B47800] tabular-nums">
                          {openTasks.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeWorkspaceTab === 'done'}
                        onClick={() => setOverviewTab('done')}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                          activeWorkspaceTab === 'done'
                            ? 'bg-white font-semibold text-[#1E2E2E] shadow-xs ring-1 ring-[#9ECBD0]/60'
                            : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        {tr('recentDoneTitle')}
                        <span className="ml-1.5 font-mono text-[11px] text-emerald-700 tabular-nums">
                          {doneTasks.length}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeWorkspaceTab === 'today' && todaySummary.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTodayOnlyPending((prev) => !prev)}
                          className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-medium text-[#5A6E71] hover:border-[#9ECBD0] hover:text-[#1E2E2E]"
                        >
                          {todayOnlyPending ? tr('showAllToday') : tr('onlyPendingToday')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => menuGo('atividades')}
                        className="cursor-pointer text-xs font-semibold text-[#006D79] hover:underline"
                      >
                        {tr('viewAllArrow')}
                      </button>
                    </div>
                  </div>

                  {/* Workspace Tab A: Today by Volunteer */}
                  {activeWorkspaceTab === 'today' && (
                    <div>
                      {todayRows.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-[#5A6E71]">
                          {todaySummary.length === 0 ? tr('noTasks') : tr('allDoneToday')}
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E6DDD6]/75">
                          {todayRows.map(({ volunteer, todayTasks, pendingToday, doneToday }) => {
                            const volKey = String(volunteer.id);
                            const nome = volunteer.nome || volunteer.name || '—';
                            const tel = volunteer.telefone || volunteer.whatsapp || '';
                            const waUrl = buildVolunteerWaLink(volunteer, todayTasks);
                            const isExpanded = expandedTodayVolId === volKey;
                            const visibleItems = isExpanded
                              ? pendingToday
                              : pendingToday.slice(0, 2);

                            return (
                              <div key={`ts-${volKey}`} className="px-4 py-3 transition-colors hover:bg-[#FAF6F0]/60">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] text-xs font-bold text-[#006D79]">
                                      {initials(nome)}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-semibold text-[#1E2E2E]">
                                          {nome}
                                        </span>
                                        <span className="font-mono text-xs text-[#5A6E71] tabular-nums">
                                          {doneToday.length}/{todayTasks.length} {tr('doneCountWord')}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 truncate text-xs text-[#5A6E71]">
                                        {pendingToday.length > 0 ? (
                                          <>
                                            {visibleItems
                                              .map((tk) =>
                                                `${tk.hora_inicio ? `${tk.hora_inicio} ` : ''}${tk.titulo}`
                                              )
                                              .join(' · ')}
                                            {pendingToday.length > 2 && !isExpanded && (
                                              <button
                                                type="button"
                                                onClick={() => setExpandedTodayVolId(volKey)}
                                                className="ml-1.5 cursor-pointer font-semibold text-[#006D79] hover:underline"
                                              >
                                                +{pendingToday.length - 2}
                                              </button>
                                            )}
                                            {isExpanded && pendingToday.length > 2 && (
                                              <button
                                                type="button"
                                                onClick={() => setExpandedTodayVolId(null)}
                                                className="ml-1.5 cursor-pointer font-semibold text-[#5A6E71] hover:underline"
                                              >
                                                −
                                              </button>
                                            )}
                                          </>
                                        ) : (
                                          <span className="font-medium text-emerald-700">
                                            {tr('allDoneToday')}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target={getWhatsAppLinkTarget(waUrl)}
                                        rel="noopener noreferrer"
                                        onClick={() => {
                                          markWhatsAppContacted(tel);
                                          setWaTick((n) => n + 1);
                                        }}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                        <span>WhatsApp</span>
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setVolPanelId(volKey);
                                        menuGo('volpanel');
                                      }}
                                      className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                    >
                                      {tr('viewPanelBtn')}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Workspace Tab B: Pending Tasks */}
                  {activeWorkspaceTab === 'pending' && (
                    <div>
                      {openTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-[#5A6E71]">
                          {tr('allTasksDoneMsg')}
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E6DDD6]/75">
                          {openTasks.slice(0, 8).map((x) => {
                            const vis = getTaskVisual(x.titulo, x.categoria);
                            const metaParts = [
                              vis.label,
                              x.responsavel || tr('allFilterWord'),
                              x.data_limite || x.data || '',
                              x.hora_inicio || '',
                            ].filter(Boolean);
                            return (
                              <div
                                key={String(x.id)}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[#FAF6F0]/60"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <div
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border p-1"
                                    style={{
                                      backgroundColor: vis.bg,
                                      borderColor: vis.border,
                                    }}
                                    dangerouslySetInnerHTML={{
                                      __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-[#1E2E2E]">
                                      {x.titulo}
                                    </div>
                                    <div className="truncate font-mono text-[11px] text-[#5A6E71] tabular-nums">
                                      {metaParts.join(' · ')}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleTask(x)}
                                  className="h-8 shrink-0 cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                                >
                                  {tr('completeBtn')}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Workspace Tab C: Recently Completed Tasks */}
                  {activeWorkspaceTab === 'done' && (
                    <div>
                      {doneTasks.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-[#5A6E71]">
                          {tr('noDoneYet')}
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E6DDD6]/75">
                          {doneTasks.slice(0, 8).map((x) => {
                            const vis = getTaskVisual(x.titulo, x.categoria);
                            const metaParts = [
                              vis.label,
                              x.responsavel || tr('allFilterWord'),
                              x.updated_at
                                ? new Date(x.updated_at).toLocaleDateString(localeCode)
                                : '',
                            ].filter(Boolean);
                            return (
                              <div
                                key={String(x.id)}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[#FAF6F0]/60"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <div
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border p-1 opacity-80"
                                    style={{
                                      backgroundColor: vis.bg,
                                      borderColor: vis.border,
                                    }}
                                    dangerouslySetInnerHTML={{
                                      __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-[#5A6E71]">
                                      {x.titulo}
                                    </div>
                                    <div className="truncate font-mono text-[11px] text-[#5A6E71]/70 tabular-nums">
                                      {metaParts.join(' · ')}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleTask(x)}
                                  className="h-8 shrink-0 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#5A6E71] transition-colors hover:border-[#9ECBD0] hover:text-[#1E2E2E]"
                                >
                                  {tr('reopenBtn')}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            );
          })()}

          {/* TAB 2: VOLUNTÁRIOS */}
          {abaAtual === 'voluntarios' && (
            <div className="space-y-4">
              {pendingVolunteers.length > 0 && (
                <div className="kmc-glass overflow-hidden rounded-2xl border-[#F3D17A]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD6] bg-[#FFFDF7] px-4 py-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[#1E2E2E]">
                        {tr('pendingRegTitle')} ({pendingVolunteers.length})
                      </h2>
                      <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('pendingRegDesc')}</p>
                    </div>
                  </div>
                  <div className="divide-y divide-[#E6DDD6]/75">
                    {pendingVolunteers.map((v) => {
                      const histMatch = volunteerHistory.find(
                        (r) => r.volunteerId != null && String(r.volunteerId) === String(v.id)
                      );
                      const meta = extractVolunteerMetadata(v, histMatch);
                      const pendingWaUrl = meta.telefone
                        ? buildWhatsAppUrl(
                            meta.telefone,
                            hasContactedWhatsApp(meta.telefone)
                              ? undefined
                              : `${tr('waHello')} ${meta.nome}!`,
                            waMode
                          )
                        : '';
                      const delKey = `vol-${v.id}`;
                      return (
                        <div key={String(v.id)} className="p-4 transition-colors hover:bg-[#FAF6F0]/55">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setApprovalReviewVolId(String(v.id))}
                              className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                            >
                              <VolunteerAvatar
                                src={meta.fotoPerfil}
                                nome={meta.nome}
                                sizeClass="h-12 w-12 rounded-xl text-sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-sm font-semibold text-[#1E2E2E]">
                                    {meta.nome}
                                  </span>
                                  {meta.googleVerified && (
                                    <span className="text-[11px] font-semibold text-[#006D79]">
                                      · {tr('histGoogleVerified')}
                                    </span>
                                  )}
                                  {meta.registeredAt && (
                                    <span className="font-mono text-[11px] text-[#5A6E71] tabular-nums">
                                      ·{' '}
                                      {new Date(meta.registeredAt).toLocaleString(localeCode, {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5A6E71] tabular-nums">
                                  {[
                                    meta.telefone,
                                    meta.email,
                                    meta.dataEntrada || meta.dataSaida
                                      ? `${meta.dataEntrada || '—'} → ${meta.dataSaida || '—'}`
                                      : '',
                                    trRole(meta.funcao),
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>

                                {(meta.cleanNotes || meta.fotoDocumento) && (
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#5A6E71]">
                                    {meta.fotoDocumento && (
                                      <span className="font-medium text-[#006D79]">
                                        {tr('histDocPhoto')} ✓
                                      </span>
                                    )}
                                    {meta.cleanNotes && (
                                      <span className="truncate">{meta.cleanNotes}</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </button>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {pendingWaUrl && (
                                <a
                                  href={pendingWaUrl}
                                  target={getWhatsAppLinkTarget(pendingWaUrl)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markWhatsAppContacted(meta.telefone);
                                    setWaTick((n) => n + 1);
                                  }}
                                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setApprovalReviewVolId(String(v.id))}
                                className="h-8 cursor-pointer rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] px-3 text-xs font-semibold text-[#006D79] hover:bg-[#dcecef]"
                              >
                                {lang === 'es'
                                  ? 'Revisar Ficha'
                                  : lang === 'en'
                                  ? 'Review Dossier'
                                  : lang === 'ca'
                                  ? 'Revisar Fitxa'
                                  : 'Revisar Ficha'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApproveVolunteer(v)}
                                className="h-8 cursor-pointer rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                {tr('approveAccessBtn')}
                              </button>
                              {confirmDeleteKey === delKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void execDelete('voluntarios', v.id)}
                                    className="h-8 cursor-pointer rounded-xl bg-red-600 px-3 text-xs font-semibold text-white"
                                  >
                                    {tr('confirmReject')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E]"
                                  >
                                    {tr('cancelBtn')}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(delKey)}
                                  className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  {tr('rejectBtn')}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                {/* Volunteer List */}
                <div className="kmc-glass overflow-hidden rounded-2xl lg:col-span-7">
                  <div className="border-b border-[#E6DDD6]/80 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-base font-semibold text-[#1E2E2E]">
                          {tr('volsListTitle')}
                        </h2>
                        <span className="font-mono text-xs font-semibold text-[#006D79] tabular-nums">
                          {filteredVolunteers.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openVolunteerQr('')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 py-1.5 text-xs font-semibold text-[#006D79] transition-colors hover:bg-[#dcecef]"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>QR Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => menuGo('historico')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-2.5 py-1.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-white"
                        >
                          <Archive className="h-3.5 w-3.5 text-[#006D79]" />
                          <span>
                            {tr('histShortcutBtn')} ({volunteerHistory.length})
                          </span>
                        </button>
                      </div>
                    </div>

                    {volStatus && (
                      <div
                        className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                          volStatus.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-red-200 bg-red-50 text-red-900'
                        }`}
                      >
                        {volStatus.msg}
                      </div>
                    )}

                    {/* Optional Automated Stay Renewal Control Bar */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#1E2E2E]">
                          {tr('autoRenewTitle')}
                        </div>
                        <p className="text-[11px] text-[#5A6E71]">{tr('autoRenewDesc')}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="flex items-center gap-1 text-[11px] font-medium text-[#5A6E71]">
                          <span>{tr('autoRenewStepLabel')}</span>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={autoRenewDaysDraft}
                            onChange={(e) => setAutoRenewDaysDraft(e.target.value)}
                            onBlur={() => {
                              const parsed = Number(autoRenewDaysDraft);
                              if (
                                Number.isFinite(parsed) &&
                                parsed >= 1 &&
                                parsed <= 365 &&
                                Math.round(parsed) !== autoRenewConfig.days
                              ) {
                                void handleSaveAutoRenewConfig(autoRenewConfig.enabled, parsed);
                              }
                            }}
                            className="h-7 w-14 rounded-lg border border-[#E6DDD6] bg-white px-2 text-center font-mono text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={savingAutoRenew}
                          onClick={() =>
                            void handleSaveAutoRenewConfig(!autoRenewConfig.enabled)
                          }
                          aria-pressed={autoRenewConfig.enabled}
                          className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            autoRenewConfig.enabled
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-[#9ECBD0] hover:text-[#1E2E2E]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              autoRenewConfig.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                          <span>
                            {autoRenewConfig.enabled ? tr('autoRenewOn') : tr('autoRenewOff')}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
                        <input
                          type="text"
                          value={searchVol}
                          onChange={(e) => setSearchVol(e.target.value)}
                          placeholder={tr('searchVolPh')}
                          className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 pl-8 pr-3 text-xs text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-0.5 text-[11px] font-medium"
                        title={
                          lang === 'es'
                            ? 'Elige cómo abrir los chats directos de WhatsApp'
                            : lang === 'en'
                            ? 'Choose how direct WhatsApp chats open'
                            : lang === 'ca'
                            ? 'Tria com obrir els xats directes de WhatsApp'
                            : 'Escolha como abrir as conversas diretas no WhatsApp'
                        }
                      >
                        <button
                          type="button"
                          onClick={() => handleChangeWaMode('web')}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 transition-all ${
                            waMode === 'web'
                              ? 'bg-white font-semibold text-[#1E2E2E] shadow-xs'
                              : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                          }`}
                        >
                          WhatsApp Web
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeWaMode('app')}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 transition-all ${
                            waMode === 'app'
                              ? 'bg-emerald-600 font-semibold text-white'
                              : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                          }`}
                        >
                          App WhatsApp
                        </button>
                      </div>
                    </div>
                  </div>

                  {filteredVolunteers.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[#5A6E71]">{tr('noVol')}</p>
                  ) : (
                    <div className="divide-y divide-[#E6DDD6]/75">
                      {filteredVolunteers.map((v) => {
                        const histMatch = volunteerHistory.find(
                          (r) => r.volunteerId != null && String(r.volunteerId) === String(v.id)
                        );
                        const meta = extractVolunteerMetadata(v, histMatch);
                        const nome = meta.nome;
                        const minhas = tasks.filter((t) =>
                          taskBelongsToVolunteer(t, v, String(v.id))
                        );
                        const feitas = minhas.filter(isTaskDone).length;
                        const perc = minhas.length
                          ? Math.round((feitas / minhas.length) * 100)
                          : 0;
                        const dias = diasRestantes(meta.dataSaida || v.data_saida);
                        const tel = meta.telefone;
                        const wa = buildVolunteerWaLink(v, minhas);
                        const delKey = `vol-${v.id}`;
                        const finishKey = `fin-${v.id}`;

                        return (
                          <div key={String(v.id)} className="p-4 transition-colors hover:bg-[#FAF6F0]/55">
                            <div className="flex items-start gap-3">
                              <VolunteerAvatar
                                src={meta.fotoPerfil}
                                nome={nome}
                                sizeClass="h-10 w-10 rounded-xl text-xs"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <span className="text-sm font-semibold text-[#1E2E2E]">
                                    {nome}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#5A6E71] tabular-nums">
                                    {feitas}/{minhas.length} ({perc}%)
                                    {dias !== null ? ` · ${dias} ${tr('daysLeftSuffix')}` : ''}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-[#5A6E71]">
                                  {[
                                    trRole(meta.funcao),
                                    tel,
                                    meta.email,
                                    meta.dataEntrada || meta.dataSaida
                                      ? `${meta.dataEntrada || '—'} → ${meta.dataSaida || '—'}`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EFECE6]">
                                  <div
                                    className="kmc-progress-fill h-full rounded-full"
                                    style={{ width: `${perc}%` }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-13">
                              {wa && (
                                <a
                                  href={wa}
                                  target={getWhatsAppLinkTarget(wa)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markWhatsAppContacted(tel);
                                    setWaTick((n) => n + 1);
                                  }}
                                  title={
                                    hasContactedWhatsApp(tel)
                                      ? lang === 'es'
                                        ? 'Abrir chat directo en WhatsApp'
                                        : lang === 'en'
                                        ? 'Open direct WhatsApp chat'
                                        : lang === 'ca'
                                        ? 'Obrir xat directe a WhatsApp'
                                        : 'Abrir conversa direta no WhatsApp'
                                      : lang === 'es'
                                      ? 'Primer contacto: enviar enlace y abrir chat'
                                      : lang === 'en'
                                      ? 'First contact: send link & open chat'
                                      : lang === 'ca'
                                      ? 'Primer contacte: enviar enllaç i obrir xat'
                                      : 'Primeiro contato: enviar link e abrir conversa'
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                >
                                  <MessageCircle className="h-3 w-3 text-emerald-600" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openVolunteerQr(String(v.id))}
                                title={
                                  lang === 'es'
                                    ? 'QR directo del voluntario'
                                    : lang === 'en'
                                    ? 'Direct volunteer QR'
                                    : lang === 'ca'
                                    ? 'QR directe del voluntari'
                                    : 'QR direto do voluntário'
                                }
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2 text-xs font-medium text-[#006D79] hover:border-[#9ECBD0]"
                              >
                                <QrCode className="h-3 w-3" />
                                <span>QR</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditVolunteer(v)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                              >
                                <Pencil className="h-3 w-3 text-[#5A6E71]" />
                                <span>{tr('editBtn')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRenewVolunteer(v, 7)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 text-xs font-semibold text-[#006D79] hover:bg-[#dcecef]"
                              >
                                <RotateCw className="h-3 w-3" />
                                <span>{tr('plus7Days')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRenewVolunteer(v, 30)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                              >
                                <span>{tr('plus30Days')}</span>
                              </button>
                              {customRenewVolId === String(v.id) ? (
                                <div className="inline-flex items-center gap-1 rounded-lg border border-[#9ECBD0] bg-white px-1.5 py-0.5">
                                  <input
                                    type="number"
                                    min={1}
                                    max={365}
                                    value={customRenewDaysInput}
                                    onChange={(e) => setCustomRenewDaysInput(e.target.value)}
                                    placeholder={tr('customDaysPh')}
                                    className="h-6 w-12 rounded bg-[#FAF6F0] px-1 text-center font-mono text-xs font-semibold text-[#1E2E2E] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const parsed = Number(customRenewDaysInput);
                                      void handleRenewVolunteer(
                                        v,
                                        Number.isFinite(parsed) && parsed >= 1 ? parsed : 7
                                      );
                                    }}
                                    className="h-6 cursor-pointer rounded bg-[#006D79] px-2 text-[11px] font-semibold text-white hover:bg-[#005862]"
                                  >
                                    {tr('renewCustomBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCustomRenewVolId(null)}
                                    className="h-6 cursor-pointer px-1 text-xs text-[#5A6E71] hover:text-[#1E2E2E]"
                                  >
                                    ×
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomRenewVolId(String(v.id));
                                    setCustomRenewDaysInput(String(autoRenewConfig.days || 7));
                                  }}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2 text-xs font-medium text-[#5A6E71] hover:border-[#9ECBD0] hover:text-[#1E2E2E]"
                                >
                                  <span>+X {tr('customDaysPh').toLowerCase()}</span>
                                </button>
                              )}
                              {confirmFinishVolKey === finishKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleFinishVolunteerStay(v)}
                                    className="h-7 cursor-pointer rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white"
                                  >
                                    {tr('confirmFinishStay')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmFinishVolKey(null)}
                                    className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E]"
                                  >
                                    {tr('cancelBtn')}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteKey(null);
                                    setConfirmFinishVolKey(finishKey);
                                  }}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 text-xs font-medium text-[#006D79] hover:bg-[#dcecef]"
                                >
                                  <span>{tr('finishStayBtn')}</span>
                                </button>
                              )}
                              {confirmDeleteKey === delKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void execDelete('voluntarios', v.id)}
                                    className="h-7 cursor-pointer rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                                  >
                                    {tr('confirmDeleteBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E]"
                                  >
                                    {tr('cancelBtn')}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={tr('confirmDeleteBtn')}
                                  onClick={() => {
                                    setConfirmFinishVolKey(null);
                                    setConfirmDeleteKey(delKey);
                                  }}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* New / Edit Volunteer Form */}
                <form
                  onSubmit={handleSaveVolunteer}
                  className="kmc-glass rounded-2xl p-5 lg:col-span-5"
                >
                  <h2 className="text-base font-semibold text-[#1E2E2E]">
                    {editVolId != null ? tr('editVolTitle') : tr('newVolTitle')}
                  </h2>

                  <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                    {tr('nameLabel')}
                  </label>
                  <input
                    type="text"
                    value={vNome}
                    onChange={(e) => setVNome(e.target.value)}
                    placeholder={tr('namePh')}
                    className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />

                  <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                    {tr('roleReqLabel')}
                  </label>
                  <select
                    value={vFuncao}
                    onChange={(e) => setVFuncao(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  >
                    {FUNCAO_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {trRole(f)}
                      </option>
                    ))}
                  </select>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('phoneWaLabel')}
                      </label>
                      <input
                        type="text"
                        value={vTel}
                        onChange={(e) => setVTel(e.target.value)}
                        placeholder="+34 600 123 456"
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('emailOptLabel')}
                      </label>
                      <input
                        type="email"
                        value={vEmail}
                        onChange={(e) => setVEmail(e.target.value)}
                        placeholder="maria@email.com"
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('entryDateLabel')}
                      </label>
                      <input
                        type="date"
                        value={vEntrada}
                        onChange={(e) => setVEntrada(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('exitDateLabel')}
                      </label>
                      <input
                        type="date"
                        value={vSaida}
                        onChange={(e) => setVSaida(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                    {tr('photoOptLabel')}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setVFoto(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-1.5 text-xs text-[#5A6E71]"
                  />

                  <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                    {tr('notesLabel')}
                  </label>
                  <input
                    type="text"
                    value={vNotas}
                    onChange={(e) => setVNotas(e.target.value)}
                    placeholder={tr('notesPh')}
                    className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={savingVol}
                    className="kmc-btn-primary mt-4 h-10 w-full cursor-pointer rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {savingVol
                      ? tr('savingBtn')
                      : editVolId != null
                      ? tr('saveChangesBtn')
                      : tr('saveVolBtn')}
                  </button>
                  {editVolId != null && (
                    <button
                      type="button"
                      onClick={cancelVolunteerEdit}
                      className="mt-2 h-9 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                    >
                      {tr('cancelEditBtn')}
                    </button>
                  )}

                  {volStatus && (
                    <div
                      className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                        volStatus.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      {volStatus.msg}
                    </div>
                  )}
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: TAREFAS / ATIVIDADES */}
          {abaAtual === 'atividades' && (
            <div className="space-y-5">
              <div className="kmc-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#fab80e]/40 border-t-[3px] border-t-[#fab80e] p-4 sm:p-5">
                <div>
                  <h2 className="text-base font-semibold text-[#1E2E2E]">
                    {tr('tasksMgmtTitle')}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('tasksMgmtDesc')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('ia')}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#fab80e] px-3.5 text-xs font-bold text-[#1E2E2E] shadow-xs transition-colors hover:bg-[#e5a605]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#1E2E2E]" />
                    <span>{tr('createWithAi')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('biblio')}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#fab80e]/60"
                  >
                    <span>{tr('libraryBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewTask}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#fab80e]/50 bg-[#fab80e]/15 px-3 text-xs font-semibold text-[#7A5600] hover:bg-[#fab80e]/25"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#B47800]" />
                    <span>{tr('newTaskBtn')}</span>
                  </button>
                </div>
              </div>

              <div className="kmc-glass rounded-2xl border-[#fab80e]/35">
                <div className="flex flex-wrap items-center gap-1 border-b border-[#E6DDD6]/80 px-4 pt-2 sm:px-5">
                  {(
                    [
                      { id: 'lista', label: tr('subLista') },
                      { id: 'ia', label: tr('subIa') },
                      { id: 'nova', label: tr('subNova') },
                      { id: 'biblio', label: tr('subBiblio') },
                    ] as const
                  ).map((sub) => {
                    const active = taskSubtab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setTaskSubtab(sub.id)}
                        className={`relative cursor-pointer border-b-2 px-3 py-2.5 text-xs transition-colors ${
                          active
                            ? 'border-[#fab80e] font-bold text-[#8A6100]'
                            : 'border-transparent font-medium text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 sm:p-5">
                  {/* SUBTAB 1: LISTA */}
                  {taskSubtab === 'lista' && (
                    <div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                        <select
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="h-9 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                        >
                          <option value="">{tr('allTasksOpt')}</option>
                          <option value="pendente">{tr('onlyPendingOpt')}</option>
                          <option value="concluida">{tr('onlyDoneOpt')}</option>
                        </select>
                        <select
                          value={filterCat}
                          onChange={(e) => setFilterCat(e.target.value)}
                          className="h-9 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                        >
                          <option value="">{tr('allCatsOpt')}</option>
                          {allCategoryNames.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <select
                          value={filterVol}
                          onChange={(e) => setFilterVol(e.target.value)}
                          className="h-9 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                        >
                          <option value="">{tr('allVolsOpt')}</option>
                          {activeVolunteers.map((v) => {
                            const n = v.nome || v.name || '';
                            return (
                              <option key={String(v.id)} value={n}>
                                {n}
                              </option>
                            );
                          })}
                        </select>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
                          <input
                            type="text"
                            value={searchTask}
                            onChange={(e) => setSearchTask(e.target.value)}
                            placeholder={tr('searchTaskPh')}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 pl-8 pr-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {filteredTasks.length === 0 ? (
                        <p className="mt-5 text-xs text-[#5A6E71]">{tr('noTasks')}</p>
                      ) : (
                        <div className="mt-4 divide-y divide-[#E6DDD6]/75 overflow-hidden rounded-2xl border border-[#E6DDD6]">
                          {filteredTasks.map((x) => {
                            const done = isTaskDone(x);
                            const vis = getTaskVisual(x.titulo, x.categoria);
                            const delKey = `task-${x.id}`;
                            const hor =
                              x.hora_inicio || x.hora_fim
                                ? `${x.hora_inicio || ''}${x.hora_fim ? ` - ${x.hora_fim}` : ''}`
                                : '';
                            return (
                              <div
                                key={String(x.id)}
                                className="flex flex-wrap items-center justify-between gap-3 bg-white/80 px-4 py-3 transition-colors hover:bg-[#FAF6F0]/70"
                              >
                                <div className="flex min-w-0 flex-1 items-start gap-3">
                                  <div
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border p-1"
                                    style={{
                                      backgroundColor: vis.bg,
                                      borderColor: vis.border,
                                    }}
                                    dangerouslySetInnerHTML={{
                                      __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                    }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`h-2 w-2 shrink-0 rounded-full ${
                                          done ? 'bg-emerald-500' : 'bg-[#FAB80E]'
                                        }`}
                                      />
                                      <b
                                        className={`text-sm font-medium text-[#1E2E2E] ${
                                          done ? 'line-through opacity-60' : ''
                                        }`}
                                      >
                                        {x.titulo}
                                      </b>
                                      <span
                                        className={`text-[11px] font-medium ${
                                          done ? 'text-emerald-700' : 'text-[#B47800]'
                                        }`}
                                      >
                                        {done ? tr('doneStatusBadge') : tr('pendingStatusBadge')}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 text-xs text-[#5A6E71] tabular-nums">
                                      {[
                                        vis.label,
                                        x.responsavel || tr('allFilterWord'),
                                        x.data_limite || x.data || '',
                                        hor,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                    {x.descricao && (
                                      <p className="mt-1 text-xs text-[#5A6E71]">{x.descricao}</p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleTask(x)}
                                    className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                                      done
                                        ? 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0]'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>{done ? tr('reopenAction') : tr('completeBtn')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => startEditTask(x)}
                                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                                  >
                                    <Pencil className="h-3 w-3 text-[#5A6E71]" />
                                    <span>{tr('editBtn')}</span>
                                  </button>
                                  {confirmDeleteKey === delKey ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void execDelete('tarefas', x.id)}
                                        className="h-7 cursor-pointer rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                                      >
                                        {tr('confirmDeleteBtn')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteKey(null)}
                                        className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E]"
                                      >
                                        {tr('cancelBtn')}
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      aria-label={tr('confirmDeleteBtn')}
                                      onClick={() => setConfirmDeleteKey(delKey)}
                                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                {/* SUBTAB 2: IA CRIAR TUDO + FIGURA */}
                {taskSubtab === 'ia' && (
                  <AdminAiTab
                    volunteers={activeVolunteers}
                    tasks={tasks}
                    publishedPlannings={publishedPlannings}
                    planTemplates={planTemplates}
                    lang={lang}
                    onReload={onReload}
                  />
                )}

                {/* SUBTAB 3: CRIAR / EDITAR TAREFA + CATEGORIA RÁPIDA */}
                {taskSubtab === 'nova' && (
                  <div className="space-y-6">
                    <form onSubmit={handleSaveTask} className="space-y-3.5">
                      <div className="text-xs font-semibold text-[#1E2E2E]">
                        {tr('modelsOneClick')}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[0, 1, 6, 9, 13, 12, 14, 3, 20].map((idx) => {
                          const m = MODELOS_TAREFAS[idx];
                          if (!m) return null;
                          const vis = getTaskVisual(m.titulo, m.categoria);
                          return (
                            <button
                              key={m.titulo}
                              type="button"
                              onClick={() => useModelo(m)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E2E2E] hover:border-[#006D79] hover:bg-[#FAF6F0]"
                            >
                              <span
                                className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <span>{m.titulo}</span>
                            </button>
                          );
                        })}
                      </div>

                      <label className="block text-xs font-medium text-[#1E2E2E]">
                        {tr('chooseCatByIcon')}
                      </label>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
                        {TASK_CATEGORY_CARDS.map((card) => {
                          const vis = getTaskVisual(card.categoria, card.categoria);
                          const active =
                            normalizeText(tCategoria) === normalizeText(card.categoria);
                          return (
                            <button
                              key={card.categoria}
                              type="button"
                              onClick={() => selectVisualCategory(card.categoria)}
                              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2 text-center text-[11px] font-medium transition-colors ${
                                active
                                  ? 'border-[#006D79] bg-[#E6F3F5] font-semibold text-[#006D79]'
                                  : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]/60'
                              }`}
                            >
                              <div
                                className="flex h-9 w-9 items-center justify-center rounded-xl border p-1"
                                style={{
                                  backgroundColor: vis.bg,
                                  borderColor: vis.border,
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[card.key] || SVG_ICONS.general,
                                }}
                              />
                              <span>{card.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                          {tr('taskTitleLabel')}
                        </label>
                        <input
                          type="text"
                          value={tTitulo}
                          onChange={(e) => handleTaskTitleChange(e.target.value)}
                          placeholder={tr('taskTitlePh')}
                          className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-3 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/75 p-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border p-1"
                          style={{
                            backgroundColor: currentTaskVisual.bg,
                            borderColor: currentTaskVisual.border,
                          }}
                          dangerouslySetInnerHTML={{
                            __html: SVG_ICONS[currentTaskVisual.key] || SVG_ICONS.general,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-[#006D79]">
                            {tr('autoIconLabel')}
                          </span>
                          <b className="block text-xs text-[#1E2E2E]">{currentTaskVisual.label}</b>
                          <p className="text-xs text-[#5A6E71]">{currentTaskVisual.descAuto}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('selectedCatLabel')}
                          </label>
                          <select
                            value={tCategoria}
                            onChange={(e) => {
                              setCatManuallyEdited(true);
                              setTCategoria(e.target.value);
                            }}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          >
                            <option value="">{tr('noCategoryOpt')}</option>
                            {allCategoryNames.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('volunteerFieldLabel')}
                          </label>
                          <select
                            value={tVoluntario}
                            onChange={(e) => setTVoluntario(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          >
                            <option value="">{tr('everyoneOpt')}</option>
                            {activeVolunteers.map((v) => {
                              const n = v.nome || v.name || '';
                              return (
                                <option key={String(v.id)} value={n}>
                                  {n}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('dateOptLabel')}
                          </label>
                          <input
                            type="date"
                            value={tData}
                            onChange={(e) => setTData(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('startTimeOptLabel')}
                          </label>
                          <input
                            type="time"
                            value={tInicio}
                            onChange={(e) => setTInicio(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('endTimeOptLabel')}
                          </label>
                          <input
                            type="time"
                            value={tFim}
                            onChange={(e) => setTFim(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                          {tr('descLabel')}
                        </label>
                        <textarea
                          rows={2}
                          value={tDesc}
                          onChange={(e) => {
                            setDescManuallyEdited(true);
                            setTDesc(e.target.value);
                          }}
                          placeholder={tr('descPh')}
                          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="submit"
                          className="kmc-btn-primary h-10 flex-1 cursor-pointer rounded-xl px-4 text-sm font-semibold text-white"
                        >
                          {editTaskId != null ? tr('saveChangesBtn') : tr('saveTaskBtn')}
                        </button>
                        {editTaskId != null && (
                          <button
                            type="button"
                            onClick={resetTaskForm}
                            className="h-10 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                          >
                            {tr('cancelEditBtn')}
                          </button>
                        )}
                      </div>

                      {tarStatus && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                            tarStatus.ok
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-red-200 bg-red-50 text-red-900'
                          }`}
                        >
                          {tarStatus.msg}
                        </div>
                      )}
                    </form>

                    {/* Quick Category Creator inline inside Atividades */}
                    <div className="rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-4">
                      <h3 className="text-sm font-semibold text-[#1E2E2E]">
                        {tr('quickCatTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('quickCatDesc')}</p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('newCatNameLabel')}
                          </label>
                          <input
                            type="text"
                            value={cNomeRapido}
                            onChange={(e) => setCNomeRapido(e.target.value)}
                            placeholder={tr('newCatPh')}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-white px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('colorLabel')}
                          </label>
                          <input
                            type="color"
                            value={cCorRapido}
                            onChange={(e) => setCCorRapido(e.target.value)}
                            className="h-9 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                          />
                        </div>
                      </div>
                      <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('chooseIconLabel')}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {CAT_SVG_OPTIONS.map((ic) => (
                          <button
                            key={ic.key}
                            type="button"
                            title={ic.label}
                            onClick={() => setCIconeRapido(ic.key)}
                            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border p-1 ${
                              cIconeRapido === ic.key
                                ? 'border-[#006D79] bg-[#E6F3F5]'
                                : 'border-[#E6DDD6] bg-white'
                            }`}
                            dangerouslySetInnerHTML={{
                              __html: SVG_ICONS[ic.key] || SVG_ICONS.general,
                            }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleQuickCategory()}
                        className="kmc-btn-primary mt-3 h-9 cursor-pointer rounded-xl px-4 text-xs font-semibold text-white"
                      >
                        {tr('createQuickCatBtn')}
                      </button>
                      {catRapidoStatus && (
                        <div
                          className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                            catRapidoStatus.ok
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-red-200 bg-red-50 text-red-900'
                          }`}
                        >
                          {catRapidoStatus.msg}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUBTAB 4: BIBLIOTECA SEMI-AUTOMÁTICA */}
                {taskSubtab === 'biblio' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <b className="text-sm font-semibold text-[#1E2E2E]">
                          {tr('semiAutoTitle')}
                        </b>
                        <button
                          type="button"
                          onClick={() => {
                            const next = new Set<number>();
                            MODELOS_TAREFAS.forEach((m, idx) => {
                              if (m.rotina) next.add(idx);
                            });
                            setSelectedBatchIndices(next);
                            setAssignStatus({
                              ok: true,
                              msg: `${next.size} ${tr('routineSelectedSuffix')}`,
                            });
                          }}
                          className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                        >
                          {tr('selectEssentialRoutine')}
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('targetVolLabel')}
                          </label>
                          <select
                            value={batchVol}
                            onChange={(e) => setBatchVol(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                          >
                            <option value="">{tr('everyoneOpt')}</option>
                            {activeVolunteers.map((v) => {
                              const n = v.nome || v.name || '';
                              return (
                                <option key={String(v.id)} value={n}>
                                  {n}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                            {tr('dateTodayDefault')}
                          </label>
                          <input
                            type="date"
                            value={batchData}
                            onChange={(e) => setBatchData(e.target.value)}
                            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={selectedBatchIndices.size === 0}
                          onClick={() => void createBatchTasks()}
                          className="kmc-btn-primary h-9 cursor-pointer rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {tr('createSelectedBtn')} ({selectedBatchIndices.size})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedBatchIndices(new Set())}
                          className="h-9 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                        >
                          {tr('clearSelectionBtn')}
                        </button>
                      </div>

                      {assignStatus && (
                        <div
                          className={`mt-2.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                            assignStatus.ok
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-red-200 bg-red-50 text-red-900'
                          }`}
                        >
                          {assignStatus.msg}
                        </div>
                      )}
                    </div>

                    {/* Quick Assign Modal/Bar */}
                    {quickAssignModelo && (
                      <div className="kmc-command-surface rounded-2xl p-4 text-white">
                        <b className="text-sm font-semibold">
                          {tr('assignTitle')} {quickAssignModelo.titulo} ·{' '}
                          {quickAssignModelo.categoria} ({quickAssignModelo.inicio} -{' '}
                          {quickAssignModelo.fim})
                        </b>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            value={quickAssignVol}
                            onChange={(e) => setQuickAssignVol(e.target.value)}
                            className="h-9 rounded-xl bg-white px-3 text-xs font-medium text-[#1E2E2E]"
                          >
                            <option value="">{tr('everyoneOpt')}</option>
                            {activeVolunteers.map((v) => {
                              const n = v.nome || v.name || '';
                              return (
                                <option key={String(v.id)} value={n}>
                                  {n}
                                </option>
                              );
                            })}
                          </select>
                          <input
                            type="date"
                            value={quickAssignDate}
                            onChange={(e) => setQuickAssignDate(e.target.value)}
                            className="h-9 rounded-xl bg-white px-3 text-xs font-medium text-[#1E2E2E]"
                          />
                        </div>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void sendModeloNow(
                                quickAssignModelo,
                                quickAssignVol,
                                quickAssignDate
                              )
                            }
                            className="h-9 flex-1 cursor-pointer rounded-xl bg-white px-3 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0]"
                          >
                            {tr('createForVolBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickAssignModelo(null)}
                            className="h-9 cursor-pointer rounded-xl bg-white/15 px-3 text-xs font-medium text-white hover:bg-white/25"
                          >
                            {tr('cancelBtn')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
                      <input
                        type="text"
                        value={searchModelo}
                        onChange={(e) => setSearchModelo(e.target.value)}
                        placeholder={tr('searchModelPh')}
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 pl-8 pr-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {['Todas', ...new Set(MODELOS_TAREFAS.map((m) => m.categoria))].map(
                        (cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setModeloCatFilter(cat)}
                            className={`h-7 cursor-pointer rounded-lg border px-2.5 text-xs font-medium ${
                              modeloCatFilter === cat
                                ? 'border-[#006D79] bg-[#006D79] text-white'
                                : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-[#9ECBD0] hover:text-[#1E2E2E]'
                            }`}
                          >
                            {cat === 'Todas' ? tr('allFilterWord') : cat}
                          </button>
                        )
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {filteredModelos.map((m) => {
                        const idx = MODELOS_TAREFAS.indexOf(m);
                        const vis = getTaskVisual(m.titulo, m.categoria);
                        const isSel = selectedBatchIndices.has(idx);
                        return (
                          <div
                            key={m.titulo}
                            className={`rounded-2xl border p-3.5 transition-colors ${
                              isSel
                                ? 'border-[#006D79] bg-[#E6F3F5]/65'
                                : 'border-[#E6DDD6] bg-white/85'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border p-1"
                                style={{
                                  backgroundColor: vis.bg,
                                  borderColor: vis.border,
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5A6E71]">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: m.cor }}
                                  />
                                  <span>{vis.label}</span>
                                </div>
                                <b className="block text-sm font-semibold text-[#1E2E2E]">
                                  {m.titulo}
                                </b>
                              </div>
                              <input
                                type="checkbox"
                                checked={isSel}
                                onChange={() => {
                                  const next = new Set(selectedBatchIndices);
                                  if (next.has(idx)) next.delete(idx);
                                  else next.add(idx);
                                  setSelectedBatchIndices(next);
                                }}
                                className="h-4 w-4 cursor-pointer accent-[#006D79]"
                              />
                            </div>
                            <p className="mt-1.5 text-xs text-[#5A6E71]">{m.desc}</p>
                            <div className="mt-1.5 text-xs text-[#5A6E71] tabular-nums">
                              {m.categoria} · {m.inicio} - {m.fim}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => useModelo(m)}
                                className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                              >
                                {tr('customizeBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickAssignModelo(m)}
                                className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                              >
                                {tr('chooseVolBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void sendModeloNow(m, batchVol, batchData || hojeISO())
                                }
                                className="kmc-btn-primary h-7 flex-1 cursor-pointer rounded-lg px-3 text-xs font-semibold text-white"
                              >
                                {tr('sendNowBtn')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: HORÁRIOS (FULL CRUD + SUBTITLE) */}
          {abaAtual === 'horarios' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              <form
                onSubmit={handleSaveHorario}
                className="kmc-glass rounded-2xl p-5 lg:col-span-5"
              >
                <h2 className="text-base font-semibold text-[#1E2E2E]">{tr('newHorTitle')}</h2>

                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('horSubLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={horSubtitulo}
                    onChange={(e) => setHorSubtitulo(e.target.value)}
                    placeholder={tr('horSubPh')}
                    className="h-9 flex-1 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveHorSubtitle()}
                    className="h-9 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                  >
                    {tr('saveSubBtn')}
                  </button>
                </div>

                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('titleReqLabel')}
                </label>
                <input
                  type="text"
                  value={hTitulo}
                  onChange={(e) => setHTitulo(e.target.value)}
                  placeholder={tr('horTitlePh')}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                />

                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('weekdayLabel')}
                </label>
                <select
                  value={hDia}
                  onChange={(e) => setHDia(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                >
                  {DIAS_SEMANA.map((d) => (
                    <option key={d} value={d}>
                      {trDay(d)}
                    </option>
                  ))}
                </select>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                      {tr('startTimeLabel')}
                    </label>
                    <input
                      type="time"
                      value={hInicio}
                      onChange={(e) => setHInicio(e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                      {tr('endTimeLabel')}
                    </label>
                    <input
                      type="time"
                      value={hFim}
                      onChange={(e) => setHFim(e.target.value)}
                      className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('responsibleLabel')}
                </label>
                <select
                  value={hResp}
                  onChange={(e) => setHResp(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                >
                  <option value="">{tr('noRespOpt')}</option>
                  {activeVolunteers.map((v) => {
                    const n = v.nome || v.name || '';
                    return (
                      <option key={String(v.id)} value={n}>
                        {n}
                      </option>
                    );
                  })}
                </select>

                <button
                  type="submit"
                  className="kmc-btn-primary mt-4 h-10 w-full cursor-pointer rounded-xl px-4 text-sm font-semibold text-white"
                >
                  {tr('saveHorBtn')}
                </button>

                {horStatus && (
                  <div
                    className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                      horStatus.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {horStatus.msg}
                  </div>
                )}
              </form>

              <div className="kmc-glass overflow-hidden rounded-2xl lg:col-span-7">
                <div className="flex items-center justify-between border-b border-[#E6DDD6]/80 px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[#1E2E2E]">
                    {tr('publishedHorTitle')}
                  </h2>
                  <span className="font-mono text-xs font-semibold text-[#006D79] tabular-nums">
                    {horarios.length}
                  </span>
                </div>
                {horarios.length === 0 ? (
                  <p className="p-5 text-xs text-[#5A6E71]">{tr('noHor')}</p>
                ) : (
                  <div className="divide-y divide-[#E6DDD6]/75">
                    {horarios.map((h) => {
                      const delKey = `hor-${h.id}`;
                      return (
                        <div
                          key={String(h.id)}
                          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-[#FAF6F0]/60"
                        >
                          <div>
                            <b className="text-sm font-medium text-[#1E2E2E]">{h.titulo}</b>
                            <div className="mt-0.5 text-xs text-[#5A6E71] tabular-nums">
                              {h.dia_semana ? trDay(h.dia_semana) : '—'} · {h.hora_inicio || ''} -{' '}
                              {h.hora_fim || ''}
                              {h.responsavel ? ` · ${h.responsavel}` : ''}
                            </div>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void execDelete('horarios', h.id)}
                                className="h-7 cursor-pointer rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E]"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={tr('confirmDeleteBtn')}
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PROGRAMA SEMANAL */}
          {abaAtual === 'tarefas-semanais' && (
            <AdminProgramaTab conteudos={conteudos} lang={lang} onReload={onReload} />
          )}

          {/* TAB 6: MENSAGENS */}
          {abaAtual === 'mensagens' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
              <div className="kmc-glass rounded-2xl border-[#31b9b0]/40 border-t-[3px] border-t-[#31b9b0] p-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#31b9b0]/40 bg-[#31b9b0]/14 text-[#147A73]">
                    <Bell className="h-4 w-4" />
                  </div>
                  <h2 className="text-base font-semibold text-[#1E2E2E]">{tr('sendMsgTitle')}</h2>
                </div>

                <div className="mt-3 rounded-xl border border-[#31b9b0]/25 bg-[#F2FCFB]/80 px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#1E2E2E]">
                      {tr('webPushLabel')} {pushStats.totalDevices} {tr('activeDevicesSuffix')}
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#147A73]">
                      <input
                        type="checkbox"
                        checked={sendPushEnabled}
                        onChange={(e) => setSendPushEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#31b9b0]"
                      />
                      <span>{tr('notifyBgLabel')}</span>
                    </label>
                  </div>
                  {pushStats.volunteerNames.length > 0 && (
                    <p className="mt-1 text-[11px] text-[#5A6E71]">
                      {tr('activeOnLabel')} {pushStats.volunteerNames.join(', ')}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex gap-1 border-b border-[#E6DDD6]">
                  <button
                    type="button"
                    onClick={() => setMsgMode('ind')}
                    className={`cursor-pointer border-b-2 px-3 py-2 text-xs transition-colors ${
                      msgMode === 'ind'
                        ? 'border-[#31b9b0] font-semibold text-[#147A73]'
                        : 'border-transparent font-medium text-[#5A6E71] hover:text-[#1E2E2E]'
                    }`}
                  >
                    {tr('indTab')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMsgMode('grp')}
                    className={`cursor-pointer border-b-2 px-3 py-2 text-xs transition-colors ${
                      msgMode === 'grp'
                        ? 'border-[#31b9b0] font-semibold text-[#147A73]'
                        : 'border-transparent font-medium text-[#5A6E71] hover:text-[#1E2E2E]'
                    }`}
                  >
                    {tr('grpTab')}
                  </button>
                </div>

                {msgMode === 'ind' ? (
                  <form onSubmit={handleSendIndividualMsg} className="mt-4 space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('chooseVolLabel')}
                      </label>
                      <select
                        value={msgVolId}
                        onChange={(e) => setMsgVolId(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#31b9b0] focus:bg-white focus:outline-none"
                      >
                        {activeVolunteers.map((v) => (
                          <option key={String(v.id)} value={String(v.id)}>
                            {v.nome || v.name} — {trRole(v.funcao)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('indMsgLabel')}
                      </label>
                      <textarea
                        rows={3}
                        value={msgIndText}
                        onChange={(e) => setMsgIndText(e.target.value)}
                        placeholder={tr('writeHerePh')}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#31b9b0] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#31b9b0] px-4 text-sm font-bold text-[#092927] shadow-xs transition-colors hover:bg-[#27a39b]"
                    >
                      <Send className="h-4 w-4" />
                      <span>{tr('sendIndBtn')}</span>
                    </button>
                    {msgIndStatus && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                          msgIndStatus.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-red-200 bg-red-50 text-red-900'
                        }`}
                      >
                        {msgIndStatus.msg}
                      </div>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleSendGroupMsg} className="mt-4 space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                        {tr('grpMsgLabel')}
                      </label>
                      <textarea
                        rows={3}
                        value={msgGroupText}
                        onChange={(e) => setMsgGroupText(e.target.value)}
                        placeholder={tr('writeAllPh')}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#31b9b0] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#31b9b0] px-4 text-sm font-bold text-[#092927] shadow-xs transition-colors hover:bg-[#27a39b]"
                    >
                      <Send className="h-4 w-4" />
                      <span>{tr('sendGrpBtn')}</span>
                    </button>
                    {msgGroupStatus && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                          msgGroupStatus.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-red-200 bg-red-50 text-red-900'
                        }`}
                      >
                        {msgGroupStatus.msg}
                      </div>
                    )}
                  </form>
                )}
              </div>

              <div className="kmc-glass overflow-hidden rounded-2xl border-[#31b9b0]/40 border-t-[3px] border-t-[#31b9b0]">
                <div className="border-b border-[#E6DDD6]/80 px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[#1E2E2E]">
                    {tr('latestMsgsTitle')}
                  </h2>
                </div>
                {messages.length === 0 ? (
                  <p className="p-5 text-xs text-[#5A6E71]">{tr('noMsg')}</p>
                ) : (
                  <div className="divide-y divide-[#E6DDD6]/75">
                    {messages.slice(0, 15).map((m) => {
                      const delKey = `msg-${m.id}`;
                      return (
                        <div
                          key={String(m.id)}
                          className="flex items-start justify-between gap-2 px-5 py-3 hover:bg-[#FAF6F0]/60"
                        >
                          <div className="min-w-0">
                            <div className="text-xs">
                              <b className="font-semibold text-[#1E2E2E]">
                                {m.type === 'vol_admin'
                                  ? `${tr('noticeFromPrefix')} ${
                                      m.recipient_name || tr('volunteerRoleDefault')
                                    }`
                                  : m.recipient_name || tr('allPeopleWord')}
                              </b>
                              {m.created_at && (
                                <span className="ml-1.5 text-[11px] text-[#5A6E71]/70 tabular-nums">
                                  · {new Date(m.created_at).toLocaleString(localeCode)}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-[#5A6E71]">
                              {m.message || m.content || ''}
                            </p>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => void execDelete('mensagens', m.id)}
                                className="h-7 cursor-pointer rounded-lg bg-red-600 px-2 text-xs font-semibold text-white"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2 text-xs font-medium text-[#1E2E2E]"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={tr('confirmDeleteBtn')}
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: CATEGORIAS */}
          {abaAtual === 'categorias' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
              <form
                onSubmit={handleSaveCategory}
                className="kmc-glass rounded-2xl p-5"
              >
                <h2 className="text-base font-semibold text-[#1E2E2E]">{tr('newCatTitle')}</h2>
                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('catNameReqLabel')}
                </label>
                <input
                  type="text"
                  value={cNome}
                  onChange={(e) => setCNome(e.target.value)}
                  placeholder={tr('catNamePh')}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                />

                <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('repIconLabel')}
                </label>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                  {CAT_SVG_OPTIONS.map((ic) => (
                    <button
                      key={ic.key}
                      type="button"
                      title={ic.label}
                      onClick={() => setCIcone(ic.key)}
                      className={`flex h-10 cursor-pointer items-center justify-center rounded-xl border p-1.5 ${
                        cIcone === ic.key
                          ? 'border-[#006D79] bg-[#E6F3F5]'
                          : 'border-[#E6DDD6] bg-white hover:border-[#9ECBD0]'
                      }`}
                      dangerouslySetInnerHTML={{
                        __html: SVG_ICONS[ic.key] || SVG_ICONS.general,
                      }}
                    />
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                      {tr('colorLabel')}
                    </label>
                    <input
                      type="color"
                      value={cCor}
                      onChange={(e) => setCCor(e.target.value)}
                      className="h-9 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                      {tr('bgImgOptLabel')}
                    </label>
                    <input
                      type="text"
                      value={cImagem}
                      onChange={(e) => setCImagem(e.target.value)}
                      placeholder="https://..."
                      className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="kmc-btn-primary mt-4 h-10 w-full cursor-pointer rounded-xl px-4 text-sm font-semibold text-white"
                >
                  {tr('createCatBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateDefaultCategories()}
                  className="mt-2 h-9 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                >
                  {tr('createDefaultCatsBtn')}
                </button>

                {catStatus && (
                  <div
                    className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                      catStatus.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {catStatus.msg}
                  </div>
                )}
              </form>

              <div className="kmc-glass overflow-hidden rounded-2xl">
                <div className="border-b border-[#E6DDD6]/80 px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[#1E2E2E]">
                    {tr('activeCatsTitle')}
                  </h2>
                </div>
                {categories.length === 0 ? (
                  <p className="p-5 text-xs text-[#5A6E71]">{tr('noCat')}</p>
                ) : (
                  <div className="divide-y divide-[#E6DDD6]/75">
                    {categories.map((c) => {
                      const vis = getTaskVisual(c.nome, c.nome, c.icone || undefined);
                      const delKey = `cat-${c.id}`;
                      return (
                        <div
                          key={String(c.id)}
                          className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-[#FAF6F0]/60"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border p-1"
                              style={{
                                backgroundColor: vis.bg,
                                borderColor: vis.border,
                              }}
                              dangerouslySetInnerHTML={{
                                __html:
                                  SVG_ICONS[c.icone || ''] || SVG_ICONS[vis.key] || SVG_ICONS.general,
                              }}
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: c.cor || vis.color }}
                                />
                                <b className="text-sm font-medium text-[#1E2E2E]">{c.nome}</b>
                              </div>
                              <span className="text-[11px] text-[#5A6E71]">{vis.label}</span>
                            </div>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => void execDelete('categoria', c.id)}
                                className="h-7 cursor-pointer rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="h-7 cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#1E2E2E]"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={tr('confirmDeleteBtn')}
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 8: CONTEÚDOS */}
          {abaAtual === 'conteudos' && (
            <form
              onSubmit={handleSaveContents}
              className="kmc-glass rounded-2xl p-5"
            >
              <h2 className="text-base font-semibold text-[#1E2E2E]">
                {tr('contentsVolTitle')}
              </h2>

              <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                {tr('welcomeFieldLabel')}
              </label>
              <textarea
                rows={2}
                value={ctBienvenida}
                onChange={(e) => setCtBienvenida(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />

              <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                {tr('recsFieldLabel')}
              </label>
              <textarea
                rows={4}
                value={ctRecomendacoes}
                onChange={(e) => setCtRecomendacoes(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />

              <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                {tr('horSubFieldLabel')}
              </label>
              <input
                type="text"
                value={horSubtitulo}
                onChange={(e) => setHorSubtitulo(e.target.value)}
                placeholder={tr('horSubPh')}
                className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />

              <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                {tr('weeklyProgFieldLabel')}
              </label>
              <div className="rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-3 text-xs text-[#1E2E2E]">
                {tr('weeklyProgHint')} <b>{tr('progSemNav')}</b>. {tr('weeklyProgHintAfter')}
                <button
                  type="button"
                  onClick={() => menuGo('tarefas-semanais')}
                  className="mt-2 block h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0]"
                >
                  {tr('goWeeklyProgBtn')}
                </button>
              </div>

              <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">
                {tr('noteFieldLabel')}
              </label>
              <textarea
                rows={2}
                value={ctNota}
                onChange={(e) => setCtNota(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />

              <button
                type="submit"
                className="kmc-btn-primary mt-4 h-10 cursor-pointer rounded-xl px-5 text-sm font-semibold text-white"
              >
                {tr('savePublishBtn')}
              </button>

              {ctStatus && (
                <div
                  className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                    ctStatus.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {ctStatus.msg}
                </div>
              )}
            </form>
          )}

          {/* TAB: AVALIAÇÕES & EXPERIÊNCIAS (ADMIN MODERATION) */}
          {abaAtual === 'avaliacoes' && (
            <AdminReviewsTab
              lang={lang}
              reviewsRaw={conteudos.volunteer_reviews}
              onReload={onReload}
            />
          )}

          {/* TAB 9: VISÃO DO VOLUNTÁRIO */}
          {abaAtual === 'volpanel' && (
            <div className="kmc-glass space-y-5 rounded-2xl p-5">
              <div>
                <h2 className="text-base font-semibold text-[#1E2E2E]">{tr('volViewTitle')}</h2>
                <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('volViewDesc')}</p>
              </div>

              <div className="rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0]/75 p-4">
                <div className="mb-2 text-xs font-semibold text-[#1E2E2E]">
                  {tr('volAccessLinkTitle')}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={volLinkUrl}
                    aria-label={tr('volAccessLinkTitle')}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.currentTarget.select()}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-[#E6DDD6] bg-white px-3 font-mono text-xs text-[#1E2E2E]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyVolLink()}
                    className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] hover:border-[#9ECBD0]"
                  >
                    {copiedVolLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">{tr('copiedVolRoute')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#006D79]" />
                        <span>{tr('copyVolRoute')}</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="tel"
                    value={customWaPhone}
                    onChange={(e) => setCustomWaPhone(e.target.value)}
                    placeholder={tr('waAnyPhoneHint')}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                  />
                  <a
                    href={waAnyVolLinkUrl}
                    target={getWhatsAppLinkTarget(waAnyVolLinkUrl)}
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (customWaPhone.trim()) {
                        markWhatsAppContacted(customWaPhone);
                        setWaTick((n) => n + 1);
                      }
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{tr('sendVolLinkWa')}</span>
                  </a>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {tr('selectVolLabel')}
                </label>
                <select
                  value={volPanelId}
                  onChange={(e) => setVolPanelId(e.target.value)}
                  className="h-9 w-full max-w-md rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                >
                  <option value="">{tr('chooseOpt')}</option>
                  {volunteers.map((v) => (
                    <option key={String(v.id)} value={String(v.id)}>
                      {v.nome || v.name}
                      {isPendenteVol(v) ? ` (${tr('pendingTag')})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {previewVolunteer && (
                <div className="space-y-5">
                  {(() => {
                    const minhas = tasks.filter((t) =>
                      taskBelongsToVolunteer(t, previewVolunteer, String(previewVolunteer.id))
                    );
                    const aiPlanIds = collectPlanningTaskIds(
                      publishedPlannings,
                      minhas,
                      previewVolunteer,
                      String(previewVolunteer.id)
                    );
                    const nonAiMinhas = minhas.filter((tk) => !aiPlanIds.has(String(tk.id)));
                    const feitas = minhas.filter(isTaskDone).length;
                    const perc = minhas.length
                      ? Math.round((feitas / minhas.length) * 100)
                      : 0;
                    const dias = diasRestantes(previewVolunteer.data_saida);
                    const meusHor = horarios.filter((h) =>
                      horarioBelongsToVolunteer(h, previewVolunteer, String(previewVolunteer.id))
                    );
                    const minhasMsgs = messages.filter((m) =>
                      messageBelongsToVolunteer(m, previewVolunteer, String(previewVolunteer.id))
                    );
                    const tVol = (k: keyof typeof TRANSLATIONS.pt) =>
                      TRANSLATIONS[lang]?.[k] ?? TRANSLATIONS.pt[k] ?? String(k);
                    const previewWaUrl = buildVolunteerWaLink(previewVolunteer, minhas);
                    const previewTel = previewVolunteer.telefone || previewVolunteer.whatsapp || '';

                    return (
                      <>
                        <div className="kmc-command-surface rounded-2xl p-4 text-white">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <b className="text-base font-semibold text-white">
                                {previewVolunteer.nome || previewVolunteer.name}
                              </b>
                              <span className="text-xs font-medium text-[#FAB80E]">
                                {previewVolunteer.funcao
                                  ? trRole(previewVolunteer.funcao)
                                  : tr('volunteerRoleDefault')}
                              </span>
                              {isPendenteVol(previewVolunteer) && (
                                <span className="rounded-lg border border-[#FAB80E]/50 bg-[#FAB80E]/15 px-1.5 py-0.5 text-[11px] font-medium text-[#FAB80E]">
                                  {tr('pendingApprovalTag')}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
                              <span>
                                {[previewTel, previewVolunteer.email].filter(Boolean).join(' · ')}
                              </span>
                              {previewWaUrl && (
                                <a
                                  href={previewWaUrl}
                                  target={getWhatsAppLinkTarget(previewWaUrl)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    if (previewTel) {
                                      markWhatsAppContacted(previewTel);
                                      setWaTick((n) => n + 1);
                                    }
                                  }}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/12 px-2.5 text-xs font-medium text-white hover:bg-white/20"
                                >
                                  <MessageCircle className="h-3 w-3 text-emerald-300" />
                                  <span>{tr('sendScaleWaBtn')}</span>
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="mt-1.5 text-xs text-white/80 tabular-nums">
                            {dias !== null ? `${tr('daysRemainingLabel')} ${dias} · ` : ''}
                            {feitas}/{minhas.length} {tr('tasksProgressWord')} ({perc}%) ·{' '}
                            {meusHor.length} {tr('horariosUnit')} · {minhasMsgs.length}{' '}
                            {tr('msgsUnit')}
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
                            <div
                              className="kmc-progress-fill h-full rounded-full transition-[width] duration-300"
                              style={{ width: `${perc}%` }}
                            />
                          </div>
                        </div>

                        {publishedPlannings.length > 0 && (
                          <AiPlanningSection
                            plannings={publishedPlannings}
                            tasks={minhas}
                            volunteer={previewVolunteer}
                            volId={String(previewVolunteer.id)}
                            busyTaskId={null}
                            lang={lang}
                            t={tVol}
                            onToggleTask={async (taskId) => {
                              const found = minhas.find((x) => String(x.id) === String(taskId));
                              if (found) await handleToggleTask(found);
                            }}
                          />
                        )}

                        <div className="rounded-2xl border border-[#fab80e]/45 border-t-[3px] border-t-[#fab80e] bg-white/85 p-4">
                          <h3 className="text-sm font-semibold text-[#1E2E2E]">
                            {tr('allVolTasksTitle')} ({minhas.length})
                          </h3>
                          {nonAiMinhas.length === 0 && minhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">{tr('noTasks')}</p>
                          ) : nonAiMinhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">{tr('allTasksInAiCards')}</p>
                          ) : (
                            <ul className="mt-3 divide-y divide-[#E6DDD6]/75 overflow-hidden rounded-xl border border-[#E6DDD6] text-xs">
                              {nonAiMinhas.map((tk) => {
                                const done = isTaskDone(tk);
                                return (
                                  <li
                                    key={String(tk.id)}
                                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                                  >
                                    <div>
                                      <b
                                        className={`font-medium text-[#1E2E2E] ${
                                          done ? 'line-through opacity-60' : ''
                                        }`}
                                      >
                                        {tk.titulo}
                                      </b>
                                      <div className="text-[#5A6E71] tabular-nums">
                                        {[tk.categoria, tk.data_limite || tk.data, tk.hora_inicio]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleTask(tk)}
                                      className={`h-7 cursor-pointer rounded-lg px-2.5 text-[11px] font-bold ${
                                        done
                                          ? 'border border-[#E6DDD6] bg-white text-[#1E2E2E]'
                                          : 'bg-[#fab80e] text-[#1E2E2E] hover:bg-[#e5a605]'
                                      }`}
                                    >
                                      {done ? tr('doneWord') : tr('markDoneBtn')}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div className="rounded-2xl border border-[#E6DDD6] bg-white/85 p-4">
                            <h3 className="text-sm font-semibold text-[#1E2E2E]">{tr('horNav')}</h3>
                            {conteudos.horarios_subtitle && (
                              <p className="mt-0.5 text-xs text-[#5A6E71]">
                                {conteudos.horarios_subtitle}
                              </p>
                            )}
                            {meusHor.length === 0 ? (
                              <p className="mt-2 text-xs text-[#5A6E71]">{tr('noHor')}</p>
                            ) : (
                              <ul className="mt-2 divide-y divide-[#E6DDD6]/75 text-xs">
                                {meusHor.map((h) => (
                                  <li key={String(h.id)} className="py-2 first:pt-0 last:pb-0">
                                    <b className="font-medium text-[#1E2E2E]">{h.titulo}</b>
                                    <div className="text-[#5A6E71] tabular-nums">
                                      {h.dia_semana ? trDay(h.dia_semana) : '—'} · {h.hora_inicio}{' '}
                                      - {h.hora_fim}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-2xl border border-[#31b9b0]/45 border-t-[3px] border-t-[#31b9b0] bg-white/85 p-4">
                            <h3 className="text-sm font-semibold text-[#1E2E2E]">
                              {tr('msgsVisibleTitle')} ({minhasMsgs.length})
                            </h3>
                            {minhasMsgs.length === 0 ? (
                              <p className="mt-2 text-xs text-[#5A6E71]">{tr('noMsg')}</p>
                            ) : (
                              <ul className="mt-2 max-h-60 divide-y divide-[#E6DDD6]/75 overflow-y-auto text-xs">
                                {minhasMsgs.map((m) => (
                                  <li key={String(m.id)} className="py-2.5 first:pt-0 last:pb-0">
                                    <div className="flex items-center justify-between gap-2 font-medium text-[#1E2E2E]">
                                      <span>{m.recipient_name || tr('groupWord')}</span>
                                      {m.created_at && (
                                        <span className="font-mono text-[10px] font-normal text-[#5A6E71]/70">
                                          {new Date(m.created_at).toLocaleString(localeCode)}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-[#5A6E71]">
                                      {m.message || m.content || ''}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        <WeeklyProgramme conteudos={conteudos} lang={lang} t={tVol} />

                        <div className="rounded-2xl border border-[#E6DDD6] bg-white/85 p-4">
                          <h3 className="text-sm font-semibold text-[#1E2E2E]">
                            {tr('generalContentsTitle')}
                          </h3>
                          <div className="mt-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-3 text-xs text-[#1E2E2E]">
                            <b className="block font-semibold text-[#1E2E2E]">
                              {conteudos.bienvenida || tr('welcomeFieldLabel')}
                            </b>
                            {conteudos.recomendacoes && (
                              <p className="mt-1 whitespace-pre-line">{conteudos.recomendacoes}</p>
                            )}
                            {conteudos.nota && (
                              <p className="mt-1 text-[#5A6E71]">{conteudos.nota}</p>
                            )}
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* TAB 10: BANCO HISTÓRICO PERMANENTE DE VOLUNTÁRIOS (EXCLUSIVO ADMIN) */}
          {abaAtual === 'historico' && (
            <div className="space-y-5">
              <div className="kmc-glass rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#006D79]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{tr('histOnlyBadge')}</span>
                    </div>
                    <h2 className="text-base font-semibold text-[#1E2E2E]">{tr('histTitle')}</h2>
                    <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('histDesc')}</p>
                  </div>
                  <span className="font-mono text-lg font-semibold text-[#1E2E2E] tabular-nums">
                    {volunteerHistory.length}
                  </span>
                </div>

                {historyActionStatus && (
                  <div
                    className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                      historyActionStatus.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {historyActionStatus.msg}
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder={tr('histSearchPh')}
                      className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 pl-8 pr-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        {
                          key: 'all' as const,
                          label: tr('histFilterAll'),
                          count: volunteerHistory.length,
                        },
                        {
                          key: 'ativo' as const,
                          label: tr('histFilterActive'),
                          count: volunteerHistory.filter((r) => r.status === 'ativo').length,
                        },
                        {
                          key: 'pendente' as const,
                          label: tr('histFilterPending'),
                          count: volunteerHistory.filter((r) => r.status === 'pendente').length,
                        },
                        {
                          key: 'concluido' as const,
                          label: tr('histFilterFinished'),
                          count: volunteerHistory.filter((r) => r.status === 'concluido').length,
                        },
                        {
                          key: 'removido' as const,
                          label: tr('histFilterRemoved'),
                          count: volunteerHistory.filter((r) => r.status === 'removido').length,
                        },
                      ] as const
                    ).map((f) => {
                      const active = historyStatusFilter === f.key;
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setHistoryStatusFilter(f.key)}
                          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#006D79] bg-[#006D79] text-white'
                              : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0]'
                          }`}
                        >
                          <span>{f.label}</span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              active ? 'text-[#FAB80E]' : 'text-[#5A6E71]'
                            }`}
                          >
                            {f.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {(() => {
                const q = normalizeText(historySearch);
                const list = volunteerHistory.filter((rec) => {
                  if (historyStatusFilter !== 'all' && rec.status !== historyStatusFilter) {
                    return false;
                  }
                  if (!q) return true;
                  return normalizeText(
                    `${rec.nome} ${rec.funcao || ''} ${rec.telefone || ''} ${rec.whatsapp || ''} ${
                      rec.email || ''
                    } ${rec.notas || ''}`
                  ).includes(q);
                });

                if (list.length === 0) {
                  return (
                    <div className="kmc-glass rounded-2xl p-8 text-center text-xs text-[#5A6E71]">
                      {tr('histEmpty')}
                    </div>
                  );
                }

                const getStatusMeta = (status: VolunteerHistoryStatus) =>
                  status === 'ativo'
                    ? {
                        label: tr('histFilterActive'),
                        cls: 'text-emerald-700',
                        pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                        dot: 'bg-emerald-500',
                      }
                    : status === 'pendente'
                    ? {
                        label: tr('histFilterPending'),
                        cls: 'text-[#B47800]',
                        pill: 'border-[#F3D17A] bg-[#FFF8E1] text-[#8A6200]',
                        dot: 'bg-[#FAB80E]',
                      }
                    : status === 'concluido'
                    ? {
                        label: tr('histFilterFinished'),
                        cls: 'text-[#006D79]',
                        pill: 'border-[#9ECBD0] bg-[#E6F3F5] text-[#00555E]',
                        dot: 'bg-[#006D79]',
                      }
                    : {
                        label: tr('histFilterRemoved'),
                        cls: 'text-red-700',
                        pill: 'border-red-200 bg-red-50 text-red-800',
                        dot: 'bg-red-500',
                      };

                const selectedRec = selectedHistoryId
                  ? list.find((rec) => rec.historyId === selectedHistoryId) || null
                  : null;

                const renderHistoryDossier = (rec: VolunteerHistoryRecord) => {
                  const cleanNotes = cleanVolunteerReadableNotes(rec.notas);
                  const hasGoogleAuth = Boolean(
                    rec.notas && String(rec.notas).includes('google_auth:1')
                  );
                  const statusMeta = getStatusMeta(rec.status);
                  const tel = rec.telefone || rec.whatsapp || '';
                  const waUrl = tel
                    ? buildWhatsAppUrl(
                        tel,
                        hasContactedWhatsApp(tel)
                          ? undefined
                          : `${tr('waHello')} ${rec.nome}!`,
                        waMode
                      )
                    : '';
                  const isArchived = rec.status === 'concluido' || rec.status === 'removido';
                  const tasksDone = rec.tasksCompletedCount ?? 0;
                  const tasksTotal = rec.tasksTotalCount ?? 0;
                  const tasksPct = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : 0;

                  return (
                    <div className="kmc-glass overflow-hidden rounded-2xl border border-[#9ECBD0]/80 shadow-md">
                      {/* Precision Command Header */}
                      <div className="relative border-b border-[#E6DDD6] bg-gradient-to-r from-[#002F35] via-[#00555E] to-[#006D79] px-5 py-4 text-white">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3.5">
                            {rec.fotoPerfil ? (
                              <img
                                src={rec.fotoPerfil}
                                alt={rec.nome}
                                referrerPolicy="no-referrer"
                                className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/25 bg-white object-cover shadow-sm"
                              />
                            ) : (
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-base font-bold text-white">
                                {initials(rec.nome)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate text-base font-bold tracking-tight text-white">
                                  {rec.nome}
                                </h3>
                                {hasGoogleAuth && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#F3D17A]">
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>{tr('histGoogleVerified')}</span>
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs text-white/80">
                                {trRole(rec.funcao)} ·{' '}
                                {rec.origem === 'auto_cadastro'
                                  ? tr('histOriginSelf')
                                  : tr('histOriginAdmin')}
                              </div>
                              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/12 px-2 py-0.5 text-[11px] font-semibold text-white">
                                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                                <span>{statusMeta.label}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedHistoryId(null)}
                            title={tr('histCloseDossier')}
                            aria-label={tr('histCloseDossier')}
                            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white/90 transition-colors hover:bg-white/20"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-4 p-5">
                        {/* Telemetry & Stay Metadata Grid */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div className="rounded-xl border border-[#E6DDD6]/90 bg-[#FAF6F0]/80 p-3 text-xs">
                            <div className="text-[11px] font-semibold text-[#5A6E71]">
                              {tr('histRegisteredLabel').replace(/:$/, '')} &amp;{' '}
                              {tr('histStayLabel').replace(/:$/, '')}
                            </div>
                            <div className="mt-1 font-semibold text-[#1E2E2E] tabular-nums">
                              {new Date(rec.registeredAt).toLocaleDateString(localeCode)}
                            </div>
                            <div className="mt-1 text-[11px] text-[#5A6E71] tabular-nums">
                              <span className="font-medium text-[#1E2E2E]">
                                {tr('histStayLabel')}
                              </span>{' '}
                              {rec.dataEntrada || '—'} → {rec.dataSaida || '—'}
                            </div>
                            {rec.archivedAt && (
                              <div className="mt-1 text-[11px] text-red-700/90 tabular-nums">
                                <span className="font-semibold">{tr('histArchivedLabel')}</span>{' '}
                                {new Date(rec.archivedAt).toLocaleDateString(localeCode)}
                                {rec.archivedReason ? ` (${rec.archivedReason})` : ''}
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl border border-[#E6DDD6]/90 bg-[#FAF6F0]/80 p-3 text-xs">
                            <div className="text-[11px] font-semibold text-[#5A6E71]">
                              WhatsApp &amp; E-mail
                            </div>
                            <div className="mt-1 break-all font-semibold text-[#1E2E2E]">
                              {tel || '—'}
                            </div>
                            <div className="mt-1 break-all text-[11px] text-[#5A6E71]">
                              {rec.email || '—'}
                            </div>
                          </div>
                        </div>

                        {cleanNotes && (
                          <div className="rounded-xl border border-[#E6DDD6]/90 bg-white/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#5A6E71]">
                            {cleanNotes}
                          </div>
                        )}

                        {tasksTotal > 0 && (
                          <div className="rounded-xl border border-[#E6DDD6]/90 bg-white/90 p-3.5 text-xs">
                            <div className="flex items-center justify-between gap-2 font-semibold text-[#1E2E2E]">
                              <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#006D79]" />
                                {tr('histTasksSummary')}
                              </span>
                              <span className="font-mono text-xs font-bold text-[#006D79] tabular-nums">
                                {tasksDone}/{tasksTotal} ({tasksPct}%)
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E6DDD6]">
                              <div
                                className="h-full rounded-full bg-[#006D79] transition-all"
                                style={{ width: `${tasksPct}%` }}
                              />
                            </div>
                            {rec.tasksSnapshot && rec.tasksSnapshot.length > 0 && (
                              <ul className="mt-2.5 max-h-36 space-y-1 overflow-y-auto pr-1 text-[11px] text-[#5A6E71]">
                                {rec.tasksSnapshot.map((line, i) => (
                                  <li
                                    key={i}
                                    className="truncate rounded-lg border border-[#E6DDD6]/60 bg-[#FAF6F0]/60 px-2.5 py-1"
                                  >
                                    {line}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {(rec.fotoPerfil || rec.fotoDocumento) && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-[#5A6E71]">
                              {tr('histDocsLabel')}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {rec.fotoPerfil && (
                                <a
                                  href={rec.fotoPerfil}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                                >
                                  <img
                                    src={rec.fotoPerfil}
                                    alt={tr('histProfilePhoto')}
                                    referrerPolicy="no-referrer"
                                    className="h-7 w-7 rounded-lg object-cover"
                                  />
                                  <span>{tr('histProfilePhoto')}</span>
                                </a>
                              )}
                              {rec.fotoDocumento && (
                                <a
                                  href={rec.fotoDocumento}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                                >
                                  <img
                                    src={rec.fotoDocumento}
                                    alt={tr('histDocPhoto')}
                                    referrerPolicy="no-referrer"
                                    className="h-7 w-10 rounded-lg object-cover"
                                  />
                                  <span>{tr('histDocPhoto')}</span>
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                        {(waUrl || isArchived) && (
                          <div className="flex flex-wrap gap-2 border-t border-[#E6DDD6]/80 pt-3">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target={getWhatsAppLinkTarget(waUrl)}
                                rel="noopener noreferrer"
                                onClick={() => {
                                  markWhatsAppContacted(tel);
                                  setWaTick((n) => n + 1);
                                }}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 text-xs font-semibold text-[#1E2E2E] transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                            {isArchived && (
                              <button
                                type="button"
                                disabled={reactivatingHistoryId === rec.historyId}
                                onClick={() => void handleReactivateFromHistory(rec)}
                                className="kmc-btn-primary inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>{tr('reactivateBtn')}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                };

                return (
                  <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
                    {/* Left Column: Compact Name Directory (only opens the selected volunteer card) */}
                    <div className="space-y-2 lg:col-span-5">
                      {list.map((rec) => {
                        const isSelected = selectedRec?.historyId === rec.historyId;
                        const statusMeta = getStatusMeta(rec.status);
                        const tasksTotal = rec.tasksTotalCount ?? 0;
                        const tasksDone = rec.tasksCompletedCount ?? 0;

                        return (
                          <div key={rec.historyId} className="space-y-2">
                            <button
                              type="button"
                              aria-expanded={isSelected}
                              onClick={() =>
                                setSelectedHistoryId((prev) =>
                                  prev === rec.historyId ? null : rec.historyId
                                )
                              }
                              className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                                isSelected
                                  ? 'border-[#006D79] bg-[#E6F3F5]/85 shadow-sm ring-2 ring-[#006D79]/15'
                                  : 'kmc-glass border-[#E6DDD6]/90 hover:border-[#9ECBD0] hover:bg-white'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                {rec.fotoPerfil ? (
                                  <img
                                    src={rec.fotoPerfil}
                                    alt={rec.nome}
                                    referrerPolicy="no-referrer"
                                    className="h-10 w-10 shrink-0 rounded-xl border border-[#E6DDD6] object-cover"
                                  />
                                ) : (
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] text-xs font-bold text-[#006D79]">
                                    {initials(rec.nome)}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-semibold text-[#1E2E2E]">
                                    {rec.nome}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5A6E71]">
                                    <span className={`inline-flex items-center gap-1 font-medium ${statusMeta.cls}`}>
                                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                                      <span>{statusMeta.label}</span>
                                    </span>
                                    <span>·</span>
                                    <span className="truncate">{trRole(rec.funcao)}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                {tasksTotal > 0 && (
                                  <span className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#5A6E71] tabular-nums">
                                    {tasksDone}/{tasksTotal}
                                  </span>
                                )}
                                <ChevronRight
                                  className={`h-4 w-4 transition-transform ${
                                    isSelected
                                      ? 'rotate-90 text-[#006D79] lg:rotate-0'
                                      : 'text-[#5A6E71]'
                                  }`}
                                />
                              </div>
                            </button>

                            {/* Mobile Inline Individual Card (only rendered for the 1 selected volunteer) */}
                            {isSelected && (
                              <div className="lg:hidden">{renderHistoryDossier(rec)}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Sticky Individual Dossier Panel (only opens when a name is selected) */}
                    <div className="hidden lg:sticky lg:top-20 lg:col-span-7 lg:block">
                      {selectedRec ? (
                        renderHistoryDossier(selectedRec)
                      ) : (
                        <div className="kmc-glass flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#9ECBD0] p-8 text-center">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#9ECBD0] bg-[#E6F3F5] text-[#006D79]">
                            <Users className="h-5 w-5" />
                          </div>
                          <p className="mt-3 max-w-xs text-sm font-semibold text-[#1E2E2E]">
                            {tr('histSelectPrompt')}
                          </p>
                          <p className="mt-1 text-xs text-[#5A6E71]">
                            {tr('histOpenHint')} · {list.length}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E6DDD6] bg-white/88 px-1 py-1.5 backdrop-blur-xl lg:hidden pb-safe">
        {(
          [
            { tab: 'admin' as AdminTab, label: tr('mobPanel'), Icon: LayoutGrid },
            { tab: 'voluntarios' as AdminTab, label: tr('mobVols'), Icon: Users },
            { tab: 'atividades' as AdminTab, label: tr('mobTasks'), Icon: ClipboardCheck },
            { tab: 'horarios' as AdminTab, label: tr('mobHor'), Icon: Clock },
          ] as const
        ).map((b) => {
          const Icon = b.Icon;
          const active = abaAtual === b.tab;
          const isTasks = b.tab === 'atividades';
          return (
            <button
              key={b.tab}
              type="button"
              onClick={() => menuGo(b.tab)}
              className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10.5px] font-medium transition-colors ${
                active
                  ? isTasks
                    ? 'bg-[#fab80e]/18 font-bold text-[#8A6100]'
                    : 'bg-[#E6F3F5] font-semibold text-[#006D79]'
                  : 'text-[#5A6E71]'
              }`}
            >
              <Icon className={`h-4 w-4 ${isTasks && active ? 'text-[#D99B00]' : ''}`} />
              <span>{b.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10.5px] font-medium text-[#5A6E71]"
        >
          <Menu className="h-4 w-4" />
          <span>{tr('mobMore')}</span>
        </button>
      </nav>

      <VolunteerQrModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        lang={lang}
        volunteers={volunteers}
        initialVolunteerId={qrInitialVolId}
      />

      <CustomSoundModal
        open={adminSoundModalOpen}
        onClose={() => setAdminSoundModalOpen(false)}
        scope="admin"
        lang={lang}
        globalSoundRaw={conteudos.custom_message_sound}
        onSaved={onReload}
      />

      <VolunteerApprovalModal
        open={Boolean(approvalReviewVolId)}
        volunteer={
          approvalReviewVolId
            ? pendingVolunteers.find((item) => String(item.id) === String(approvalReviewVolId)) ||
              volunteers.find((item) => String(item.id) === String(approvalReviewVolId)) ||
              null
            : null
        }
        pendingList={pendingVolunteers}
        historyRecords={volunteerHistory}
        roleOptions={FUNCAO_OPTIONS}
        lang={lang}
        waMode={waMode}
        onSelectVolunteer={(nextVol) => setApprovalReviewVolId(String(nextVol.id))}
        onClose={() => setApprovalReviewVolId(null)}
        onApprove={handleApproveVolunteer}
        onReject={async (targetVol) => {
          await execDelete('voluntarios', targetVol.id);
          const remaining = pendingVolunteers.filter(
            (item) => String(item.id) !== String(targetVol.id)
          );
          setApprovalReviewVolId(remaining[0] ? String(remaining[0].id) : null);
        }}
        onWaContacted={() => setWaTick((n) => n + 1)}
      />

      <AdminPasswordModal
        open={adminPasswordModalOpen}
        lang={lang}
        mode={adminAuthMode}
        onClose={() => setAdminPasswordModalOpen(false)}
      />
    </div>
  );
};
