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
  parseVolunteerHistory,
  reactivateVolunteerFromHistory,
  recordVolunteerHistory,
  syncVolunteersToHistory,
} from '../services/volunteerHistory';
import { playBellChime, unlockAudioContext } from '../utils/soundAlert';
import { lsGet, lsSet } from '../utils/storage';
import {
  horarioBelongsToVolunteer,
  messageBelongsToVolunteer,
  normalizeText,
  taskBelongsToVolunteer,
} from '../utils/volunteerScope';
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
import { AdminAiTab } from './admin/AdminAiTab';
import { AdminProgramaTab } from './admin/AdminProgramaTab';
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

function extrairFoto(notas?: string | null, chave?: string): string {
  if (!notas || !chave) return '';
  for (const p of String(notas).split('|')) {
    const s = p.trim();
    if (s.startsWith(`${chave}:`)) return s.slice(chave.length + 1).trim();
  }
  return '';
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
  onSetLang,
  onReload,
  onSwitchToVolunteerApp,
  onSwitchToPortal,
}) => {
  const [copiedVolLink, setCopiedVolLink] = useState(false);
  const [showManualVolLink, setShowManualVolLink] = useState(false);
  const [customWaPhone, setCustomWaPhone] = useState('');
  const [waMode, setWaMode] = useState<WhatsAppOpenMode>(() => getWhatsAppOpenMode());
  const [waTick, setWaTick] = useState(0);

  const tr = (key: string) => ADMIN_TRAD[lang]?.[key] || ADMIN_TRAD.pt[key] || key;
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
  const [liveBanner, setLiveBanner] = useState<{ title: string; desc: string } | null>(
    null
  );
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Live change detection refs
  const knownDoneIdsRef = useRef<Set<string> | null>(null);
  const knownPendVolIdsRef = useRef<Set<string> | null>(null);
  const knownVolNoteIdsRef = useRef<Set<string> | null>(null);
  const [todayOnlyPending, setTodayOnlyPending] = useState(true);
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
        if (soundOnRef.current) void playBellChime();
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
        setLiveBanner({
          title: tr('liveNewPending'),
          desc: newlyPend[0].nome || newlyPend[0].name || tr('volunteerRoleDefault'),
        });
        if (soundOnRef.current) void playBellChime();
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
        if (soundOnRef.current) void playBellChime();
      }
    }
  }, [tasks, volunteers, messages, lang]);

  const handleToggleSound = () => {
    unlockAudioContext();
    const next = !soundOn;
    setSoundOn(next);
    lsSet('kmc_admin_sound', String(next));
    if (next) void playBellChime();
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
  const [cCorRapido, setCCorRapido] = useState('#3E7480');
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
  const [cCor, setCCor] = useState('#3E7480');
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
  const [confirmFinishVolKey, setConfirmFinishVolKey] = useState<string | null>(null);
  const [reactivatingHistoryId, setReactivatingHistoryId] = useState<string | null>(null);
  const [historyActionStatus, setHistoryActionStatus] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  const volunteerHistory = useMemo<VolunteerHistoryRecord[]>(
    () => parseVolunteerHistory(conteudos.voluntarios_historico_admin),
    [conteudos.voluntarios_historico_admin]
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

  const lastHistorySyncSigRef = useRef<string>('');
  useEffect(() => {
    if (volunteers.length === 0) return;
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
    void syncVolunteersToHistory(
      volunteers,
      tasks,
      conteudos.voluntarios_historico_admin ?? ''
    )
      .then((res) => {
        if (active && res.changed) {
          void onReload();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [
    volunteers,
    tasks,
    conteudos.voluntarios_historico_admin,
    volunteerHistory.length,
    onReload,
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
  const handleApproveVolunteer = async (v: Volunteer) => {
    try {
      const notas = (v.notas || '').replace('PENDENTE_APROVACAO', 'APROVADO');
      await patchSeguro('voluntarios', v.id, {
        ativo: true,
        aprovado: true,
        status_aprovacao: 'aprovado',
        notas,
      });

      void recordVolunteerHistory(
        {
          ...v,
          ativo: true,
          aprovado: true,
          status_aprovacao: 'aprovado',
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
        const url = await uploadFoto(vFoto, false);
        notasFinal = `${notasFinal ? `${notasFinal} | ` : ''}foto:${url}`;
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

  const handleRenewVolunteer = async (v: Volunteer) => {
    const base = v.data_saida ? new Date(`${v.data_saida}T00:00:00`) : new Date();
    base.setDate(base.getDate() + 30);
    const nova = base.toISOString().slice(0, 10);
    try {
      await patchSeguro('voluntarios', v.id, { data_saida: nova });
      void recordVolunteerHistory(
        { ...v, data_saida: nova },
        { status: isPendenteVol(v) ? 'pendente' : 'ativo', tasks }
      ).catch(() => {});
      setVolStatus({ ok: true, msg: `${tr('okRenewedUntil')} ${nova}` });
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
          const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
            'configuracoes'
          ).catch(() => []);
          const row = cfg.find((r) => r.chave === 'ai_plannings');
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
    <div className="flex min-h-dvh bg-[#F6F5F3] text-[#1E2E2E]">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] shrink-0 flex-col bg-gradient-to-b from-[#528E9B] to-[#3E7480] px-3.5 py-5 text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-white/15 pb-3.5 text-center">
          <img
            src={KMC_LOGO_PATH}
            alt="Budisme Kadampa NKT-IKBU Barcelona"
            referrerPolicy="no-referrer"
            className="mx-auto h-24 w-24 rounded-2xl bg-[#F6F6F6] object-contain p-1.5 shadow-md"
          />
          <p className="mt-2 text-[10px] font-bold tracking-[2px] text-white/85 uppercase">
            NKT-IKBU
          </p>
          <h3 className="text-sm font-bold tracking-[1.5px] uppercase">BARCELONA</h3>
        </div>

        <nav className="mt-3 flex-1 space-y-1 overflow-y-auto pr-0.5">
          {navItems.map((item) => {
            const active = abaAtual === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => menuGo(item.tab)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#FAB80E] text-[#1E2E2E]'
                    : 'text-white/90 hover:bg-white/12'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${
                      active ? 'bg-[#1E2E2E] text-white' : 'bg-white/20 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-3 space-y-2 border-t border-white/15 pt-3">
          <button
            type="button"
            onClick={() => void handleCopyVolLink()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-white/20"
          >
            {copiedVolLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#FAB80E]" />
                <span>{tr('linkCopied')}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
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
              className="w-full rounded-lg border border-white/25 bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#1E2E2E]"
            />
          )}
          <a
            href={waSidebarVolLinkUrl}
            target={getWhatsAppLinkTarget(waSidebarVolLinkUrl)}
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/20 px-3 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-500/30"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{tr('sendVolLinkWa')}</span>
          </a>
          <button
            type="button"
            onClick={onSwitchToVolunteerApp}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tr('volAppBtn')}</span>
          </button>
          {onSwitchToPortal && (
            <button
              type="button"
              onClick={onSwitchToPortal}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/15 px-3 py-1.5 text-[11px] font-bold text-white/90 transition-colors hover:bg-black/25"
            >
              <Home className="h-3.5 w-3.5" />
              <span>{tr('portalHome')}</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 px-1 pt-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAB80E] text-sm font-extrabold text-[#1E2E2E]">
              A
            </div>
            <div>
              <b className="block text-xs">KMC Barcelona</b>
              <small className="text-[11px] text-white/80">{tr('adminRealtime')}</small>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DDD6] bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#3E7480] px-3 py-2 text-xs font-bold text-white lg:hidden"
            >
              <Menu className="h-4 w-4" />
              <span>{tr('menuBtn')}</span>
            </button>
            <img
              src={KMC_LOGO_PATH}
              alt="KMC Barcelona"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-xl border border-[#E6DDD6] bg-[#F6F6F6] object-contain p-0.5"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-[#3E7480] sm:text-xl">
                  {navItems.find((i) => i.tab === abaAtual)?.label || tr('adminTab')}
                </h1>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5A6E71]">
                <span>
                  {new Date().toLocaleDateString(localeCode, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    syncError
                      ? 'bg-red-50 text-red-800'
                      : 'bg-[#EAF2F4] text-[#3E7480]'
                  }`}
                >
                  {syncError
                    ? tr('connError')
                    : `${tr('realtimeLabel')} (${lastSyncTime || '...'})`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => handleGlobalSearch(e.target.value)}
              placeholder={tr('searchPh')}
              className="w-44 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-1.5 text-xs text-[#1E2E2E] sm:w-52"
            />

            <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#E6DDD6] bg-white p-0.5">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  title={opt.name}
                  onClick={() => onSetLang(opt.code)}
                  className={`flex h-8 min-w-[32px] cursor-pointer items-center justify-center rounded-lg px-1.5 ${
                    lang === opt.code ? 'bg-[#3E7480]' : 'hover:bg-[#F6F5F3]'
                  }`}
                >
                  <FlagIcon code={opt.code} />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                soundOn
                  ? 'border-[#3E7480]/30 bg-[#EAF2F4] text-[#3E7480]'
                  : 'border-[#E6DDD6] bg-white text-[#5A6E71]'
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {soundOn ? tr('soundOn') : tr('soundOff')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void onReload()}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2E2E] hover:bg-[#FFFBF2]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#3E7480]" />
              <span className="hidden sm:inline">{tr('refreshBtn')}</span>
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Quick Switcher (hidden on desktop where sidebar is permanently visible) */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[#E6DDD6] bg-white px-4 py-2 sm:px-6 lg:hidden">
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
            ] as const
          ).map((p) => {
            const active = abaAtual === p.tab;
            return (
              <button
                key={p.tab}
                type="button"
                onClick={() => menuGo(p.tab)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#3E7480] bg-[#3E7480] text-white'
                    : 'border-[#E6DDD6] bg-[#FFFBF2] text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]'
                }`}
              >
                <span>{p.label}</span>
                {'count' in p && p.count !== undefined && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-black/8 text-[#1E2E2E]'
                    }`}
                  >
                    {p.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 sm:px-6 lg:pb-10">
          {/* Live Toast Banner */}
          {liveBanner && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#FAB80E] bg-[#FFFBF2] px-4 py-3">
              <div>
                <b className="block text-sm text-[#1E2E2E]">{liveBanner.title}</b>
                <span className="text-xs text-[#5A6E71]">{liveBanner.desc}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    menuGo('atividades');
                    setLiveBanner(null);
                  }}
                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                >
                  {tr('viewTasksBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setLiveBanner(null)}
                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2E2E]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: PAINEL GERAL */}
          {abaAtual === 'admin' && (
            <div className="space-y-5">
              {/* 4 Unified Stats */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('volStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#3E7480] tabular-nums">
                    {activeVolunteers.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {pendingVolunteers.length
                      ? `${pendingVolunteers.length} ${tr('pendingApprovalSuffix')}`
                      : tr('allApproved')}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('hoursStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#3E7480] tabular-nums">
                    {doneTasks.length * 3}h
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {doneTasks.length} {tr('tasksX3h')}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('pendStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#B37E00] tabular-nums">
                    {openTasks.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {tasks.length} {tr('totalTasksSuffix')}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('doneStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#1E6B3A] tabular-nums">
                    {doneTasks.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {donePercent}
                    {tr('donePctSuffix')}
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#ECEAE6]">
                    <div
                      className="h-full bg-gradient-to-r from-[#3E7480] to-[#FAB80E] transition-all"
                      style={{ width: `${donePercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Compact Quick Actions Strip */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E6DDD6] bg-white p-3">
                <button
                  type="button"
                  onClick={() => {
                    menuGo('atividades');
                    setTaskSubtab('ia');
                  }}
                  className="min-h-[38px] cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-xs font-bold text-white hover:bg-[#325f69]"
                >
                  {tr('createWithAi')}
                </button>
                <button
                  type="button"
                  onClick={openNewTask}
                  className="min-h-[38px] cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:bg-[#e5a80b]"
                >
                  {tr('newTaskBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('voluntarios')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  {tr('volNav')}
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('horarios')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  {tr('horNav')}
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('tarefas-semanais')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  {tr('progSemNav')}
                </button>
              </div>

              {/* Radar de Chegadas e Saídas */}
              {(arrivalDepartureRadar.arriving.length > 0 ||
                arrivalDepartureRadar.leaving.length > 0) && (
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4">
                  <h2 className="text-sm font-bold text-[#3E7480]">{tr('radarTitle')}</h2>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {arrivalDepartureRadar.arriving.map((v) => {
                      const d = diasRestantes(v.data_entrada);
                      const waUrl = buildVolunteerWaLink(v);
                      return (
                        <div
                          key={`arr-${v.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs"
                        >
                          <div>
                            <b className="text-[#1E2E2E]">{v.nome || v.name}</b>
                            <div className="text-emerald-900">
                              {d === 0
                                ? tr('arrivesToday')
                                : d === 1
                                ? tr('arrivesTomorrow')
                                : `${tr('arrivalLabel')} ${v.data_entrada}`}
                            </div>
                          </div>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-bold text-emerald-900"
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
                      return (
                        <div
                          key={`lv-${v.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-xs"
                        >
                          <div>
                            <b className="text-[#1E2E2E]">{v.nome || v.name}</b>
                            <div className="text-amber-900">
                              {d !== null && d < 0
                                ? `${tr('exitExpired')} (${v.data_saida})`
                                : d === 0
                                ? tr('leavesToday')
                                : `${tr('leavesInDaysPrefix')} ${d} ${tr('leavesInDaysMid')} (${v.data_saida})`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRenewVolunteer(v)}
                              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-[#1E2E2E]"
                            >
                              {tr('plus30Days')}
                            </button>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900"
                              >
                                WhatsApp
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Avisos / Notas enviadas pelos Voluntários */}
              {volFeedbackMessages.length > 0 && (
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#31B9B0] bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#3E7480]">
                      {tr('volNotesTitle')} ({volFeedbackMessages.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('mensagens')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1 text-xs font-bold"
                    >
                      {tr('viewInMessages')}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {volFeedbackMessages.slice(0, 4).map((m) => {
                      const senderVol = activeVolunteers.find(
                        (v) =>
                          (m.volunteer_id != null && String(v.id) === String(m.volunteer_id)) ||
                          normalizeText(v.nome || v.name) === normalizeText(m.recipient_name)
                      );
                      const senderTel = senderVol?.telefone || senderVol?.whatsapp || '';
                      const waReply = senderVol && senderTel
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
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9E6EA] bg-[#F7FAFB] p-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <b className="text-[#1E2E2E]">
                              {m.recipient_name || tr('volunteerRoleDefault')}
                            </b>
                            {m.created_at && (
                              <span className="ml-1.5 text-[11px] text-[#5A6E71]">
                                · {new Date(m.created_at).toLocaleString(localeCode)}
                              </span>
                            )}
                            <p className="mt-0.5 text-[#384B4E]">{m.message || m.content}</p>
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
                                className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                              >
                                {tr('replyBtn')}
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void execDelete('mensagens', m.id)}
                              className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2E2E]"
                            >
                              {tr('resolveBtn')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Resumo de Hoje — Por Voluntário */}
              {todaySummary.length > 0 && (
                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#3E7480]">
                        {tr('todaySummaryTitle')}
                      </h2>
                      <p className="text-xs text-[#5A6E71]">{tr('todaySummaryDesc')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTodayOnlyPending((prev) => !prev)}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                    >
                      {todayOnlyPending ? tr('showAllToday') : tr('onlyPendingToday')}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {todaySummary
                      .filter((row) => (todayOnlyPending ? row.pendingToday.length > 0 : true))
                      .map(({ volunteer, todayTasks, pendingToday, doneToday }) => {
                        const nome = volunteer.nome || volunteer.name || '—';
                        const waUrl = buildVolunteerWaLink(volunteer, todayTasks);
                        return (
                          <div
                            key={`ts-${volunteer.id}`}
                            className="flex flex-col justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3 text-xs"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <b className="text-sm text-[#1E2E2E]">{nome}</b>
                                <span className="font-mono font-bold text-[#3E7480] tabular-nums">
                                  {doneToday.length}/{todayTasks.length} {tr('doneCountWord')}
                                </span>
                              </div>
                              {pendingToday.length > 0 ? (
                                <ul className="mt-1.5 space-y-0.5 text-[#384B4E]">
                                  {pendingToday.slice(0, 4).map((tk) => (
                                    <li key={String(tk.id)}>
                                      • {tk.hora_inicio ? `${tk.hora_inicio} ` : ''}
                                      {tk.titulo}
                                    </li>
                                  ))}
                                  {pendingToday.length > 4 && (
                                    <li className="text-[#5A6E71]">
                                      +{pendingToday.length - 4} {tr('tasksProgressWord')}...
                                    </li>
                                  )}
                                </ul>
                              ) : (
                                <p className="mt-1 font-semibold text-emerald-800">
                                  {tr('allDoneToday')}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                                >
                                  {tr('sendWhatsappBtn')}
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setVolPanelId(String(volunteer.id));
                                  menuGo('volpanel');
                                }}
                                className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 font-bold text-[#3E7480]"
                              >
                                {tr('viewPanelBtn')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Pending Approvals */}
              {pendingVolunteers.length > 0 && (
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#3E7480]">
                      {tr('pendingSignupsTitle')} ({pendingVolunteers.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('voluntarios')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      {tr('manageInVols')}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {pendingVolunteers.slice(0, 5).map((v) => (
                      <div
                        key={String(v.id)}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3"
                      >
                        <div>
                          <b className="text-sm">⏳ {v.nome || v.name || '—'}</b>
                          <div className="text-xs text-[#5A6E71]">
                            {trRole(v.funcao)}
                            {v.telefone ? ` • ${v.telefone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleApproveVolunteer(v)}
                          className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800"
                        >
                          {tr('approveBtn')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Concluídas Recentemente & Aguardando Conclusão */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#3E7480]">
                      {tr('recentDoneTitle')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('atividades')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      {tr('viewAllArrow')}
                    </button>
                  </div>
                  {doneTasks.length === 0 ? (
                    <p className="text-xs text-[#5A6E71]">{tr('noDoneYet')}</p>
                  ) : (
                    <div className="space-y-2">
                      {doneTasks.slice(0, 6).map((x) => {
                        const vis = getTaskVisual(x.titulo, x.categoria);
                        return (
                          <div
                            key={String(x.id)}
                            className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-[#F4FAF6] p-3"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                                style={{
                                  backgroundColor: vis.bg,
                                  borderColor: vis.border,
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <div className="min-w-0">
                                <span className="block text-[10px] font-extrabold text-[#3E7480] uppercase">
                                  {vis.label}
                                </span>
                                <b className="block text-sm">{x.titulo}</b>
                                <span className="text-xs text-[#5A6E71]">
                                  👤 {x.responsavel || tr('allFilterWord')}
                                  {x.updated_at
                                    ? ` • ${new Date(x.updated_at).toLocaleDateString(localeCode)}`
                                    : ''}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(x)}
                              className="shrink-0 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                            >
                              {tr('reopenBtn')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#3E7480]">
                      {tr('awaitingDoneTitle')}
                    </h2>
                    <button
                      type="button"
                      onClick={openNewTask}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      {tr('newTaskBtn')}
                    </button>
                  </div>
                  {openTasks.length === 0 ? (
                    <p className="text-xs text-[#5A6E71]">{tr('allTasksDoneMsg')}</p>
                  ) : (
                    <div className="space-y-2">
                      {openTasks.slice(0, 6).map((x) => {
                        const vis = getTaskVisual(x.titulo, x.categoria);
                        return (
                          <div
                            key={String(x.id)}
                            className="flex items-start justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                                style={{
                                  backgroundColor: vis.bg,
                                  borderColor: vis.border,
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <div className="min-w-0">
                                <span className="block text-[10px] font-extrabold text-[#3E7480] uppercase">
                                  {vis.label}
                                </span>
                                <b className="block text-sm">{x.titulo}</b>
                                <span className="text-xs text-[#5A6E71]">
                                  👤 {x.responsavel || tr('allFilterWord')}
                                  {x.data_limite || x.data
                                    ? ` • 📅 ${x.data_limite || x.data}`
                                    : ''}
                                  {x.hora_inicio ? ` • 🕒 ${x.hora_inicio}` : ''}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(x)}
                              className="shrink-0 cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800"
                            >
                              {tr('completeBtn')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VOLUNTÁRIOS */}
          {abaAtual === 'voluntarios' && (
            <div className="space-y-4">
              {pendingVolunteers.length > 0 && (
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4 sm:p-5">
                  <h2 className="text-base font-bold text-[#3E7480]">
                    {tr('pendingRegTitle')} ({pendingVolunteers.length})
                  </h2>
                  <p className="mt-1 text-xs text-[#5A6E71]">{tr('pendingRegDesc')}</p>
                  <div className="mt-3 space-y-2.5">
                    {pendingVolunteers.map((v) => {
                      const nome = v.nome || v.name || '—';
                      const tel = v.telefone || v.whatsapp || '';
                      const fotoPerfil =
                        extrairFoto(v.notas, 'foto_perfil') || extrairFoto(v.notas, 'foto');
                      const fotoDoc =
                        extrairFoto(v.notas, 'foto_documento') ||
                        extrairFoto(v.notas, 'documento');
                      const delKey = `vol-${v.id}`;
                      return (
                        <div
                          key={String(v.id)}
                          className="rounded-xl border border-[#FAB80E] bg-[#FFFBF2] p-3.5"
                        >
                          <b className="text-sm">⏳ {nome}</b>
                          <div className="mt-1 text-xs text-[#5A6E71]">
                            {tel}
                            {v.email ? ` • ${v.email}` : ''}
                          </div>
                          <div className="text-xs text-[#5A6E71]">
                            {tr('entryPrefix')} {v.data_entrada || '—'} • {tr('roleLabel')}{' '}
                            {trRole(v.funcao)}
                          </div>
                          {(fotoPerfil || fotoDoc) && (
                            <div className="mt-2 flex flex-wrap gap-2.5">
                              {fotoPerfil && (
                                <img
                                  src={fotoPerfil}
                                  alt={nome}
                                  className="h-20 w-20 rounded-xl border border-[#E6DDD6] object-cover"
                                />
                              )}
                              {fotoDoc && (
                                <img
                                  src={fotoDoc}
                                  alt={nome}
                                  className="h-20 w-32 rounded-xl border border-[#E6DDD6] object-cover"
                                />
                              )}
                            </div>
                          )}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleApproveVolunteer(v)}
                              className="cursor-pointer rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800"
                            >
                              {tr('approveAccessBtn')}
                            </button>
                            {confirmDeleteKey === delKey ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void execDelete('voluntarios', v.id)}
                                  className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                                >
                                  {tr('confirmReject')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                >
                                  {tr('cancelBtn')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                              >
                                {tr('rejectBtn')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                {/* Volunteer List */}
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5 lg:col-span-7">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#3E7480]">{tr('volsListTitle')}</h2>
                      <span className="rounded-lg bg-[#EAF2F4] px-2.5 py-0.5 text-xs font-extrabold text-[#3E7480]">
                        {filteredVolunteers.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => menuGo('historico')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#BBD6DC] bg-[#EAF2F4] px-3 py-1.5 text-xs font-bold text-[#3E7480] hover:bg-[#dce9ec]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>{tr('histShortcutBtn')} ({volunteerHistory.length})</span>
                    </button>
                  </div>
                  {volStatus && (
                    <div
                      className={`mb-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                        volStatus.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      {volStatus.msg}
                    </div>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={searchVol}
                      onChange={(e) => setSearchVol(e.target.value)}
                      placeholder={tr('searchVolPh')}
                      className="min-w-0 flex-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                    <div
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-1 text-[11px] font-bold"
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
                        className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${
                          waMode === 'web'
                            ? 'bg-[#3E7480] text-white'
                            : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        WhatsApp Web
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeWaMode('app')}
                        className={`cursor-pointer rounded-lg px-2 py-1 transition-colors ${
                          waMode === 'app'
                            ? 'bg-[#16A34A] text-white'
                            : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                        }`}
                      >
                        App WhatsApp
                      </button>
                    </div>
                  </div>

                  {filteredVolunteers.length === 0 ? (
                    <p className="mt-3 text-xs text-[#5A6E71]">{tr('noVol')}</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {filteredVolunteers.map((v) => {
                        const nome = v.nome || v.name || '—';
                        const minhas = tasks.filter((t) =>
                          taskBelongsToVolunteer(t, v, String(v.id))
                        );
                        const feitas = minhas.filter(isTaskDone).length;
                        const perc = minhas.length
                          ? Math.round((feitas / minhas.length) * 100)
                          : 0;
                        const dias = diasRestantes(v.data_saida);
                        const tel = v.telefone || v.whatsapp || '';
                        const wa = buildVolunteerWaLink(v, minhas);
                        const delKey = `vol-${v.id}`;
                        const finishKey = `fin-${v.id}`;

                        return (
                          <div
                            key={String(v.id)}
                            className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3.5"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3E7480] text-sm font-extrabold text-white">
                                {initials(nome)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <b className="text-sm">{nome}</b>
                                <div className="text-xs text-[#5A6E71]">
                                  {trRole(v.funcao)}
                                  {tel ? ` • ${tel}` : ''}
                                  {v.email ? ` • ${v.email}` : ''}
                                </div>
                                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#ECEAE6]">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#3E7480] to-[#FAB80E]"
                                    style={{ width: `${perc}%` }}
                                  />
                                </div>
                                <div className="mt-1 text-xs text-[#5A6E71]">
                                  {feitas}/{minhas.length} {tr('tasksProgressWord')} ({perc}%)
                                  {dias !== null ? ` • ⏳ ${dias} ${tr('daysLeftSuffix')}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-1.5">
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
                                  className="rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                                >
                                  💬 WhatsApp
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => startEditVolunteer(v)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                {tr('editBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRenewVolunteer(v)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                🔄 {tr('plus30Days')}
                              </button>
                              {confirmFinishVolKey === finishKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleFinishVolunteerStay(v)}
                                    className="cursor-pointer rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900"
                                  >
                                    {tr('confirmFinishStay')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmFinishVolKey(null)}
                                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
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
                                  className="cursor-pointer rounded-xl border border-[#BBD6DC] bg-[#EAF2F4] px-2.5 py-1.5 text-xs font-bold text-[#3E7480] hover:bg-[#dce9ec]"
                                >
                                  {tr('finishStayBtn')}
                                </button>
                              )}
                              {confirmDeleteKey === delKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void execDelete('voluntarios', v.id)}
                                    className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800"
                                  >
                                    {tr('confirmDeleteBtn')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                                  >
                                    {tr('cancelBtn')}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmFinishVolKey(null);
                                    setConfirmDeleteKey(delKey);
                                  }}
                                  className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800"
                                >
                                  🗑️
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
                  className="rounded-2xl border border-[#E6DDD6] bg-white p-4 sm:p-5 lg:col-span-5"
                >
                  <h2 className="text-base font-bold text-[#3E7480]">
                    {editVolId != null ? tr('editVolTitle') : tr('newVolTitle')}
                  </h2>

                  <label className="mt-3 mb-1 block text-xs font-bold">{tr('nameLabel')}</label>
                  <input
                    type="text"
                    value={vNome}
                    onChange={(e) => setVNome(e.target.value)}
                    placeholder={tr('namePh')}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />

                  <label className="mt-3 mb-1 block text-xs font-bold">{tr('roleReqLabel')}</label>
                  <select
                    value={vFuncao}
                    onChange={(e) => setVFuncao(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  >
                    {FUNCAO_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {trRole(f)}
                      </option>
                    ))}
                  </select>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr('phoneWaLabel')}
                      </label>
                      <input
                        type="text"
                        value={vTel}
                        onChange={(e) => setVTel(e.target.value)}
                        placeholder="+34 600 123 456"
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">{tr('emailOptLabel')}</label>
                      <input
                        type="email"
                        value={vEmail}
                        onChange={(e) => setVEmail(e.target.value)}
                        placeholder="maria@email.com"
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold">{tr('entryDateLabel')}</label>
                      <input
                        type="date"
                        value={vEntrada}
                        onChange={(e) => setVEntrada(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">{tr('exitDateLabel')}</label>
                      <input
                        type="date"
                        value={vSaida}
                        onChange={(e) => setVSaida(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <label className="mt-3 mb-1 block text-xs font-bold">{tr('photoOptLabel')}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setVFoto(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                  />

                  <label className="mt-3 mb-1 block text-xs font-bold">{tr('notesLabel')}</label>
                  <input
                    type="text"
                    value={vNotas}
                    onChange={(e) => setVNotas(e.target.value)}
                    placeholder={tr('notesPh')}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />

                  <button
                    type="submit"
                    disabled={savingVol}
                    className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-sm font-bold text-white hover:bg-[#325f69] disabled:opacity-60"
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
                      className="mt-2 min-h-[38px] w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-bold"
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
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DDD6] border-l-4 border-l-[#FAB80E] bg-gradient-to-br from-white to-[#FFFBF0] p-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E2E2E]">
                    {tr('tasksMgmtTitle')}
                  </h2>
                  <p className="text-xs text-[#5A6E71]">{tr('tasksMgmtDesc')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('ia')}
                    className="cursor-pointer rounded-xl bg-[#31B9B0] px-3 py-2 text-xs font-bold text-white"
                  >
                    {tr('createWithAi')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('biblio')}
                    className="cursor-pointer rounded-xl bg-[#3E7480] px-3 py-2 text-xs font-bold text-white"
                  >
                    {tr('libraryBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={openNewTask}
                    className="cursor-pointer rounded-xl bg-[#FAB80E] px-3 py-2 text-xs font-bold text-[#1E2E2E]"
                  >
                    {tr('newTaskBtn')}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap gap-2 border-b border-[#E6DDD6] pb-3">
                  {(
                    [
                      { id: 'lista', label: tr('subLista') },
                      { id: 'ia', label: tr('subIa') },
                      { id: 'nova', label: tr('subNova') },
                      { id: 'biblio', label: tr('subBiblio') },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setTaskSubtab(sub.id)}
                      className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold ${
                        taskSubtab === sub.id
                          ? 'border-[#3E7480] bg-[#3E7480] text-white'
                          : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:bg-[#FFFBF2]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {/* SUBTAB 1: LISTA */}
                {taskSubtab === 'lista' && (
                  <div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                      >
                        <option value="">{tr('allTasksOpt')}</option>
                        <option value="pendente">{tr('onlyPendingOpt')}</option>
                        <option value="concluida">{tr('onlyDoneOpt')}</option>
                      </select>
                      <select
                        value={filterCat}
                        onChange={(e) => setFilterCat(e.target.value)}
                        className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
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
                        className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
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
                      <input
                        type="text"
                        value={searchTask}
                        onChange={(e) => setSearchTask(e.target.value)}
                        placeholder={tr('searchTaskPh')}
                        className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                      />
                    </div>

                    {filteredTasks.length === 0 ? (
                      <p className="mt-4 text-xs text-[#5A6E71]">{tr('noTasks')}</p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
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
                              className={`rounded-xl border p-3.5 ${
                                done
                                  ? 'border-emerald-200 bg-[#F4FAF6]'
                                  : 'border-[#E6DDD6] bg-[#FFFBF2]'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex min-w-0 flex-1 items-start gap-3">
                                  <div
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                                    style={{
                                      backgroundColor: vis.bg,
                                      borderColor: vis.border,
                                    }}
                                    dangerouslySetInnerHTML={{
                                      __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                    }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <span className="block text-[10.5px] font-extrabold text-[#3E7480] uppercase">
                                      {vis.label}
                                    </span>
                                    <b className="block text-sm">{x.titulo}</b>
                                    <div className="mt-0.5 text-xs text-[#5A6E71]">
                                      👤 {x.responsavel || tr('allFilterWord')}
                                      {x.data_limite || x.data
                                        ? ` • 📅 ${x.data_limite || x.data}`
                                        : ''}
                                      {hor ? ` • 🕒 ${hor}` : ''}
                                    </div>
                                    {x.descricao && (
                                      <p className="mt-1 text-xs text-[#1E2E2E]">
                                        {x.descricao}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${
                                    done
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-[#F3D17A] bg-[#FFF8E1] text-[#8A6200]'
                                  }`}
                                >
                                  {done ? tr('doneStatusBadge') : tr('pendingStatusBadge')}
                                </span>
                              </div>
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleTask(x)}
                                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold ${
                                    done
                                      ? 'border-[#E6DDD6] bg-white text-[#1E2E2E]'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  {done ? tr('reopenAction') : tr('completeBtn')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditTask(x)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                >
                                  <Pencil className="mr-1 inline h-3 w-3" />{' '}
                                  {tr('editBtn').replace('✏️ ', '')}
                                </button>
                                {confirmDeleteKey === delKey ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void execDelete('tarefas', x.id)}
                                      className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                                    >
                                      {tr('confirmDeleteBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                    >
                                      {tr('cancelBtn')}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                                  >
                                    🗑️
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
                    <form onSubmit={handleSaveTask} className="space-y-3">
                      <div className="text-xs font-bold text-[#3E7480]">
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
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold hover:border-[#3E7480] hover:bg-[#EAF2F4]"
                            >
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center"
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <span>{m.titulo}</span>
                            </button>
                          );
                        })}
                      </div>

                      <label className="block text-xs font-bold">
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
                              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2 text-center text-[11px] font-bold transition-colors ${
                                active
                                  ? 'border-[#3E7480] bg-[#EAF2F4] text-[#3E7480]'
                                  : 'border-[#E6DDD6] bg-white hover:bg-[#FFFBF2]'
                              }`}
                            >
                              <div
                                className="flex h-10 w-10 items-center justify-center rounded-xl border p-1 shadow-xs"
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
                        <label className="mb-1 block text-xs font-bold">
                          {tr('taskTitleLabel')}
                        </label>
                        <input
                          type="text"
                          value={tTitulo}
                          onChange={(e) => handleTaskTitleChange(e.target.value)}
                          placeholder={tr('taskTitlePh')}
                          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex items-center gap-3 rounded-xl border border-[#E6DDD6] bg-white p-3">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                          style={{
                            backgroundColor: currentTaskVisual.bg,
                            borderColor: currentTaskVisual.border,
                          }}
                          dangerouslySetInnerHTML={{
                            __html: SVG_ICONS[currentTaskVisual.key] || SVG_ICONS.general,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-[10.5px] font-extrabold text-[#3E7480] uppercase">
                            {tr('autoIconLabel')} ({currentTaskVisual.emoji})
                          </span>
                          <b className="block text-xs">{currentTaskVisual.label}</b>
                          <p className="text-xs text-[#5A6E71]">
                            {currentTaskVisual.descAuto}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            {tr('selectedCatLabel')}
                          </label>
                          <select
                            value={tCategoria}
                            onChange={(e) => {
                              setCatManuallyEdited(true);
                              setTCategoria(e.target.value);
                            }}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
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
                          <label className="mb-1 block text-xs font-bold">
                            {tr('volunteerFieldLabel')}
                          </label>
                          <select
                            value={tVoluntario}
                            onChange={(e) => setTVoluntario(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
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
                          <label className="mb-1 block text-xs font-bold">
                            {tr('dateOptLabel')}
                          </label>
                          <input
                            type="date"
                            value={tData}
                            onChange={(e) => setTData(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            {tr('startTimeOptLabel')}
                          </label>
                          <input
                            type="time"
                            value={tInicio}
                            onChange={(e) => setTInicio(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            {tr('endTimeOptLabel')}
                          </label>
                          <input
                            type="time"
                            value={tFim}
                            onChange={(e) => setTFim(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold">{tr('descLabel')}</label>
                        <textarea
                          rows={2}
                          value={tDesc}
                          onChange={(e) => {
                            setDescManuallyEdited(true);
                            setTDesc(e.target.value);
                          }}
                          placeholder={tr('descPh')}
                          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="submit"
                          className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-sm font-bold text-[#1E2E2E] hover:bg-[#eab00c]"
                        >
                          {editTaskId != null ? tr('saveChangesBtn') : tr('saveTaskBtn')}
                        </button>
                        {editTaskId != null && (
                          <button
                            type="button"
                            onClick={resetTaskForm}
                            className="min-h-[42px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-bold"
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
                    <div className="rounded-2xl border border-[#E6DDD6] bg-[#FFFBF2] p-4">
                      <h3 className="text-sm font-bold text-[#3E7480]">
                        {tr('quickCatTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5A6E71]">
                        {tr('quickCatDesc')}
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            {tr('newCatNameLabel')}
                          </label>
                          <input
                            type="text"
                            value={cNomeRapido}
                            onChange={(e) => setCNomeRapido(e.target.value)}
                            placeholder={tr('newCatPh')}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold">{tr('colorLabel')}</label>
                          <input
                            type="color"
                            value={cCorRapido}
                            onChange={(e) => setCCorRapido(e.target.value)}
                            className="h-10 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                          />
                        </div>
                      </div>
                      <label className="mt-3 mb-1 block text-xs font-bold">
                        {tr('chooseIconLabel')}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {CAT_SVG_OPTIONS.map((ic) => (
                          <button
                            key={ic.key}
                            type="button"
                            title={ic.label}
                            onClick={() => setCIconeRapido(ic.key)}
                            className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border p-1 ${
                              cIconeRapido === ic.key
                                ? 'border-[#3E7480] bg-[#EAF2F4] shadow-xs'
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
                        className="mt-3 cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-xs font-bold text-[#1E2E2E]"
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
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#C2DCE2] bg-gradient-to-br from-[#F2F8F9] to-[#FFFBF0] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <b className="text-sm text-[#3E7480]">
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
                              msg: `✨ ${next.size} ${tr('routineSelectedSuffix')}`,
                            });
                          }}
                          className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                        >
                          {tr('selectEssentialRoutine')}
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            {tr('targetVolLabel')}
                          </label>
                          <select
                            value={batchVol}
                            onChange={(e) => setBatchVol(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs"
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
                          <label className="mb-1 block text-xs font-bold">
                            {tr('dateTodayDefault')}
                          </label>
                          <input
                            type="date"
                            value={batchData}
                            onChange={(e) => setBatchData(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={selectedBatchIndices.size === 0}
                          onClick={() => void createBatchTasks()}
                          className="cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-xs font-bold text-[#1E2E2E] disabled:opacity-50"
                        >
                          {tr('createSelectedBtn')} ({selectedBatchIndices.size})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedBatchIndices(new Set())}
                          className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-bold"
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
                      <div className="rounded-2xl border-2 border-[#3E7480] bg-[#3E7480] p-4 text-white">
                        <b className="text-sm">
                          {tr('assignTitle')} {quickAssignModelo.icone} {quickAssignModelo.titulo} •{' '}
                          {quickAssignModelo.categoria} ({quickAssignModelo.inicio} -{' '}
                          {quickAssignModelo.fim})
                        </b>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            value={quickAssignVol}
                            onChange={(e) => setQuickAssignVol(e.target.value)}
                            className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1E2E2E]"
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
                            className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1E2E2E]"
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
                            className="flex-1 cursor-pointer rounded-xl bg-[#FAB80E] px-3 py-2 text-xs font-bold text-[#1E2E2E]"
                          >
                            {tr('createForVolBtn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickAssignModelo(null)}
                            className="cursor-pointer rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white"
                          >
                            {tr('cancelBtn')}
                          </button>
                        </div>
                      </div>
                    )}

                    <input
                      type="text"
                      value={searchModelo}
                      onChange={(e) => setSearchModelo(e.target.value)}
                      placeholder={tr('searchModelPh')}
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {['Todas', ...new Set(MODELOS_TAREFAS.map((m) => m.categoria))].map(
                        (cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setModeloCatFilter(cat)}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold ${
                              modeloCatFilter === cat
                                ? 'border-[#3E7480] bg-[#3E7480] text-white'
                                : 'border-[#E6DDD6] bg-white text-[#1E2E2E]'
                            }`}
                          >
                            {cat === 'Todas' ? tr('allFilterWord') : cat}
                          </button>
                        )
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {filteredModelos.map((m) => {
                        const idx = MODELOS_TAREFAS.indexOf(m);
                        const vis = getTaskVisual(m.titulo, m.categoria);
                        const isSel = selectedBatchIndices.has(idx);
                        return (
                          <div
                            key={m.titulo}
                            className={`rounded-xl border p-3 ${
                              isSel
                                ? 'border-[#3E7480] bg-[#F1F8FA]'
                                : 'border-[#E6DDD6] bg-white'
                            }`}
                            style={{ borderTop: `4px solid ${m.cor}` }}
                          >
                            <div className="flex items-start gap-2.5">
                              <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                                style={{
                                  backgroundColor: vis.bg,
                                  borderColor: vis.border,
                                }}
                                dangerouslySetInnerHTML={{
                                  __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                                }}
                              />
                              <div className="min-w-0 flex-1">
                                <span className="block text-[10px] font-extrabold text-[#3E7480] uppercase">
                                  {vis.label}
                                </span>
                                <b className="block text-sm">{m.titulo}</b>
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
                                className="h-5 w-5 cursor-pointer accent-[#3E7480]"
                              />
                            </div>
                            <p className="mt-1 text-xs text-[#5A6E71]">{m.desc}</p>
                            <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-[#5A6E71]">
                              <span className="rounded bg-[#EAF2F4] px-2 py-0.5 text-[#3E7480]">
                                {m.categoria}
                              </span>
                              <span>
                                🕒 {m.inicio} - {m.fim}
                              </span>
                            </div>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => useModelo(m)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                {tr('customizeBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickAssignModelo(m)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-2.5 py-1.5 text-xs font-bold"
                              >
                                {tr('chooseVolBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void sendModeloNow(m, batchVol, batchData || hojeISO())
                                }
                                className="flex-1 cursor-pointer rounded-xl bg-[#FAB80E] px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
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
          )}

          {/* TAB 4: HORÁRIOS (FULL CRUD + SUBTITLE) */}
          {abaAtual === 'horarios' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              <form
                onSubmit={handleSaveHorario}
                className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5 lg:col-span-5"
              >
                <h2 className="text-base font-bold text-[#3E7480]">{tr('newHorTitle')}</h2>

                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('horSubLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={horSubtitulo}
                    onChange={(e) => setHorSubtitulo(e.target.value)}
                    placeholder={tr('horSubPh')}
                    className="flex-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveHorSubtitle()}
                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-bold"
                  >
                    {tr('saveSubBtn')}
                  </button>
                </div>

                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('titleReqLabel')}
                </label>
                <input
                  type="text"
                  value={hTitulo}
                  onChange={(e) => setHTitulo(e.target.value)}
                  placeholder={tr('horTitlePh')}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                />

                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('weekdayLabel')}
                </label>
                <select
                  value={hDia}
                  onChange={(e) => setHDia(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                >
                  {DIAS_SEMANA.map((d) => (
                    <option key={d} value={d}>
                      {trDay(d)}
                    </option>
                  ))}
                </select>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      {tr('startTimeLabel')}
                    </label>
                    <input
                      type="time"
                      value={hInicio}
                      onChange={(e) => setHInicio(e.target.value)}
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      {tr('endTimeLabel')}
                    </label>
                    <input
                      type="time"
                      value={hFim}
                      onChange={(e) => setHFim(e.target.value)}
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('responsibleLabel')}
                </label>
                <select
                  value={hResp}
                  onChange={(e) => setHResp(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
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
                  className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-sm font-bold text-white hover:bg-[#325f69]"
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

              <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4 sm:p-5 lg:col-span-7">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#3E7480]">
                    {tr('publishedHorTitle')}
                  </h2>
                  <span className="rounded-lg bg-[#EAF2F4] px-2.5 py-0.5 text-xs font-extrabold text-[#3E7480]">
                    {horarios.length}
                  </span>
                </div>
                {horarios.length === 0 ? (
                  <p className="text-xs text-[#5A6E71]">{tr('noHor')}</p>
                ) : (
                  <div className="space-y-2.5">
                    {horarios.map((h) => {
                      const delKey = `hor-${h.id}`;
                      return (
                        <div
                          key={String(h.id)}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3"
                        >
                          <div>
                            <b className="text-sm">{h.titulo}</b>
                            <div className="text-xs text-[#5A6E71]">
                              {h.dia_semana ? trDay(h.dia_semana) : '—'} • {h.hora_inicio || ''} -{' '}
                              {h.hora_fim || ''}
                              {h.responsavel ? ` • 👤 ${h.responsavel}` : ''}
                            </div>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void execDelete('horarios', h.id)}
                                className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-bold"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800"
                            >
                              🗑️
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
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#31B9B0] bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#3E7480]">{tr('sendMsgTitle')}</h2>

                <div className="mt-3 rounded-xl border border-[#D9E6EA] bg-[#F7FAFB] px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1E2E2E]">
                      {tr('webPushLabel')} {pushStats.totalDevices} {tr('activeDevicesSuffix')}
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#3E7480]">
                      <input
                        type="checkbox"
                        checked={sendPushEnabled}
                        onChange={(e) => setSendPushEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#3E7480]"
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

                <div className="mt-3 mb-4 flex gap-2 border-b border-[#E6DDD6] pb-3">
                  <button
                    type="button"
                    onClick={() => setMsgMode('ind')}
                    className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold ${
                      msgMode === 'ind'
                        ? 'border-[#3E7480] bg-[#3E7480] text-white'
                        : 'border-[#E6DDD6] bg-white text-[#5A6E71]'
                    }`}
                  >
                    {tr('indTab')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMsgMode('grp')}
                    className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold ${
                      msgMode === 'grp'
                        ? 'border-[#3E7480] bg-[#3E7480] text-white'
                        : 'border-[#E6DDD6] bg-white text-[#5A6E71]'
                    }`}
                  >
                    {tr('grpTab')}
                  </button>
                </div>

                {msgMode === 'ind' ? (
                  <form onSubmit={handleSendIndividualMsg} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr('chooseVolLabel')}
                      </label>
                      <select
                        value={msgVolId}
                        onChange={(e) => setMsgVolId(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      >
                        {activeVolunteers.map((v) => (
                          <option key={String(v.id)} value={String(v.id)}>
                            {v.nome || v.name} — {trRole(v.funcao)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr('indMsgLabel')}
                      </label>
                      <textarea
                        rows={3}
                        value={msgIndText}
                        onChange={(e) => setMsgIndText(e.target.value)}
                        placeholder={tr('writeHerePh')}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#31B9B0] px-4 py-2 text-sm font-bold text-white"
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
                  <form onSubmit={handleSendGroupMsg} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr('grpMsgLabel')}
                      </label>
                      <textarea
                        rows={3}
                        value={msgGroupText}
                        onChange={(e) => setMsgGroupText(e.target.value)}
                        placeholder={tr('writeAllPh')}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FAB80E] px-4 py-2 text-sm font-bold text-[#1E2E2E]"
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

              <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#3E7480]">
                  {tr('latestMsgsTitle')}
                </h2>
                {messages.length === 0 ? (
                  <p className="mt-3 text-xs text-[#5A6E71]">{tr('noMsg')}</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {messages.slice(0, 15).map((m) => {
                      const delKey = `msg-${m.id}`;
                      return (
                        <div
                          key={String(m.id)}
                          className="flex items-start justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3"
                        >
                          <div className="min-w-0">
                            <b className="text-xs">
                              {m.type === 'vol_admin'
                                ? `${tr('noticeFromPrefix')} ${
                                    m.recipient_name || tr('volunteerRoleDefault')
                                  }`
                                : `🔔 ${m.recipient_name || tr('allPeopleWord')}`}
                            </b>
                            {m.created_at && (
                              <span className="ml-1.5 text-[11px] text-[#5A6E71]">
                                • {new Date(m.created_at).toLocaleString(localeCode)}
                              </span>
                            )}
                            <p className="mt-1 text-xs text-[#1E2E2E]">
                              {m.message || m.content || ''}
                            </p>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                onClick={() => void execDelete('mensagens', m.id)}
                                className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-2 py-1 text-xs font-bold text-red-800"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2 py-1 text-xs font-bold"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="shrink-0 cursor-pointer rounded-xl border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-800"
                            >
                              🗑️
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
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <form
                onSubmit={handleSaveCategory}
                className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4 sm:p-5"
              >
                <h2 className="text-base font-bold text-[#3E7480]">{tr('newCatTitle')}</h2>
                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('catNameReqLabel')}
                </label>
                <input
                  type="text"
                  value={cNome}
                  onChange={(e) => setCNome(e.target.value)}
                  placeholder={tr('catNamePh')}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                />

                <label className="mt-3 mb-1 block text-xs font-bold">
                  {tr('repIconLabel')}
                </label>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                  {CAT_SVG_OPTIONS.map((ic) => (
                    <button
                      key={ic.key}
                      type="button"
                      title={ic.label}
                      onClick={() => setCIcone(ic.key)}
                      className={`flex h-11 cursor-pointer items-center justify-center rounded-xl border p-1.5 ${
                        cIcone === ic.key
                          ? 'border-[#3E7480] bg-[#EAF2F4] shadow-xs'
                          : 'border-[#E6DDD6] bg-white'
                      }`}
                      dangerouslySetInnerHTML={{
                        __html: SVG_ICONS[ic.key] || SVG_ICONS.general,
                      }}
                    />
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">{tr('colorLabel')}</label>
                    <input
                      type="color"
                      value={cCor}
                      onChange={(e) => setCCor(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      {tr('bgImgOptLabel')}
                    </label>
                    <input
                      type="text"
                      value={cImagem}
                      onChange={(e) => setCImagem(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-sm font-bold text-[#1E2E2E]"
                >
                  {tr('createCatBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateDefaultCategories()}
                  className="mt-2 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-sm font-bold text-white"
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

              <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#3E7480]">
                  {tr('activeCatsTitle')}
                </h2>
                {categories.length === 0 ? (
                  <p className="mt-3 text-xs text-[#5A6E71]">{tr('noCat')}</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {categories.map((c) => {
                      const vis = getTaskVisual(c.nome, c.nome, c.icone || undefined);
                      const delKey = `cat-${c.id}`;
                      return (
                        <div
                          key={String(c.id)}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-3"
                          style={{ borderLeft: `4px solid ${c.cor || vis.color}` }}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-1 shadow-xs"
                              style={{
                                backgroundColor: vis.bg,
                                borderColor: vis.border,
                              }}
                              dangerouslySetInnerHTML={{
                                __html: SVG_ICONS[c.icone || ''] || SVG_ICONS[vis.key] || SVG_ICONS.general,
                              }}
                            />
                            <div>
                              <b className="block text-sm">{c.nome}</b>
                              <span className="text-[11px] text-[#5A6E71]">{vis.label}</span>
                            </div>
                          </div>
                          {confirmDeleteKey === delKey ? (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => void execDelete('categoria', c.id)}
                                className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800"
                              >
                                {tr('confirmWord')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-bold"
                              >
                                {tr('noWord')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800"
                            >
                              🗑️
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
              className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5"
            >
              <h2 className="text-base font-bold text-[#3E7480]">
                {tr('contentsVolTitle')}
              </h2>

              <label className="mt-3 mb-1 block text-xs font-bold">
                {tr('welcomeFieldLabel')}
              </label>
              <textarea
                rows={2}
                value={ctBienvenida}
                onChange={(e) => setCtBienvenida(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">
                {tr('recsFieldLabel')}
              </label>
              <textarea
                rows={4}
                value={ctRecomendacoes}
                onChange={(e) => setCtRecomendacoes(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">
                {tr('horSubFieldLabel')}
              </label>
              <input
                type="text"
                value={horSubtitulo}
                onChange={(e) => setHorSubtitulo(e.target.value)}
                placeholder={tr('horSubPh')}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">
                {tr('weeklyProgFieldLabel')}
              </label>
              <div className="rounded-xl border border-[#D9E6EA] bg-[#EAF2F4] p-3 text-xs text-[#1E2E2E]">
                {tr('weeklyProgHint')} <b>📅 {tr('progSemNav')}</b>. {tr('weeklyProgHintAfter')}
                <button
                  type="button"
                  onClick={() => menuGo('tarefas-semanais')}
                  className="mt-2 block cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                >
                  {tr('goWeeklyProgBtn')}
                </button>
              </div>

              <label className="mt-3 mb-1 block text-xs font-bold">{tr('noteFieldLabel')}</label>
              <textarea
                rows={2}
                value={ctNota}
                onChange={(e) => setCtNota(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <button
                type="submit"
                className="mt-4 min-h-[42px] cursor-pointer rounded-xl bg-[#3E7480] px-5 py-2 text-sm font-bold text-white hover:bg-[#325f69]"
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

          {/* TAB 9: VISÃO DO VOLUNTÁRIO */}
          {abaAtual === 'volpanel' && (
            <div className="space-y-4 rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#3E7480]">
                    {tr('volViewTitle')}
                  </h2>
                  <p className="text-xs text-[#5A6E71]">
                    {tr('volViewDesc')}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#D9E6EA] bg-[#F7FAFB] p-3.5">
                <div className="mb-2 text-xs font-bold text-[#3E7480]">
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
                    className="min-w-0 flex-1 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 font-mono text-xs text-[#1E2E2E]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyVolLink()}
                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2 text-xs font-bold whitespace-nowrap text-[#1E2E2E] hover:border-[#3E7480]"
                  >
                    {copiedVolLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        <span className="text-emerald-800">{tr('copiedVolRoute')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#3E7480]" />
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
                    className="min-w-0 flex-1 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs text-[#1E2E2E]"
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
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{tr('sendVolLinkWa')}</span>
                  </a>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">
                  {tr('selectVolLabel')}
                </label>
                <select
                  value={volPanelId}
                  onChange={(e) => setVolPanelId(e.target.value)}
                  className="w-full max-w-md rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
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
                <div className="space-y-4">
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

                    return (
                      <>
                        <div className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <b className="text-base text-[#1E2E2E]">
                                {previewVolunteer.nome || previewVolunteer.name}
                              </b>
                              <span className="ml-2 rounded-md bg-[#EAF2F4] px-2 py-0.5 text-[11px] font-bold text-[#3E7480]">
                                {previewVolunteer.funcao
                                  ? trRole(previewVolunteer.funcao)
                                  : tr('volunteerRoleDefault')}
                              </span>
                              {isPendenteVol(previewVolunteer) && (
                                <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                  {tr('pendingApprovalTag')}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#5A6E71]">
                              <span>
                                {[previewVolunteer.telefone || previewVolunteer.whatsapp, previewVolunteer.email]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </span>
                              {buildVolunteerWaLink(previewVolunteer, minhas) && (
                                <a
                                  href={buildVolunteerWaLink(previewVolunteer, minhas)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                                >
                                  {tr('sendScaleWaBtn')}
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="mt-1.5 text-xs text-[#5A6E71]">
                            {dias !== null ? `${tr('daysRemainingLabel')} ${dias} • ` : ''}
                            {feitas}/{minhas.length} {tr('tasksProgressWord')} ({perc}%) •{' '}
                            {meusHor.length} {tr('horariosUnit')} • {minhasMsgs.length}{' '}
                            {tr('msgsUnit')}
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#ECEAE6]">
                            <div
                              className="h-full bg-gradient-to-r from-[#3E7480] to-[#FAB80E]"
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

                        <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                          <h3 className="text-sm font-bold text-[#3E7480]">
                            {tr('allVolTasksTitle')} ({minhas.length})
                          </h3>
                          {nonAiMinhas.length === 0 && minhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">{tr('noTasks')}</p>
                          ) : nonAiMinhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">
                              {tr('allTasksInAiCards')}
                            </p>
                          ) : (
                            <ul className="mt-2 space-y-2 text-xs">
                              {nonAiMinhas.map((tk) => {
                                const done = isTaskDone(tk);
                                return (
                                  <li
                                    key={String(tk.id)}
                                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${
                                      done
                                        ? 'border-emerald-200 bg-emerald-50/70'
                                        : 'border-[#E6DDD6] bg-[#FFFBF2]'
                                    }`}
                                  >
                                    <div>
                                      <b className={done ? 'line-through opacity-65' : ''}>
                                        {tk.titulo}
                                      </b>
                                      <div className="text-[#5A6E71]">
                                        {[tk.categoria, tk.data_limite || tk.data, tk.hora_inicio]
                                          .filter(Boolean)
                                          .join(' • ')}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleTask(tk)}
                                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                        done
                                          ? 'border border-emerald-300 bg-white text-emerald-800'
                                          : 'bg-[#FAB80E] text-[#1E2E2E]'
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
                          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                            <h3 className="text-sm font-bold text-[#3E7480]">
                              🕒 {tr('horNav')}
                            </h3>
                            {conteudos.horarios_subtitle && (
                              <p className="text-xs text-[#5A6E71]">
                                {conteudos.horarios_subtitle}
                              </p>
                            )}
                            {meusHor.length === 0 ? (
                              <p className="mt-2 text-xs text-[#5A6E71]">{tr('noHor')}</p>
                            ) : (
                              <ul className="mt-2 space-y-1.5 text-xs">
                                {meusHor.map((h) => (
                                  <li
                                    key={String(h.id)}
                                    className="rounded-lg border border-[#E6DDD6] bg-[#FFFBF2] p-2"
                                  >
                                    <b>{h.titulo}</b>
                                    <div className="text-[#5A6E71]">
                                      {h.dia_semana ? trDay(h.dia_semana) : '—'} • {h.hora_inicio}{' '}
                                      - {h.hora_fim}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                            <h3 className="text-sm font-bold text-[#3E7480]">
                              {tr('msgsVisibleTitle')} ({minhasMsgs.length})
                            </h3>
                            {minhasMsgs.length === 0 ? (
                              <p className="mt-2 text-xs text-[#5A6E71]">{tr('noMsg')}</p>
                            ) : (
                              <ul className="mt-2 max-h-60 space-y-2 overflow-y-auto text-xs">
                                {minhasMsgs.map((m) => (
                                  <li
                                    key={String(m.id)}
                                    className="rounded-lg border border-[#E6DDD6] bg-[#FFFBF2] p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2 font-bold text-[#1E2E2E]">
                                      <span>{m.recipient_name || tr('groupWord')}</span>
                                      {m.created_at && (
                                        <span className="font-mono text-[10px] font-normal text-[#6B7E80]">
                                          {new Date(m.created_at).toLocaleString(localeCode)}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-[#384B4E]">
                                      {m.message || m.content || ''}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        <WeeklyProgramme conteudos={conteudos} t={tVol} />

                        <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                          <h3 className="text-sm font-bold text-[#3E7480]">
                            {tr('generalContentsTitle')}
                          </h3>
                          <div className="mt-2 rounded-lg bg-[#EAF2F4] p-3 text-xs">
                            <b className="block">
                              {conteudos.bienvenida || tr('welcomeFieldLabel')}
                            </b>
                            {conteudos.recomendacoes && (
                              <p className="mt-1 whitespace-pre-line">
                                {conteudos.recomendacoes}
                              </p>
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
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-1 inline-flex items-center gap-1.5 rounded-lg border border-[#BBD6DC] bg-[#EAF2F4] px-2.5 py-0.5 text-[11px] font-bold text-[#3E7480]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{tr('histOnlyBadge')}</span>
                    </div>
                    <h2 className="text-base font-bold text-[#1E2E2E]">{tr('histTitle')}</h2>
                    <p className="mt-0.5 text-xs text-[#5A6E71]">{tr('histDesc')}</p>
                  </div>
                  <span className="rounded-xl bg-[#EAF2F4] px-3 py-1.5 text-sm font-extrabold text-[#3E7480] tabular-nums">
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
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={tr('histSearchPh')}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm sm:max-w-md"
                  />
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
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            active
                              ? 'border-[#3E7480] bg-[#3E7480] text-white'
                              : 'border-[#E6DDD6] bg-[#FFFBF2] text-[#1E2E2E] hover:border-[#3E7480]'
                          }`}
                        >
                          <span>{f.label}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                              active ? 'bg-white/20 text-white' : 'bg-black/8 text-[#3E7480]'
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
                    <div className="rounded-2xl border border-[#E6DDD6] bg-white p-6 text-center text-xs text-[#5A6E71]">
                      {tr('histEmpty')}
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {list.map((rec) => {
                      const cleanNotes = cleanVolunteerReadableNotes(rec.notas);
                      const statusMeta =
                        rec.status === 'ativo'
                          ? {
                              label: tr('histFilterActive'),
                              cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                            }
                          : rec.status === 'pendente'
                          ? {
                              label: tr('histFilterPending'),
                              cls: 'border-amber-200 bg-amber-50 text-amber-900',
                            }
                          : rec.status === 'concluido'
                          ? {
                              label: tr('histFilterFinished'),
                              cls: 'border-[#BBD6DC] bg-[#EAF2F4] text-[#3E7480]',
                            }
                          : {
                              label: tr('histFilterRemoved'),
                              cls: 'border-red-200 bg-red-50 text-red-800',
                            };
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

                      return (
                        <div
                          key={rec.historyId}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6DDD6] bg-white p-4 shadow-xs"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex min-w-0 items-center gap-3">
                                {rec.fotoPerfil ? (
                                  <img
                                    src={rec.fotoPerfil}
                                    alt={rec.nome}
                                    className="h-12 w-12 shrink-0 rounded-xl border border-[#E6DDD6] object-cover"
                                  />
                                ) : (
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#3E7480] text-sm font-extrabold text-white">
                                    {initials(rec.nome)}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <h3 className="truncate text-sm font-extrabold text-[#1E2E2E]">
                                    {rec.nome}
                                  </h3>
                                  <div className="text-xs font-medium text-[#5A6E71]">
                                    {trRole(rec.funcao)} ·{' '}
                                    {rec.origem === 'auto_cadastro'
                                      ? tr('histOriginSelf')
                                      : tr('histOriginAdmin')}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${statusMeta.cls}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>

                            <div className="space-y-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] p-2.5 text-xs text-[#384B4E]">
                              {(tel || rec.email) && (
                                <div className="font-medium text-[#1E2E2E]">
                                  {[tel, rec.email].filter(Boolean).join(' • ')}
                                </div>
                              )}
                              <div>
                                <b>{tr('histRegisteredLabel')}</b>{' '}
                                {new Date(rec.registeredAt).toLocaleDateString(localeCode)}
                                {(rec.dataEntrada || rec.dataSaida) && (
                                  <>
                                    {' '}
                                    · <b>{tr('histStayLabel')}</b> {rec.dataEntrada || '—'} →{' '}
                                    {rec.dataSaida || '—'}
                                  </>
                                )}
                              </div>
                              {rec.archivedAt && (
                                <div className="text-[#5A6E71]">
                                  <b>{tr('histArchivedLabel')}</b>{' '}
                                  {new Date(rec.archivedAt).toLocaleDateString(localeCode)}
                                  {rec.archivedReason ? ` (${rec.archivedReason})` : ''}
                                </div>
                              )}
                              {cleanNotes && (
                                <div className="text-[#5A6E71]">{cleanNotes}</div>
                              )}
                            </div>

                            {(rec.tasksTotalCount ?? 0) > 0 && (
                              <div className="rounded-xl border border-[#E6DDD6] bg-[#F7FAFB] p-2.5 text-xs">
                                <div className="flex items-center justify-between font-bold text-[#3E7480]">
                                  <span className="inline-flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {tr('histTasksSummary')}
                                  </span>
                                  <span className="tabular-nums">
                                    {rec.tasksCompletedCount ?? 0}/{rec.tasksTotalCount ?? 0}
                                  </span>
                                </div>
                                {rec.tasksSnapshot && rec.tasksSnapshot.length > 0 && (
                                  <ul className="mt-1.5 max-h-24 space-y-0.5 overflow-y-auto text-[11px] text-[#384B4E]">
                                    {rec.tasksSnapshot.map((line, i) => (
                                      <li key={i} className="truncate">
                                        {line}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}

                            {(rec.fotoPerfil || rec.fotoDocumento) && (
                              <div className="space-y-1">
                                <div className="text-[11px] font-bold text-[#5A6E71]">
                                  {tr('histDocsLabel')}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {rec.fotoPerfil && (
                                    <a
                                      href={rec.fotoPerfil}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD6] bg-[#FFFBF2] px-2 py-1 text-[11px] font-bold text-[#3E7480] hover:border-[#3E7480]"
                                    >
                                      <img
                                        src={rec.fotoPerfil}
                                        alt={tr('histProfilePhoto')}
                                        className="h-7 w-7 rounded object-cover"
                                      />
                                      <span>{tr('histProfilePhoto')}</span>
                                    </a>
                                  )}
                                  {rec.fotoDocumento && (
                                    <a
                                      href={rec.fotoDocumento}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD6] bg-[#FFFBF2] px-2 py-1 text-[11px] font-bold text-[#3E7480] hover:border-[#3E7480]"
                                    >
                                      <img
                                        src={rec.fotoDocumento}
                                        alt={tr('histDocPhoto')}
                                        className="h-7 w-10 rounded object-cover"
                                      />
                                      <span>{tr('histDocPhoto')}</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {(waUrl || isArchived) && (
                            <div className="flex flex-wrap gap-2 border-t border-dashed border-[#E6DDD6] pt-2.5">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target={getWhatsAppLinkTarget(waUrl)}
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    markWhatsAppContacted(tel);
                                    setWaTick((n) => n + 1);
                                  }}
                                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-1.5 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              {isArchived && (
                                <button
                                  type="button"
                                  disabled={reactivatingHistoryId === rec.historyId}
                                  onClick={() => void handleReactivateFromHistory(rec)}
                                  className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#3E7480] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#315d67] disabled:opacity-60"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>{tr('reactivateBtn')}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E6DDD6] bg-white/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {(
          [
            { tab: 'admin' as AdminTab, label: tr('mobPanel'), ico: '🏠' },
            { tab: 'voluntarios' as AdminTab, label: tr('mobVols'), ico: '👥' },
            { tab: 'atividades' as AdminTab, label: tr('mobTasks'), ico: '✅' },
            { tab: 'horarios' as AdminTab, label: tr('mobHor'), ico: '🕒' },
          ] as const
        ).map((b) => (
          <button
            key={b.tab}
            type="button"
            onClick={() => menuGo(b.tab)}
            className={`flex cursor-pointer flex-col items-center rounded-xl py-1 text-[10.5px] font-bold ${
              abaAtual === b.tab ? 'bg-[#EAF2F4] text-[#3E7480]' : 'text-[#5A6E71]'
            }`}
          >
            <span>{b.ico}</span>
            <span>{b.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex cursor-pointer flex-col items-center rounded-xl py-1 text-[10.5px] font-bold text-[#5A6E71]"
        >
          <span>☰</span>
          <span>{tr('mobMore')}</span>
        </button>
      </nav>
    </div>
  );
};
