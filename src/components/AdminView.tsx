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
} from 'lucide-react';
import type {
  AiPlanTemplate,
  AiPlanningCardData,
  Categoria,
  Conteudos,
  Horario,
  LangCode,
  Message,
  Task,
  Volunteer,
} from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import {
  deleteRow,
  isPendenteVol,
  patchSeguro,
  postSeguro,
  uploadFoto,
  upsertConfigKey,
} from '../services/supabase';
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
import { TRANSLATIONS } from '../i18n/translations';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import {
  getPushStats,
  sendPushNotification,
  type PushStats,
} from '../utils/pushNotifications';

type AdminTab =
  | 'admin'
  | 'voluntarios'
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

const ADMIN_TRAD: Record<LangCode, Record<string, string>> = {
  pt: {
    adminTab: 'Painel Geral',
    volNav: 'Voluntários',
    taskNav: 'Tarefas',
    horNav: 'Horários',
    progSemNav: 'Programa Semanal',
    msgNav: 'Mensagens',
    catTitle: 'Categorias',
    contentsTitle: 'Conteúdos',
    volPanelTab: 'Visão Voluntário',
    volStat: 'Voluntários Ativos',
    hoursStat: 'Horas este mês',
    pendStat: 'Tarefas Pendentes',
    doneStat: 'Tarefas Concluídas',
    searchPh: '🔍 Buscar voluntário ou tarefa...',
    noVol: 'Nenhum voluntário encontrado.',
    noTasks: 'Nenhuma tarefa encontrada.',
    noMsg: 'Nenhuma mensagem enviada ainda.',
    noCat: 'Nenhuma categoria criada.',
    noHor: 'Nenhum horário cadastrado.',
    volAppBtn: 'App Voluntário',
  },
  es: {
    adminTab: 'Panel General',
    volNav: 'Voluntarios',
    taskNav: 'Tareas',
    horNav: 'Horarios',
    progSemNav: 'Programa Semanal',
    msgNav: 'Mensajes',
    catTitle: 'Categorías',
    contentsTitle: 'Contenidos',
    volPanelTab: 'Vista Voluntario',
    volStat: 'Voluntarios Activos',
    hoursStat: 'Horas este mes',
    pendStat: 'Tareas Pendientes',
    doneStat: 'Tareas Completadas',
    searchPh: '🔍 Buscar voluntario o tarea...',
    noVol: 'Sin voluntarios.',
    noTasks: 'Sin tareas.',
    noMsg: 'Sin mensajes.',
    noCat: 'Sin categorías.',
    noHor: 'Sin horarios.',
    volAppBtn: 'App Voluntario',
  },
  en: {
    adminTab: 'Overview',
    volNav: 'Volunteers',
    taskNav: 'Tasks',
    horNav: 'Timetables',
    progSemNav: 'Weekly Programme',
    msgNav: 'Messages',
    catTitle: 'Categories',
    contentsTitle: 'Contents',
    volPanelTab: 'Volunteer View',
    volStat: 'Active Volunteers',
    hoursStat: 'Hours this month',
    pendStat: 'Pending Tasks',
    doneStat: 'Completed Tasks',
    searchPh: '🔍 Search volunteer or task...',
    noVol: 'No volunteers.',
    noTasks: 'No tasks.',
    noMsg: 'No messages.',
    noCat: 'No categories.',
    noHor: 'No timetables.',
    volAppBtn: 'Volunteer App',
  },
  ca: {
    adminTab: 'Panell General',
    volNav: 'Voluntaris',
    taskNav: 'Tasques',
    horNav: 'Horaris',
    progSemNav: 'Programa Setmanal',
    msgNav: 'Missatges',
    catTitle: 'Categories',
    contentsTitle: 'Continguts',
    volPanelTab: 'Vista Voluntari',
    volStat: 'Voluntaris Actius',
    hoursStat: 'Hores aquest mes',
    pendStat: 'Tasques Pendents',
    doneStat: 'Tasques Completades',
    searchPh: '🔍 Cercar voluntari o tasca...',
    noVol: 'Sense voluntaris.',
    noTasks: 'Sense tasques.',
    noMsg: 'Sense missatges.',
    noCat: 'Sense categories.',
    noHor: 'Sense horaris.',
    volAppBtn: 'App Voluntari',
  },
};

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

  const handleCopyVolLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/voluntario`);
      setCopiedVolLink(true);
      window.setTimeout(() => setCopiedVolLink(false), 2400);
    } catch {
      setCopiedVolLink(false);
    }
  };
  const tr = (key: string) => ADMIN_TRAD[lang]?.[key] || ADMIN_TRAD.pt[key] || key;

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
          title: '✅ Tarefa concluída em tempo real!',
          desc: `${first.titulo}${first.responsavel ? ` — por ${first.responsavel}` : ''}`,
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
          title: '⏳ Novo cadastro pendente!',
          desc: newlyPend[0].nome || newlyPend[0].name || 'Novo voluntário',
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
          title: `💬 Nota / Pedido de ${n.recipient_name || 'Voluntário'}`,
          desc: n.message || n.content || '',
        });
        if (soundOnRef.current) void playBellChime();
      }
    }
  }, [tasks, volunteers, messages]);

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

  // Volunteer preview state
  const [volPanelId, setVolPanelId] = useState('');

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
    const tel = v.telefone || v.whatsapp || '';
    if (!tel) return '';
    const nome = v.nome || v.name || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const list = (volTasks || tasks.filter((tk) => taskBelongsToVolunteer(tk, v, String(v.id))))
      .filter((tk) => !isTaskDone(tk))
      .slice(0, 8);
    const lines = [
      `Olá ${nome}!`,
      list.length > 0
        ? `Atividades pendentes no KMC Barcelona:\n${list
            .map((tk) => `• ${tk.hora_inicio ? `${tk.hora_inicio} ` : ''}${tk.titulo}`)
            .join('\n')}`
        : 'Confira suas atividades no KMC Barcelona:',
      origin ? `Link: ${origin}/voluntario` : '',
    ].filter(Boolean);
    return buildWhatsAppUrl(tel, lines.join('\n\n'));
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
    try {
      await deleteRow(table, id);
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao apagar.'}`,
      });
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
        msg: `✅ ${volName} aprovado(a) e mensagem de boas-vindas enviada!`,
      });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao aprovar.'}`,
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
      setVolStatus({ ok: false, msg: '⚠️ Preencha o nome.' });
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
        await patchSeguro('voluntarios', editVolId, payload);
        setVolStatus({ ok: true, msg: '✅ Voluntário atualizado!' });
      } else {
        await postSeguro('voluntarios', payload);
        setVolStatus({ ok: true, msg: '✅ Voluntário salvo!' });
      }
      cancelVolunteerEdit();
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao guardar voluntário.'}`,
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
      setVolStatus({ ok: true, msg: `✅ Renovado até ${nova}` });
      await onReload();
    } catch (err) {
      setVolStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao renovar.'}`,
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
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao atualizar tarefa.'}`,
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
      setTarStatus({ ok: false, msg: '⚠️ Preencha o título.' });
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
        setTarStatus({ ok: true, msg: '✅ Atividade atualizada!' });
      } else {
        await postSeguro('tarefas', payload);
        setTarStatus({ ok: true, msg: '✅ Atividade salva!' });
      }
      resetTaskForm();
      await onReload();
      setTaskSubtab('lista');
    } catch (err) {
      setTarStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao guardar tarefa.'}`,
      });
    }
  };

  const handleQuickCategory = async () => {
    if (!cNomeRapido.trim()) {
      setCatRapidoStatus({ ok: false, msg: '⚠️ Preenche o nome da categoria.' });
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
        msg: `✅ Categoria '${cNomeRapido.trim()}' criada.`,
      });
      setCNomeRapido('');
      await onReload();
    } catch (err) {
      setCatRapidoStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao criar categoria.'}`,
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
      msg: `✅ Modelo '${m.titulo}' carregado — escolha o voluntário e guarde.`,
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
        msg: `✅ "${m.titulo}" enviada para ${volName || 'Todos'}!`,
      });
      setQuickAssignModelo(null);
      await onReload();
    } catch (err) {
      setAssignStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao enviar tarefa.'}`,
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
        msg: `🚀 ${criadas} tarefa(s) criada(s) e sincronizada(s) em tempo real!`,
      });
      await onReload();
      setTaskSubtab('lista');
    } catch (err) {
      setAssignStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao criar lote.'}`,
      });
    }
  };

  // Horários handlers
  const handleSaveHorario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hTitulo.trim()) {
      setHorStatus({ ok: false, msg: '⚠️ Preenche o título.' });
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
      setHorStatus({ ok: true, msg: '✅ Horário guardado.' });
      setHTitulo('');
      await onReload();
    } catch (err) {
      setHorStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao guardar horário.'}`,
      });
    }
  };

  const handleSaveHorSubtitle = async () => {
    try {
      await upsertConfigKey('horarios_subtitle', horSubtitulo.trim());
      setHorStatus({ ok: true, msg: '✅ Subtítulo dos horários publicado!' });
      await onReload();
    } catch (err) {
      setHorStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao publicar subtítulo.'}`,
      });
    }
  };

  // Messages handlers
  const handleSendIndividualMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgVolId || !msgIndText.trim()) {
      setMsgIndStatus({
        ok: false,
        msg: '⚠️ Escolha o voluntário e escreva a mensagem.',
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
          pushInfo = ` · 📱 Push entregue em ${pushRes.sent} dispositivo(s)`;
        }
        void getPushStats().then(setPushStats);
      }

      setMsgIndStatus({ ok: true, msg: `✅ Mensagem enviada!${pushInfo}` });
      setMsgIndText('');
      await onReload();
    } catch (err) {
      setMsgIndStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao enviar.'}`,
      });
    }
  };

  const handleSendGroupMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgGroupText.trim()) {
      setMsgGroupStatus({ ok: false, msg: '⚠️ Escreva a mensagem.' });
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
          pushInfo = ` · 📱 Push entregue em ${pushRes.sent} dispositivo(s)`;
        }
        void getPushStats().then(setPushStats);
      }

      setMsgGroupStatus({
        ok: true,
        msg: `✅ Mensagem enviada para todo o grupo!${pushInfo}`,
      });
      setMsgGroupText('');
      await onReload();
    } catch (err) {
      setMsgGroupStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao enviar.'}`,
      });
    }
  };

  // Categories handlers
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cNome.trim()) {
      setCatStatus({ ok: false, msg: '⚠️ Preencha o nome.' });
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
      setCatStatus({ ok: true, msg: '✅ Categoria criada!' });
      setCNome('');
      setCImagem('');
      await onReload();
    } catch (err) {
      setCatStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao criar categoria.'}`,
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
      setCatStatus({ ok: true, msg: `✅ ${criadas} categoria(s) criada(s)!` });
      await onReload();
    } catch (err) {
      setCatStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao criar categorias padrão.'}`,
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
      setCtStatus({ ok: true, msg: '✅ Conteúdos publicados!' });
      await onReload();
    } catch (err) {
      setCtStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao publicar conteúdos.'}`,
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
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20"
          >
            {copiedVolLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#FAB80E]" />
                <span>Link copiado!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar Link Voluntário</span>
              </>
            )}
          </button>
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
              <span>Portal Inicial</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 px-1 pt-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAB80E] text-sm font-extrabold text-[#1E2E2E]">
              A
            </div>
            <div>
              <b className="block text-xs">KMC Barcelona</b>
              <small className="text-[11px] text-white/80">Admin • Tempo Real</small>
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
              <span>Menu</span>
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
                  {new Date().toLocaleDateString('pt-PT', {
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
                    ? 'Erro de ligação'
                    : `● Tempo real (${lastSyncTime || '...'})`}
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
                {soundOn ? 'Som ativo' : 'Som mudo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void onReload()}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2E2E] hover:bg-[#FFFBF2]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#3E7480]" />
              <span className="hidden sm:inline">Atualizar</span>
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
                  Ver Tarefas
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
              {/* 4 Unified Stats (including Horas este mês from Admin_157f33b0) */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('volStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#3E7480] tabular-nums">
                    {activeVolunteers.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {pendingVolunteers.length
                      ? `${pendingVolunteers.length} pendente(s) de aprovação`
                      : 'Todos aprovados'}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('hoursStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#3E7480] tabular-nums">
                    {doneTasks.length * 3}h
                  </div>
                  <div className="text-xs text-[#5A6E71]">
                    {doneTasks.length} tarefas × 3h
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('pendStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#B37E00] tabular-nums">
                    {openTasks.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">{tasks.length} tarefa(s) no total</div>
                </div>

                <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
                  <div className="text-xs font-bold text-[#5A6E71]">{tr('doneStat')}</div>
                  <div className="my-1 text-3xl font-extrabold text-[#1E6B3A] tabular-nums">
                    {doneTasks.length}
                  </div>
                  <div className="text-xs text-[#5A6E71]">{donePercent}% concluídas</div>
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
                  ✨ Criar com IA
                </button>
                <button
                  type="button"
                  onClick={openNewTask}
                  className="min-h-[38px] cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:bg-[#e5a80b]"
                >
                  + Nova Tarefa
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('voluntarios')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  Voluntários
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('horarios')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  Horários
                </button>
                <button
                  type="button"
                  onClick={() => menuGo('tarefas-semanais')}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-4 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  Programa Semanal
                </button>
              </div>

              {/* Radar de Chegadas e Saídas */}
              {(arrivalDepartureRadar.arriving.length > 0 ||
                arrivalDepartureRadar.leaving.length > 0) && (
                <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4">
                  <h2 className="text-sm font-bold text-[#3E7480]">
                    Radar de Chegadas e Saídas
                  </h2>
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
                                ? 'Chega hoje'
                                : d === 1
                                ? 'Chega amanhã'
                                : `Chegada: ${v.data_entrada}`}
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
                                ? `Saída vencida (${v.data_saida})`
                                : d === 0
                                ? 'Sai hoje'
                                : `Sai em ${d} dia(s) (${v.data_saida})`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRenewVolunteer(v)}
                              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-[#1E2E2E]"
                            >
                              +30 dias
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
                      Avisos e Pedidos dos Voluntários ({volFeedbackMessages.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('mensagens')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1 text-xs font-bold"
                    >
                      Ver em Mensagens
                    </button>
                  </div>
                  <div className="space-y-2">
                    {volFeedbackMessages.slice(0, 4).map((m) => {
                      const senderVol = activeVolunteers.find(
                        (v) =>
                          (m.volunteer_id != null && String(v.id) === String(m.volunteer_id)) ||
                          normalizeText(v.nome || v.name) === normalizeText(m.recipient_name)
                      );
                      const waReply = senderVol
                        ? buildWhatsAppUrl(
                            senderVol.telefone || senderVol.whatsapp,
                            `Olá ${senderVol.nome || senderVol.name || ''}, recebi seu aviso: "${m.message || m.content || ''}". `
                          )
                        : '';
                      return (
                        <div
                          key={`vf-${m.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9E6EA] bg-[#F7FAFB] p-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <b className="text-[#1E2E2E]">{m.recipient_name || 'Voluntário'}</b>
                            {m.created_at && (
                              <span className="ml-1.5 text-[11px] text-[#5A6E71]">
                                · {new Date(m.created_at).toLocaleString('pt-PT')}
                              </span>
                            )}
                            <p className="mt-0.5 text-[#384B4E]">{m.message || m.content}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {waReply && (
                              <a
                                href={waReply}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                              >
                                💬 Responder
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void execDelete('mensagens', m.id)}
                              className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E2E2E]"
                            >
                              Resolver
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
                        Resumo de Hoje — Por Voluntário
                      </h2>
                      <p className="text-xs text-[#5A6E71]">
                        Acompanhe quem ainda tem tarefas pendentes hoje e envie a escala por WhatsApp.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTodayOnlyPending((prev) => !prev)}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                    >
                      {todayOnlyPending ? 'Mostrar todos de hoje' : 'Só pendentes de hoje'}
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
                                  {doneToday.length}/{todayTasks.length} feitas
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
                                      +{pendingToday.length - 4} tarefa(s)...
                                    </li>
                                  )}
                                </ul>
                              ) : (
                                <p className="mt-1 font-semibold text-emerald-800">
                                  Tudo concluído hoje.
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
                                  💬 Enviar no WhatsApp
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
                                Ver Painel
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
                      ⏳ Cadastros Aguardando Aprovação ({pendingVolunteers.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('voluntarios')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      Gerir em Voluntários →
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
                            {v.funcao || 'Voluntário'}
                            {v.telefone ? ` • ${v.telefone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleApproveVolunteer(v)}
                          className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800"
                        >
                          ✅ Aprovar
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
                      ✅ Concluídas Recentemente
                    </h2>
                    <button
                      type="button"
                      onClick={() => menuGo('atividades')}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      Ver todas →
                    </button>
                  </div>
                  {doneTasks.length === 0 ? (
                    <p className="text-xs text-[#5A6E71]">Nenhuma tarefa concluída ainda.</p>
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
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                                style={{
                                  backgroundColor: vis.bg,
                                  color: vis.color,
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
                                  👤 {x.responsavel || 'Todos'}
                                  {x.updated_at
                                    ? ` • ${new Date(x.updated_at).toLocaleDateString('pt-PT')}`
                                    : ''}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(x)}
                              className="shrink-0 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                            >
                              ↩ Reabrir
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
                      ⏳ Aguardando Conclusão
                    </h2>
                    <button
                      type="button"
                      onClick={openNewTask}
                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                    >
                      + Nova Tarefa
                    </button>
                  </div>
                  {openTasks.length === 0 ? (
                    <p className="text-xs text-[#5A6E71]">
                      Todas as tarefas estão concluídas! 🎉
                    </p>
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
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                                style={{
                                  backgroundColor: vis.bg,
                                  color: vis.color,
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
                                  👤 {x.responsavel || 'Todos'}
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
                              ✅ Concluir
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
                    ⏳ Cadastros Pendentes ({pendingVolunteers.length})
                  </h2>
                  <p className="mt-1 text-xs text-[#5A6E71]">
                    Novos voluntários que enviaram cadastro pelo app. Aprove para liberar acesso
                    imediato.
                  </p>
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
                            📥 Entrada: {v.data_entrada || '—'} • Função:{' '}
                            {v.funcao || 'Voluntário'}
                          </div>
                          {(fotoPerfil || fotoDoc) && (
                            <div className="mt-2 flex flex-wrap gap-2.5">
                              {fotoPerfil && (
                                <img
                                  src={fotoPerfil}
                                  alt="Foto perfil"
                                  className="h-20 w-20 rounded-xl border border-[#E6DDD6] object-cover"
                                />
                              )}
                              {fotoDoc && (
                                <img
                                  src={fotoDoc}
                                  alt="Documento"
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
                              ✅ Aprovar Acesso
                            </button>
                            {confirmDeleteKey === delKey ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void execDelete('voluntarios', v.id)}
                                  className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                                >
                                  Confirmar rejeição
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                >
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                              >
                                ✕ Rejeitar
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
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#3E7480]">📋 Voluntários</h2>
                    <span className="rounded-lg bg-[#EAF2F4] px-2.5 py-0.5 text-xs font-extrabold text-[#3E7480]">
                      {filteredVolunteers.length}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={searchVol}
                    onChange={(e) => setSearchVol(e.target.value)}
                    placeholder="🔍 Pesquisar voluntário..."
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />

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
                                  {v.funcao || 'Voluntário'}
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
                                  {feitas}/{minhas.length} tarefas ({perc}%)
                                  {dias !== null ? ` • ⏳ ${dias} dias restantes` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {wa && (
                                <a
                                  href={wa}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2E2E]"
                                >
                                  💬 WhatsApp
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => startEditVolunteer(v)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                ✏️ Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRenewVolunteer(v)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                🔄 +30 dias
                              </button>
                              {confirmDeleteKey === delKey ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void execDelete('voluntarios', v.id)}
                                    className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-800"
                                  >
                                    Confirmar apagar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                                  >
                                    Cancelar
                                  </button>
                                </>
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
                    {editVolId != null ? '✏️ Editar Voluntário' : '➕ Novo Voluntário'}
                  </h2>

                  <label className="mt-3 mb-1 block text-xs font-bold">Nome *</label>
                  <input
                    type="text"
                    value={vNome}
                    onChange={(e) => setVNome(e.target.value)}
                    placeholder="Ex: Maria Silva"
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />

                  <label className="mt-3 mb-1 block text-xs font-bold">Função *</label>
                  <select
                    value={vFuncao}
                    onChange={(e) => setVFuncao(e.target.value)}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  >
                    {FUNCAO_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        Telefone / WhatsApp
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
                      <label className="mb-1 block text-xs font-bold">Email (opcional)</label>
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
                      <label className="mb-1 block text-xs font-bold">Data de Entrada</label>
                      <input
                        type="date"
                        value={vEntrada}
                        onChange={(e) => setVEntrada(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">Data de Saída</label>
                      <input
                        type="date"
                        value={vSaida}
                        onChange={(e) => setVSaida(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <label className="mt-3 mb-1 block text-xs font-bold">Foto (opcional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setVFoto(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                  />

                  <label className="mt-3 mb-1 block text-xs font-bold">Notas</label>
                  <input
                    type="text"
                    value={vNotas}
                    onChange={(e) => setVNotas(e.target.value)}
                    placeholder="Ex: Só fins de semana"
                    className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />

                  <button
                    type="submit"
                    disabled={savingVol}
                    className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-sm font-bold text-white hover:bg-[#325f69] disabled:opacity-60"
                  >
                    {savingVol
                      ? 'A salvar...'
                      : editVolId != null
                      ? '💾 Guardar Alterações'
                      : '✅ Salvar Voluntário'}
                  </button>
                  {editVolId != null && (
                    <button
                      type="button"
                      onClick={cancelVolunteerEdit}
                      className="mt-2 min-h-[38px] w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-bold"
                    >
                      Cancelar edição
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
                    Gestão de Tarefas &amp; IA
                  </h2>
                  <p className="text-xs text-[#5A6E71]">
                    Crie por voz/texto com IA, selecione categorias por ícones ou atribua da
                    biblioteca com horários opcionais.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('ia')}
                    className="cursor-pointer rounded-xl bg-[#31B9B0] px-3 py-2 text-xs font-bold text-white"
                  >
                    ✨ Criar com IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskSubtab('biblio')}
                    className="cursor-pointer rounded-xl bg-[#3E7480] px-3 py-2 text-xs font-bold text-white"
                  >
                    ⚡ Biblioteca
                  </button>
                  <button
                    type="button"
                    onClick={openNewTask}
                    className="cursor-pointer rounded-xl bg-[#FAB80E] px-3 py-2 text-xs font-bold text-[#1E2E2E]"
                  >
                    + Nova Tarefa
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap gap-2 border-b border-[#E6DDD6] pb-3">
                  {(
                    [
                      { id: 'lista', label: '📋 Lista de Tarefas' },
                      { id: 'ia', label: '✨ IA Criar Tudo + Figura' },
                      { id: 'nova', label: '✍️ Criar / Editar Tarefa' },
                      { id: 'biblio', label: '⚡ Biblioteca Semi-Automática' },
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
                        <option value="">Todas as tarefas</option>
                        <option value="pendente">⏳ Apenas Pendentes</option>
                        <option value="concluida">✅ Apenas Concluídas</option>
                      </select>
                      <select
                        value={filterCat}
                        onChange={(e) => setFilterCat(e.target.value)}
                        className="rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs"
                      >
                        <option value="">Todas as categorias</option>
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
                        <option value="">Todos os voluntários</option>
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
                        placeholder="🔍 Pesquisar tarefa..."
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
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                                    style={{
                                      backgroundColor: vis.bg,
                                      color: vis.color,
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
                                      👤 {x.responsavel || 'Todos'}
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
                                  {done ? '✅ Concluída' : '⏳ Pendente'}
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
                                  {done ? '↩️ Reabrir' : '✅ Concluir'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditTask(x)}
                                  className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                >
                                  <Pencil className="mr-1 inline h-3 w-3" /> Editar
                                </button>
                                {confirmDeleteKey === delKey ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void execDelete('tarefas', x.id)}
                                      className="cursor-pointer rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                                    >
                                      Confirmar apagar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                                    >
                                      Cancelar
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
                    onReload={onReload}
                  />
                )}

                {/* SUBTAB 3: CRIAR / EDITAR TAREFA + CATEGORIA RÁPIDA */}
                {taskSubtab === 'nova' && (
                  <div className="space-y-6">
                    <form onSubmit={handleSaveTask} className="space-y-3">
                      <div className="text-xs font-bold text-[#3E7480]">
                        ⚡ Modelos em 1 clique (escolha um modelo rápido ou selecione a categoria
                        pelo ícone):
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
                                style={{ color: vis.color }}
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
                        Escolha a Categoria pelo Ícone *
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
                                className="flex h-8 w-8 items-center justify-center rounded-lg border"
                                style={{
                                  backgroundColor: vis.bg,
                                  color: vis.color,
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
                          Título da atividade *
                        </label>
                        <input
                          type="text"
                          value={tTitulo}
                          onChange={(e) => handleTaskTitleChange(e.target.value)}
                          placeholder="Ex: Limpiar Templo, Ayudante Cocina, Baños..."
                          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex items-center gap-3 rounded-xl border border-[#E6DDD6] bg-white p-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                          style={{
                            backgroundColor: currentTaskVisual.bg,
                            color: currentTaskVisual.color,
                            borderColor: currentTaskVisual.border,
                          }}
                          dangerouslySetInnerHTML={{
                            __html: SVG_ICONS[currentTaskVisual.key] || SVG_ICONS.general,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-[10.5px] font-extrabold text-[#3E7480] uppercase">
                            ✨ Ícone automático ({currentTaskVisual.emoji})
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
                            Categoria selecionada
                          </label>
                          <select
                            value={tCategoria}
                            onChange={(e) => {
                              setCatManuallyEdited(true);
                              setTCategoria(e.target.value);
                            }}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                          >
                            <option value="">-- Sem categoria --</option>
                            {allCategoryNames.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold">Voluntário</label>
                          <select
                            value={tVoluntario}
                            onChange={(e) => setTVoluntario(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                          >
                            <option value="">-- Todos --</option>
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
                            Data (opcional)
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
                            Hora início (opcional)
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
                            Hora fim (opcional)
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
                        <label className="mb-1 block text-xs font-bold">Descrição</label>
                        <textarea
                          rows={2}
                          value={tDesc}
                          onChange={(e) => {
                            setDescManuallyEdited(true);
                            setTDesc(e.target.value);
                          }}
                          placeholder="Detalhes da atividade..."
                          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="submit"
                          className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#FAB80E] px-4 py-2 text-sm font-bold text-[#1E2E2E] hover:bg-[#eab00c]"
                        >
                          {editTaskId != null ? '💾 Guardar Alterações' : '✅ Salvar Tarefa'}
                        </button>
                        {editTaskId != null && (
                          <button
                            type="button"
                            onClick={resetTaskForm}
                            className="min-h-[42px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-bold"
                          >
                            Cancelar edição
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

                    {/* Quick Category Creator inline inside Atividades (from Admin_157f33b0) */}
                    <div className="rounded-2xl border border-[#E6DDD6] bg-[#FFFBF2] p-4">
                      <h3 className="text-sm font-bold text-[#3E7480]">
                        🏷 Criar Nova Categoria de Tarefa — Rápida
                      </h3>
                      <p className="mt-0.5 text-xs text-[#5A6E71]">
                        Cria aqui sem sair das Atividades. Aparece logo nos filtros e no
                        formulário.
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            Nome da nova categoria *
                          </label>
                          <input
                            type="text"
                            value={cNomeRapido}
                            onChange={(e) => setCNomeRapido(e.target.value)}
                            placeholder="Ex: Recepção, Meditação, Manutenção"
                            className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold">Cor</label>
                          <input
                            type="color"
                            value={cCorRapido}
                            onChange={(e) => setCCorRapido(e.target.value)}
                            className="h-10 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                          />
                        </div>
                      </div>
                      <label className="mt-3 mb-1 block text-xs font-bold">
                        Escolhe o ícone
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {CAT_SVG_OPTIONS.map((ic) => (
                          <button
                            key={ic.key}
                            type="button"
                            title={ic.label}
                            onClick={() => setCIconeRapido(ic.key)}
                            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border ${
                              cIconeRapido === ic.key
                                ? 'border-[#3E7480] bg-[#EAF2F4] text-[#3E7480]'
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
                        ➕ Criar Categoria Rápida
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
                          ⚡ Painel Semi-Automático — Criar em 1 Clique ou em Lote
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
                              msg: `✨ ${next.size} tarefas da rotina diária selecionadas.`,
                            });
                          }}
                          className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                        >
                          ✨ Selecionar Rotina Essencial
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold">
                            Voluntário de destino
                          </label>
                          <select
                            value={batchVol}
                            onChange={(e) => setBatchVol(e.target.value)}
                            className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs"
                          >
                            <option value="">-- Todos --</option>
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
                            Data (padrão hoje)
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
                          🚀 Criar Tarefas Selecionadas ({selectedBatchIndices.size})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedBatchIndices(new Set())}
                          className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-bold"
                        >
                          Limpar seleção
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

                    {/* Quick Assign Modal/Bar from Admin_157f33b0 */}
                    {quickAssignModelo && (
                      <div className="rounded-2xl border-2 border-[#3E7480] bg-[#3E7480] p-4 text-white">
                        <b className="text-sm">
                          Atribuir: {quickAssignModelo.icone} {quickAssignModelo.titulo} •{' '}
                          {quickAssignModelo.categoria} ({quickAssignModelo.inicio} -{' '}
                          {quickAssignModelo.fim})
                        </b>
                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            value={quickAssignVol}
                            onChange={(e) => setQuickAssignVol(e.target.value)}
                            className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1E2E2E]"
                          >
                            <option value="">-- Todos --</option>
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
                            ✅ Criar Tarefa para Este Voluntário
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickAssignModelo(null)}
                            className="cursor-pointer rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    <input
                      type="text"
                      value={searchModelo}
                      onChange={(e) => setSearchModelo(e.target.value)}
                      placeholder="🔍 Pesquisar modelo... ex: cocina, baño, templo, habitación"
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
                            {cat}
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
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                                style={{
                                  backgroundColor: vis.bg,
                                  color: vis.color,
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
                                ✏️ Personalizar
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickAssignModelo(m)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-2.5 py-1.5 text-xs font-bold"
                              >
                                👤 Escolher Vol.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void sendModeloNow(m, batchVol, batchData || hojeISO())
                                }
                                className="flex-1 cursor-pointer rounded-xl bg-[#FAB80E] px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                              >
                                ⚡ Enviar Agora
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
                <h2 className="text-base font-bold text-[#3E7480]">🕒 Novo Horário</h2>

                <label className="mt-3 mb-1 block text-xs font-bold">
                  Subtítulo dos horários (exibido no App Voluntário)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={horSubtitulo}
                    onChange={(e) => setHorSubtitulo(e.target.value)}
                    placeholder="Horários da semana"
                    className="flex-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveHorSubtitle()}
                    className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-bold"
                  >
                    Salvar Subtítulo
                  </button>
                </div>

                <label className="mt-3 mb-1 block text-xs font-bold">Título *</label>
                <input
                  type="text"
                  value={hTitulo}
                  onChange={(e) => setHTitulo(e.target.value)}
                  placeholder="Ex: Meditação da manhã"
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                />

                <label className="mt-3 mb-1 block text-xs font-bold">Dia da semana</label>
                <select
                  value={hDia}
                  onChange={(e) => setHDia(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                >
                  {DIAS_SEMANA.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Hora início</label>
                    <input
                      type="time"
                      value={hInicio}
                      onChange={(e) => setHInicio(e.target.value)}
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Hora fim</label>
                    <input
                      type="time"
                      value={hFim}
                      onChange={(e) => setHFim(e.target.value)}
                      className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="mt-3 mb-1 block text-xs font-bold">Responsável</label>
                <select
                  value={hResp}
                  onChange={(e) => setHResp(e.target.value)}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                >
                  <option value="">-- Sem responsável --</option>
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
                  ✅ SALVAR HORÁRIO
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
                    🕒 Horários Publicados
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
                              {h.dia_semana || '—'} • {h.hora_inicio || ''} - {h.hora_fim || ''}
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
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-bold"
                              >
                                Não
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
            <AdminProgramaTab conteudos={conteudos} onReload={onReload} />
          )}

          {/* TAB 6: MENSAGENS */}
          {abaAtual === 'mensagens' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#31B9B0] bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-[#3E7480]">🔔 Enviar Mensagem</h2>

                <div className="mt-3 rounded-xl border border-[#D9E6EA] bg-[#F7FAFB] px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1E2E2E]">
                      📱 Web Push: {pushStats.totalDevices} dispositivo(s) ativo(s)
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#3E7480]">
                      <input
                        type="checkbox"
                        checked={sendPushEnabled}
                        onChange={(e) => setSendPushEnabled(e.target.checked)}
                        className="h-4 w-4 accent-[#3E7480]"
                      />
                      <span>Notificar em segundo plano</span>
                    </label>
                  </div>
                  {pushStats.volunteerNames.length > 0 && (
                    <p className="mt-1 text-[11px] text-[#5A6E71]">
                      Ativo em: {pushStats.volunteerNames.join(', ')}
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
                    📩 Individual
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
                    📣 Todo o Grupo
                  </button>
                </div>

                {msgMode === 'ind' ? (
                  <form onSubmit={handleSendIndividualMsg} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        Escolher voluntário
                      </label>
                      <select
                        value={msgVolId}
                        onChange={(e) => setMsgVolId(e.target.value)}
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      >
                        {activeVolunteers.map((v) => (
                          <option key={String(v.id)} value={String(v.id)}>
                            {v.nome || v.name} — {v.funcao || ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        Mensagem individual
                      </label>
                      <textarea
                        rows={3}
                        value={msgIndText}
                        onChange={(e) => setMsgIndText(e.target.value)}
                        placeholder="Escreva aqui..."
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#31B9B0] px-4 py-2 text-sm font-bold text-white"
                    >
                      <Send className="h-4 w-4" />
                      <span>Enviar Individual</span>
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
                        Mensagem para todo o grupo
                      </label>
                      <textarea
                        rows={3}
                        value={msgGroupText}
                        onChange={(e) => setMsgGroupText(e.target.value)}
                        placeholder="Escreva aqui para todos os voluntários..."
                        className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FAB80E] px-4 py-2 text-sm font-bold text-[#1E2E2E]"
                    >
                      <Send className="h-4 w-4" />
                      <span>Enviar para Todo o Grupo</span>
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
                <h2 className="text-base font-bold text-[#3E7480]">Últimas Mensagens</h2>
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
                                ? `🙋 Aviso de ${m.recipient_name || 'Voluntário'}`
                                : `🔔 ${m.recipient_name || 'Todos'}`}
                            </b>
                            {m.created_at && (
                              <span className="ml-1.5 text-[11px] text-[#5A6E71]">
                                • {new Date(m.created_at).toLocaleString('pt-PT')}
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
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2 py-1 text-xs font-bold"
                              >
                                Não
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
                <h2 className="text-base font-bold text-[#3E7480]">🏷️ Nova Categoria</h2>
                <label className="mt-3 mb-1 block text-xs font-bold">
                  Nome da categoria *
                </label>
                <input
                  type="text"
                  value={cNome}
                  onChange={(e) => setCNome(e.target.value)}
                  placeholder="Ex: Meditação Jardim"
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                />

                <label className="mt-3 mb-1 block text-xs font-bold">
                  Ícone representativo
                </label>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                  {CAT_SVG_OPTIONS.map((ic) => (
                    <button
                      key={ic.key}
                      type="button"
                      title={ic.label}
                      onClick={() => setCIcone(ic.key)}
                      className={`flex h-10 cursor-pointer items-center justify-center rounded-xl border ${
                        cIcone === ic.key
                          ? 'border-[#3E7480] bg-[#EAF2F4] text-[#3E7480]'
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
                    <label className="mb-1 block text-xs font-bold">Cor</label>
                    <input
                      type="color"
                      value={cCor}
                      onChange={(e) => setCCor(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded-xl border border-[#E6DDD6] bg-white p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">
                      Imagem de fundo (opcional)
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
                  ➕ Criar Categoria
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateDefaultCategories()}
                  className="mt-2 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#3E7480] px-4 py-2 text-sm font-bold text-white"
                >
                  ✨ Criar Categorias Padrão (Lunes 16)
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
                <h2 className="text-base font-bold text-[#3E7480]">Categorias Ativas</h2>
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
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                              style={{
                                backgroundColor: vis.bg,
                                color: c.cor || vis.color,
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
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-bold"
                              >
                                Não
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
                📝 Conteúdos para Voluntários
              </h2>

              <label className="mt-3 mb-1 block text-xs font-bold">
                Bienvenida / Boas-vindas
              </label>
              <textarea
                rows={2}
                value={ctBienvenida}
                onChange={(e) => setCtBienvenida(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">
                Recomendações durante a estadia
              </label>
              <textarea
                rows={4}
                value={ctRecomendacoes}
                onChange={(e) => setCtRecomendacoes(e.target.value)}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">
                Subtítulo dos Horários
              </label>
              <input
                type="text"
                value={horSubtitulo}
                onChange={(e) => setHorSubtitulo(e.target.value)}
                placeholder="Horários da semana"
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
              />

              <label className="mt-3 mb-1 block text-xs font-bold">Programa semanal</label>
              <div className="rounded-xl border border-[#D9E6EA] bg-[#EAF2F4] p-3 text-xs text-[#1E2E2E]">
                A tabela do Programa Semanal é editada em <b>📅 Programa Semanal</b>. O que
                guardares lá aparece aqui e no App do Voluntário.
                <button
                  type="button"
                  onClick={() => menuGo('tarefas-semanais')}
                  className="mt-2 block cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold"
                >
                  ➡ Ir para Programa Semanal
                </button>
              </div>

              <label className="mt-3 mb-1 block text-xs font-bold">Nota</label>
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
                💾 Guardar e Publicar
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
                    Visão do Voluntário
                  </h2>
                  <p className="text-xs text-[#5A6E71]">
                    Consulte tarefas, figuras da IA, horários e mensagens de cada voluntário.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyVolLink()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-xs font-bold text-[#1E2E2E] hover:border-[#3E7480]"
                >
                  {copiedVolLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="text-emerald-800">Link /voluntario copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#3E7480]" />
                      <span>Copiar link dos voluntários</span>
                    </>
                  )}
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">Selecionar voluntário</label>
                <select
                  value={volPanelId}
                  onChange={(e) => setVolPanelId(e.target.value)}
                  className="w-full max-w-md rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-2 text-sm"
                >
                  <option value="">-- Escolher --</option>
                  {volunteers.map((v) => (
                    <option key={String(v.id)} value={String(v.id)}>
                      {v.nome || v.name}
                      {isPendenteVol(v) ? ' (Pendente)' : ''}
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
                                {previewVolunteer.funcao || 'Voluntário'}
                              </span>
                              {isPendenteVol(previewVolunteer) && (
                                <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                  Pendente de aprovação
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
                                  💬 Enviar Escala no WhatsApp
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="mt-1.5 text-xs text-[#5A6E71]">
                            {dias !== null ? `Dias restantes: ${dias} • ` : ''}
                            {feitas}/{minhas.length} tarefas ({perc}%) • {meusHor.length} horário(s) •{' '}
                            {minhasMsgs.length} mensagen(s)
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
                            t={tVol}
                            onToggleTask={async (taskId) => {
                              const found = minhas.find((x) => String(x.id) === String(taskId));
                              if (found) await handleToggleTask(found);
                            }}
                          />
                        )}

                        <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                          <h3 className="text-sm font-bold text-[#3E7480]">
                            ✅ Todas as Tarefas do Voluntário ({minhas.length})
                          </h3>
                          {nonAiMinhas.length === 0 && minhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">{tr('noTasks')}</p>
                          ) : nonAiMinhas.length === 0 ? (
                            <p className="mt-2 text-xs text-[#5A6E71]">
                              Todas as tarefas deste voluntário estão nos cartões visuais da IA acima.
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
                                      {done ? 'Concluída' : 'Marcar feita'}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                            <h3 className="text-sm font-bold text-[#3E7480]">🕒 Horários</h3>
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
                                      {h.dia_semana} • {h.hora_inicio} - {h.hora_fim}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
                            <h3 className="text-sm font-bold text-[#3E7480]">
                              🔔 Mensagens Visíveis para este Voluntário ({minhasMsgs.length})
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
                                      <span>{m.recipient_name || 'Grupo'}</span>
                                      {m.created_at && (
                                        <span className="font-mono text-[10px] font-normal text-[#6B7E80]">
                                          {new Date(m.created_at).toLocaleString('pt-PT')}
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
                          <h3 className="text-sm font-bold text-[#3E7480]">📝 Conteúdos Gerais</h3>
                          <div className="mt-2 rounded-lg bg-[#EAF2F4] p-3 text-xs">
                            <b className="block">{conteudos.bienvenida || 'Bem-vindo'}</b>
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
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E6DDD6] bg-white/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {(
          [
            { tab: 'admin' as AdminTab, label: 'Painel', ico: '🏠' },
            { tab: 'voluntarios' as AdminTab, label: 'Voluntários', ico: '👥' },
            { tab: 'atividades' as AdminTab, label: 'Tarefas', ico: '✅' },
            { tab: 'horarios' as AdminTab, label: 'Horários', ico: '🕒' },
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
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
};
