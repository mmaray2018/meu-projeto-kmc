import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Mic,
  Square,
  Lightbulb,
  Download,
  Rocket,
  Trash2,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Copy,
  BookmarkPlus,
  MessageCircle,
  Pencil,
  Check,
} from 'lucide-react';
import type {
  AiPlanTemplate,
  AiPlanningCardData,
  LangCode,
  MultilingualTaskMap,
  MultilingualTextMap,
  Task,
  Volunteer,
} from '../../types';
import { TRANSLATIONS } from '../../i18n/translations';
import {
  deleteRow,
  getTable,
  patchSeguro,
  postSeguro,
  uploadAiPlanImage,
  upsertConfigKey,
} from '../../services/supabase';
import { normalizeText } from '../../utils/volunteerScope';
import { PLAN_STEP_PALETTE, getScopedTaskSvg, getTaskVisual } from '../../utils/taskVisuals';
import {
  findMatchingTasksForStepByVolunteer,
  localizeExportablePlan,
  planNeedsAiTranslation,
  resolveLocalizedDayLabel,
  resolveLocalizedStep,
  translateDayLabelFallback,
  translateTaskTextFallback,
} from '../../utils/planI18n';
import {
  downloadAiPlanPng,
  getDefaultAiDayLabel,
  renderAiPlanPngBlob,
  triggerBlobDownload,
  type ExportablePlan,
} from '../../utils/planPngExport';
import { sendPushNotification } from '../../utils/pushNotifications';
import {
  buildAiPlanWhatsAppMessage,
  buildWhatsAppShareUrl,
  getWhatsAppLinkTarget,
  hasContactedWhatsApp,
  markWhatsAppContacted,
  openWhatsAppDirect,
} from '../../utils/whatsapp';

interface GeneratedPlanTask {
  horario: string;
  titulo: string;
  categoria: string;
  iconKey: string;
  descricao: string;
  translations?: MultilingualTaskMap;
}

interface GeneratedPlan {
  volunteer: string;
  dayLabelTranslations?: MultilingualTextMap;
  tasks: GeneratedPlanTask[];
}

interface AdminAiTabProps {
  volunteers: Volunteer[];
  tasks: Task[];
  publishedPlannings: AiPlanningCardData[];
  planTemplates: AiPlanTemplate[];
  lang?: LangCode;
  onReload: () => Promise<void>;
}

const AI_TRAD: Record<LangCode, Record<string, string>> = {
  pt: {
    aiOffline: 'Servidor de IA offline ou sem chave Gemini configurada no servidor (/api/ai/*).',
    title: 'Assistente IA — Selecione o Voluntário, Fale ou Escreva os Horários e Crie a Figura',
    subtitle:
      'Clique na aba do voluntário cadastrado, informe as tarefas e horários (ex.: "10-14h Ajudante de Cozinha, 15h Lavar panelas, 19:15h Limpar cozinha") e envie ao app com caixinha de conclusão em tempo real.',
    step1: '1. Selecione o Voluntário Cadastrado (clique no nome ou na lista):',
    detectText: '✨ Detectar no texto',
    detectTextOpt: '✨ Detectar automaticamente pelo texto',
    dayHeaderLabel: 'Cabeçalho do Dia na Figura (ex: Segunda 16)',
    dayHeaderPh: 'Ex: Segunda 16',
    dateAppLabel: 'Data no App (padrão hoje)',
    step2: '2. Digite ou fale as Tarefas e Horários *',
    promptPhAll:
      'Ex: Diego 10-14h Ajudante de Cozinha, 15h Lavar e secar panelas. Junior 10-13h Exteriores, 15-17h Programação.',
    promptPhSelPrefix: 'Ex para',
    promptPhSelSuffix: '10-14h Ajudante de Cozinha, 15h Lavar e secar panelas, 19:15h Limpar cozinha',
    stopTranscribe: 'Parar e Transcrever',
    voiceBtn: '🎙️ Falar Tarefas (Voz)',
    generatingBtn: '⏳ Gerando com IA...',
    generateBtn: '✨ Gerar Tarefas & Figuras com IA',
    exampleBtn: 'Preencher Exemplo',
    voiceNotSupported: 'Gravação de voz não suportada neste navegador. Escreva no campo acima.',
    listening: '🎙️ Ouvindo... fale os horários e tarefas.',
    audioShort: '⚠️ Áudio muito curto. Tente falar novamente.',
    transcribing: '⏳ Transcrevendo voz com IA...',
    transcribedOk: '✅ Voz transcrita! Clique em "Gerar Tarefas & Figuras com IA".',
    transcribeErr: 'Falha na transcrição.',
    micPermissionErr: '❌ Permita o uso do microfone ou escreva as tarefas diretamente.',
    needTextErr: '⚠️ Escreva ou fale as tarefas primeiro.',
    generatingStatus: '✨ A IA está organizando os horários, ícones e figuras...',
    generateErr: 'Falha ao gerar tarefas.',
    publishErr: 'Erro ao publicar.',
    removeSuccess: '🗑️ Figura e tarefas removidas também do aplicativo do voluntário.',
    removeErr: 'Erro ao remover figura.',
    saveTplErr: 'Erro ao salvar modelo.',
    removeTplErr: 'Erro ao remover modelo.',
    templatesTitle: 'Modelos de Escala Salvos',
    templatesSubtitle: 'Selecione um voluntário acima e clique em Aplicar para carregar a rotina pronta.',
    applyBtn: 'Aplicar',
    removeTplTitle: 'Remover modelo',
    readySuffix: 'Tarefa(s)',
    readyPlansMid: 'Figura(s) Pronta(s)',
    previewSubtitle:
      'Edite o horário ou título se quiser antes de enviar ao aplicativo do voluntário ou baixar em PNG.',
    clearPreview: 'Limpar Prévia',
    sendAllPrefix: 'Enviar Tudo ao Voluntário',
    horarioPh: 'Horário (opcional, ex: 10-14h)',
    removeTaskTitle: 'Remover tarefa',
    deleteStepTitle: 'Deletar esta tarefa imediatamente para o voluntário',
    removeStepSuccess: '🗑️ Tarefa deletada instantaneamente da figura e do perfil do voluntário.',
    editStepTitle: 'Editar tarefa em tempo real para o voluntário',
    editCardTitle: 'Editar dia ou voluntário da figura',
    saveChanges: 'Salvar',
    editStepSuccess: '✅ Tarefa atualizada em tempo real no perfil do voluntário!',
    editCardSuccess: '✅ Figura atualizada em tempo real para o voluntário!',
    taskTitlePh: 'Título da tarefa',
    openWhatsapp: 'Abrir WhatsApp',
    pngReadyHint:
      'Imagem PNG pronta para enviar no WhatsApp (arraste, copie com o botão direito ou anexe o arquivo baixado).',
    downloadPng: 'Baixar PNG',
    preparing: 'Preparando...',
    sendToVol: 'Enviar ao Voluntário',
    sentTitle: '📡 Figuras Enviadas aos Voluntários (Acompanhamento em Tempo Real)',
    sentDesc:
      'Assim que o voluntário marcar a caixinha na figura do app dele, o status muda para ✅ Feita aqui automaticamente.',
    liveProgress: 'Progresso em tempo real:',
    doneBadge: 'Feita',
    pendingBadge: 'Pendente',
    cloneTitle: 'Duplicar escala para outro dia/voluntário',
    allOpt: 'Todos',
    dayPh: 'Dia (ex: Terça 17)',
    createCopy: 'Criar cópia',
    cancel: 'Cancelar',
    tplNamePh: 'Nome do modelo (ex: Cozinha padrão)',
    save: 'Salvar',
    duplicateBtn: 'Duplicar',
    templateBtn: 'Modelo',
    confirmBtn: 'Confirmar',
    noBtn: 'Não',
    whatsappTitle: 'Enviar figura direto para o WhatsApp',
    shareSuccess: '✅ Imagem enviada para compartilhamento! Selecione o WhatsApp.',
    pngGenerateErr: 'Não foi possível gerar a imagem PNG da figura.',
    generalCat: 'Geral',
    peakError:
      'Os servidores de IA estão com pico temporário de demanda (erro 503). Aguarde alguns segundos e tente novamente.',
  },
  es: {
    aiOffline: 'Servidor de IA sin conexión o sin clave Gemini configurada en el backend (/api/ai/*).',
    title: 'Asistente IA — Selecciona al Voluntario, Dicta o Escribe los Horarios y Crea la Figura',
    subtitle:
      'Haz clic en la pestaña del voluntario registrado, indica las tareas y horarios (ej.: "10-14h Ayudante Cocina, 15h Lavar ollas, 19:15h Limpiar cocina") y envíalo a la app con casilla de verificación en tiempo real.',
    step1: '1. Selecciona el Voluntario Registrado (haz clic en el nombre o en la lista):',
    detectText: '✨ Detectar en el texto',
    detectTextOpt: '✨ Detectar automáticamente del texto',
    dayHeaderLabel: 'Encabezado del Día en la Figura (ej: Lunes 16)',
    dayHeaderPh: 'Ej: Lunes 16',
    dateAppLabel: 'Fecha en la App (por defecto hoy)',
    step2: '2. Escribe o dicta las Tareas y Horarios *',
    promptPhAll:
      'Ej: Diego 10-14h Ayudante Cocina, 15h Lavar y secar ollas. Junior 10-13h Exteriores, 15-17h Programar.',
    promptPhSelPrefix: 'Ej para',
    promptPhSelSuffix: '10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina',
    stopTranscribe: 'Parar y Transcribir',
    voiceBtn: '🎙️ Dictar Tareas (Voz)',
    generatingBtn: '⏳ Generando con IA...',
    generateBtn: '✨ Generar Tareas y Figuras con IA',
    exampleBtn: 'Rellenar Ejemplo',
    voiceNotSupported: 'Grabación de voz no compatible con este navegador. Escribe en el campo superior.',
    listening: '🎙️ Escuchando... dicta los horarios y tareas.',
    audioShort: '⚠️ Audio demasiado corto. Intenta hablar de nuevo.',
    transcribing: '⏳ Transcribiendo voz con IA...',
    transcribedOk: '✅ ¡Voz transcrita! Haz clic en "Generar Tareas y Figuras con IA".',
    transcribeErr: 'Error en la transcripción.',
    micPermissionErr: '❌ Permite el uso del micrófono o escribe las tareas directamente.',
    needTextErr: '⚠️ Escribe o dicta las tareas primero.',
    generatingStatus: '✨ La IA está organizando los horarios, iconos y figuras...',
    generateErr: 'Error al generar tareas.',
    publishErr: 'Error al publicar.',
    removeSuccess: '🗑️ Figura y tareas eliminadas también de la app del voluntario.',
    removeErr: 'Error al eliminar la figura.',
    saveTplErr: 'Error al guardar la plantilla.',
    removeTplErr: 'Error al eliminar la plantilla.',
    templatesTitle: 'Plantillas de Horario Guardadas',
    templatesSubtitle: 'Selecciona un voluntario arriba y pulsa Aplicar para cargar la rutina lista.',
    applyBtn: 'Aplicar',
    removeTplTitle: 'Eliminar plantilla',
    readySuffix: 'Tarea(s)',
    readyPlansMid: 'Figura(s) Lista(s)',
    previewSubtitle:
      'Edita el horario o el título si lo deseas antes de enviar a la app del voluntario o descargar en PNG.',
    clearPreview: 'Limpiar Vista Previa',
    sendAllPrefix: 'Enviar Todo al Voluntario',
    horarioPh: 'Horario (opcional, ej: 10-14h)',
    removeTaskTitle: 'Eliminar tarea',
    deleteStepTitle: 'Eliminar esta tarea al instante para el voluntario',
    removeStepSuccess: '🗑️ Tarea eliminada al instante de la figura y del perfil del voluntario.',
    editStepTitle: 'Editar tarea en tiempo real para el voluntario',
    editCardTitle: 'Editar día o voluntario de la figura',
    saveChanges: 'Guardar',
    editStepSuccess: '✅ ¡Tarea actualizada en tiempo real en el perfil del voluntario!',
    editCardSuccess: '✅ ¡Figura actualizada en tiempo real para el voluntario!',
    taskTitlePh: 'Título de la tarea',
    openWhatsapp: 'Abrir WhatsApp',
    pngReadyHint:
      'Imagen PNG lista para enviar por WhatsApp (arrastra, copia con clic derecho o adjunta el archivo descargado).',
    downloadPng: 'Descargar PNG',
    preparing: 'Preparando...',
    sendToVol: 'Enviar al Voluntario',
    sentTitle: '📡 Figuras Enviadas a los Voluntarios (Seguimiento en Tiempo Real)',
    sentDesc:
      'En cuanto el voluntario marque la casilla en su app, el estado cambia a ✅ Hecha aquí automáticamente.',
    liveProgress: 'Progreso en tiempo real:',
    doneBadge: 'Hecha',
    pendingBadge: 'Pendiente',
    cloneTitle: 'Duplicar planificación para otro día/voluntario',
    allOpt: 'Todos',
    dayPh: 'Día (ej: Martes 17)',
    createCopy: 'Crear copia',
    cancel: 'Cancelar',
    tplNamePh: 'Nombre de la plantilla (ej: Cocina estándar)',
    save: 'Guardar',
    duplicateBtn: 'Duplicar',
    templateBtn: 'Plantilla',
    confirmBtn: 'Confirmar',
    noBtn: 'No',
    whatsappTitle: 'Enviar figura directamente por WhatsApp',
    shareSuccess: '✅ ¡Imagen enviada para compartir! Selecciona WhatsApp.',
    pngGenerateErr: 'No se pudo generar la imagen PNG de la figura.',
    generalCat: 'General',
    peakError:
      'Los servidores de IA tienen un pico temporal de demanda (error 503). Espera unos segundos e inténtalo de nuevo.',
  },
  en: {
    aiOffline: 'AI server is offline or no Gemini key is configured on the backend (/api/ai/*).',
    title: 'AI Assistant — Select Volunteer, Speak or Type Schedules & Create Card',
    subtitle:
      'Click a registered volunteer above, enter tasks and times (e.g. "10-14h Kitchen Helper, 15h Wash pots, 19:15h Clean kitchen") and send to the app with live completion checkboxes.',
    step1: '1. Select Registered Volunteer (click name or choose from list):',
    detectText: '✨ Detect from text',
    detectTextOpt: '✨ Auto-detect from text',
    dayHeaderLabel: 'Day Heading on Card (e.g. Monday 16)',
    dayHeaderPh: 'E.g. Monday 16',
    dateAppLabel: 'App Date (default today)',
    step2: '2. Type or speak Tasks & Times *',
    promptPhAll:
      'E.g. Diego 10-14h Kitchen Helper, 15h Wash & dry pots. Junior 10-13h Outdoors, 15-17h Programming.',
    promptPhSelPrefix: 'E.g. for',
    promptPhSelSuffix: '10-14h Kitchen Helper, 15h Wash & dry pots, 19:15h Clean kitchen',
    stopTranscribe: 'Stop & Transcribe',
    voiceBtn: '🎙️ Speak Tasks (Voice)',
    generatingBtn: '⏳ Generating with AI...',
    generateBtn: '✨ Generate Tasks & Cards with AI',
    exampleBtn: 'Fill Example',
    voiceNotSupported: 'Voice recording is not supported in this browser. Please type above.',
    listening: '🎙️ Listening... speak the times and tasks.',
    audioShort: '⚠️ Audio too short. Please try speaking again.',
    transcribing: '⏳ Transcribing voice with AI...',
    transcribedOk: '✅ Voice transcribed! Click "Generate Tasks & Cards with AI".',
    transcribeErr: 'Transcription failed.',
    micPermissionErr: '❌ Allow microphone access or type the tasks directly.',
    needTextErr: '⚠️ Please type or speak the tasks first.',
    generatingStatus: '✨ AI is organizing times, icons and visual cards...',
    generateErr: 'Failed to generate tasks.',
    publishErr: 'Failed to publish.',
    removeSuccess: '🗑️ Card and tasks also removed from the volunteer app.',
    removeErr: 'Failed to remove card.',
    saveTplErr: 'Failed to save template.',
    removeTplErr: 'Failed to remove template.',
    templatesTitle: 'Saved Schedule Templates',
    templatesSubtitle: 'Select a volunteer above and click Apply to load the ready-made routine.',
    applyBtn: 'Apply',
    removeTplTitle: 'Remove template',
    readySuffix: 'Task(s)',
    readyPlansMid: 'Card(s) Ready',
    previewSubtitle:
      'Edit times or titles if needed before sending to the volunteer app or downloading as PNG.',
    clearPreview: 'Clear Preview',
    sendAllPrefix: 'Send All to Volunteer',
    horarioPh: 'Time (optional, e.g. 10-14h)',
    removeTaskTitle: 'Remove task',
    deleteStepTitle: 'Delete this task immediately for the volunteer',
    removeStepSuccess: '🗑️ Task deleted instantly from the card and volunteer profile.',
    editStepTitle: 'Edit task live for the volunteer',
    editCardTitle: 'Edit card day or volunteer',
    saveChanges: 'Save',
    editStepSuccess: '✅ Task updated live on the volunteer profile!',
    editCardSuccess: '✅ Card updated live for the volunteer!',
    taskTitlePh: 'Task title',
    openWhatsapp: 'Open WhatsApp',
    pngReadyHint:
      'PNG image ready to send on WhatsApp (drag, right-click to copy, or attach the downloaded file).',
    downloadPng: 'Download PNG',
    preparing: 'Preparing...',
    sendToVol: 'Send to Volunteer',
    sentTitle: '📡 Cards Sent to Volunteers (Real-Time Tracking)',
    sentDesc:
      'As soon as the volunteer checks off an item in their app, it switches to ✅ Done automatically.',
    liveProgress: 'Real-time progress:',
    doneBadge: 'Done',
    pendingBadge: 'Pending',
    cloneTitle: 'Duplicate schedule to another day/volunteer',
    allOpt: 'Everyone',
    dayPh: 'Day (e.g. Tuesday 17)',
    createCopy: 'Create copy',
    cancel: 'Cancel',
    tplNamePh: 'Template name (e.g. Standard Kitchen)',
    save: 'Save',
    duplicateBtn: 'Duplicate',
    templateBtn: 'Template',
    confirmBtn: 'Confirm',
    noBtn: 'No',
    whatsappTitle: 'Send card directly via WhatsApp',
    shareSuccess: '✅ Image sent to share sheet! Choose WhatsApp.',
    pngGenerateErr: 'Could not generate the PNG image for this card.',
    generalCat: 'General',
    peakError:
      'AI servers are experiencing temporary high demand (503). Please wait a few seconds and try again.',
  },
  ca: {
    aiOffline: 'Servidor d’IA fora de línia o sense clau Gemini configurada al backend (/api/ai/*).',
    title: 'Assistent IA — Selecciona el Voluntari, Dicta o Escriu els Horaris i Crea la Figura',
    subtitle:
      'Fes clic a la pestanya del voluntari registrat, indica les tasques i horaris (ex.: "10-14h Ajudant de Cuina, 15h Rentar olles, 19:15h Netejar cuina") i envia-ho a l’app amb casella en temps real.',
    step1: '1. Selecciona el Voluntari Registrat (fes clic al nom o a la llista):',
    detectText: '✨ Detectar al text',
    detectTextOpt: '✨ Detectar automàticament del text',
    dayHeaderLabel: 'Capçalera del Dia a la Figura (ex: Dilluns 16)',
    dayHeaderPh: 'Ex: Dilluns 16',
    dateAppLabel: 'Data a l’App (per defecte avui)',
    step2: '2. Escriu o dicta les Tasques i Horaris *',
    promptPhAll:
      'Ex: Diego 10-14h Ajudant de Cuina, 15h Rentar i eixugar olles. Junior 10-13h Exteriors, 15-17h Programar.',
    promptPhSelPrefix: 'Ex per a',
    promptPhSelSuffix: '10-14h Ajudant de Cuina, 15h Rentar i eixugar olles, 19:15h Netejar cuina',
    stopTranscribe: 'Aturar i Transcriure',
    voiceBtn: '🎙️ Dictar Tasques (Veu)',
    generatingBtn: '⏳ Generant amb IA...',
    generateBtn: '✨ Generar Tasques i Figures amb IA',
    exampleBtn: 'Omplir Exemple',
    voiceNotSupported: 'Enregistrament de veu no compatible amb aquest navegador. Escriu al camp superior.',
    listening: '🎙️ Escoltant... dicta els horaris i tasques.',
    audioShort: '⚠️ Àudio massa curt. Prova de parlar de nou.',
    transcribing: '⏳ Transcrivint veu amb IA...',
    transcribedOk: '✅ Veu transcrita! Fes clic a "Generar Tasques i Figures amb IA".',
    transcribeErr: 'Error en la transcripció.',
    micPermissionErr: '❌ Permet l’ús del micròfon o escriu les tasques directament.',
    needTextErr: '⚠️ Escriu o dicta primer les tasques.',
    generatingStatus: '✨ La IA està organitzant horaris, icones i figures...',
    generateErr: 'No s’han pogut generar les tasques.',
    publishErr: 'Error en publicar.',
    removeSuccess: '🗑️ Figura i tasques eliminades també de l’app del voluntari.',
    removeErr: 'Error en eliminar la figura.',
    saveTplErr: 'Error en desar la plantilla.',
    removeTplErr: 'Error en eliminar la plantilla.',
    templatesTitle: 'Plantilles d’Horari Desades',
    templatesSubtitle: 'Selecciona un voluntari amunt i fes clic a Aplicar per carregar la rutina.',
    applyBtn: 'Aplicar',
    removeTplTitle: 'Eliminar plantilla',
    readySuffix: 'Tasca/ques',
    readyPlansMid: 'Figura/es Llista/es',
    previewSubtitle:
      'Edita l’horari o el títol si vols abans d’enviar a l’app del voluntari o descarregar en PNG.',
    clearPreview: 'Netejar Previsualització',
    sendAllPrefix: 'Enviar Tot al Voluntari',
    horarioPh: 'Horari (opcional, ex: 10-14h)',
    removeTaskTitle: 'Eliminar tasca',
    deleteStepTitle: 'Eliminar aquesta tasca a l’instant per al voluntari',
    removeStepSuccess: '🗑️ Tasca eliminada a l’instant de la figura i del perfil del voluntari.',
    editStepTitle: 'Editar tasca en temps real per al voluntari',
    editCardTitle: 'Editar dia o voluntari de la figura',
    saveChanges: 'Desar',
    editStepSuccess: '✅ Tasca actualitzada en temps real al perfil del voluntari!',
    editCardSuccess: '✅ Figura actualitzada en temps real per al voluntari!',
    taskTitlePh: 'Títol de la tasca',
    openWhatsapp: 'Obrir WhatsApp',
    pngReadyHint:
      'Imatge PNG llesta per enviar per WhatsApp (arrossega, copia amb el botó dret o adjunta el fitxer descarregat).',
    downloadPng: 'Descarregar PNG',
    preparing: 'Preparant...',
    sendToVol: 'Enviar al Voluntari',
    sentTitle: '📡 Figures Enviades als Voluntaris (Seguiment en Temps Real)',
    sentDesc:
      'Tan bon punt el voluntari marqui la casella a la seva app, l’estat canvia a ✅ Feta automàticament.',
    liveProgress: 'Progrés en temps real:',
    doneBadge: 'Feta',
    pendingBadge: 'Pendent',
    cloneTitle: 'Duplicar planificació per a un altre dia/voluntari',
    allOpt: 'Tothom',
    dayPh: 'Dia (ex: Dimarts 17)',
    createCopy: 'Crear còpia',
    cancel: 'Cancel·lar',
    tplNamePh: 'Nom de la plantilla (ex: Cuina estàndard)',
    save: 'Desar',
    duplicateBtn: 'Duplicar',
    templateBtn: 'Plantilla',
    confirmBtn: 'Confirmar',
    noBtn: 'No',
    whatsappTitle: 'Enviar figura directament per WhatsApp',
    shareSuccess: '✅ Imatge enviada per compartir! Selecciona WhatsApp.',
    pngGenerateErr: 'No s’ha pogut generar la imatge PNG de la figura.',
    generalCat: 'General',
    peakError:
      'Els servidors d’IA tenen un pic temporal de demanda (error 503). Espera uns segons i torna-ho a provar.',
  },
};

async function readAiJsonResponse<T>(resp: Response): Promise<T & { error?: string }> {
  const raw = await resp.text();
  try {
    const parsed = JSON.parse(raw) as T & { error?: unknown };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim().startsWith('{')) {
      try {
        const inner = JSON.parse(parsed.error) as {
          error?: { code?: number; status?: string; message?: string };
        };
        const code = inner.error?.code;
        if (code === 503 || resp.status === 503) {
          return {
            ...parsed,
            error:
              'Os servidores de IA estão com pico temporário de demanda (erro 503). Aguarde alguns segundos e tente novamente.',
          };
        }
        if (inner.error?.message) {
          return { ...parsed, error: inner.error.message };
        }
      } catch {
        // Keep parsed.error as string
      }
    }
    return parsed as T & { error?: string };
  } catch {
    if (resp.status === 503) {
      throw new Error(
        'Os servidores de IA estão com pico temporário de demanda (503). Aguarde alguns segundos e tente novamente.'
      );
    }
    const cleanText = raw
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
    throw new Error(
      cleanText
        ? `Erro HTTP ${resp.status} no servidor de IA (${cleanText}).`
        : `Erro HTTP ${resp.status} ao comunicar com o servidor de IA.`
    );
  }
}

const ARROWS_DOWN_SVG = (
  <svg
    width="16"
    height="18"
    viewBox="0 0 16 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="8" y1="2" x2="8" y2="15" />
    <polyline points="3,10 8,15 13,10" />
  </svg>
);

export const AdminAiTab: React.FC<AdminAiTabProps> = ({
  volunteers,
  tasks,
  publishedPlannings,
  planTemplates,
  lang = 'pt',
  onReload,
}) => {
  const tx = (k: string) => AI_TRAD[lang]?.[k] || AI_TRAD.pt[k] || k;
  const volTr = (k: keyof typeof TRANSLATIONS.pt) =>
    TRANSLATIONS[lang]?.[k] ?? TRANSLATIONS.pt[k] ?? String(k);

  const [selectedVolunteer, setSelectedVolunteer] = useState<string>('');
  const [dayLabel, setDayLabel] = useState<string>(() => getDefaultAiDayLabel(lang));
  const [dateIso, setDateIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [promptInput, setPromptInput] = useState<string>('');
  const [generatedPlans, setGeneratedPlans] = useState<GeneratedPlan[]>([]);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmDelPlanId, setConfirmDelPlanId] = useState<string | null>(null);
  const [clonePlanId, setClonePlanId] = useState<string | null>(null);
  const [cloneTargetVol, setCloneTargetVol] = useState<string>('');
  const [cloneDateIso, setCloneDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [cloneDayLabel, setCloneDayLabel] = useState<string>(() => getDefaultAiDayLabel(lang));
  const [saveTplPlanId, setSaveTplPlanId] = useState<string | null>(null);
  const [tplNameInput, setTplNameInput] = useState<string>('');
  const [deletingStepKey, setDeletingStepKey] = useState<string | null>(null);
  const [editingStepKey, setEditingStepKey] = useState<string | null>(null);
  const [editStepHorario, setEditStepHorario] = useState<string>('');
  const [editStepTitulo, setEditStepTitulo] = useState<string>('');
  const [savingEditStep, setSavingEditStep] = useState<boolean>(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editPlanDay, setEditPlanDay] = useState<string>('');
  const [editPlanVol, setEditPlanVol] = useState<string>('');
  const [savingEditPlan, setSavingEditPlan] = useState<boolean>(false);
  const [sharingWaKey, setSharingWaKey] = useState<string | null>(null);
  const [waShareNotice, setWaShareNotice] = useState<{
    key: string;
    ok: boolean;
    msg: string;
    waUrl?: string;
    previewUrl?: string;
    cdnUrl?: string;
    filename?: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const attemptedAdminBackfillRef = useRef<Set<string>>(new Set());
  const pngCacheRef = useRef<
    Map<
      string,
      {
        signature: string;
        blob: Blob;
        filename: string;
        previewUrl: string;
        cdnUrl?: string;
      }
    >
  >(new Map());

  const prevLangRef = useRef<LangCode>(lang);

  useEffect(() => {
    const cache = pngCacheRef.current;
    return () => {
      cache.forEach((entry) => URL.revokeObjectURL(entry.previewUrl));
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (prevLangRef.current === lang) return;
    const prevLang = prevLangRef.current;
    prevLangRef.current = lang;
    const prevDefault = getDefaultAiDayLabel(prevLang);
    const nextDefault = getDefaultAiDayLabel(lang);
    const translatedDayFromPlans = generatedPlans.find(
      (p) => p.dayLabelTranslations?.[lang]
    )?.dayLabelTranslations?.[lang];

    setDayLabel((curr) => {
      if (translatedDayFromPlans) return translatedDayFromPlans;
      if (!curr.trim() || curr === prevDefault) return nextDefault;
      return curr;
    });
  }, [lang, generatedPlans]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (mounted) setAiOnline(Boolean(d && d.ok));
      })
      .catch(() => {
        if (mounted) setAiOnline(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const missing = publishedPlannings.filter((plan) => {
      if (!planNeedsAiTranslation(plan)) return false;
      const sig = `${plan.id}:${plan.dayLabel || ''}:${(plan.steps || []).map((s) => s.titulo).join('|')}`;
      return !attemptedAdminBackfillRef.current.has(sig);
    });
    if (missing.length === 0) return;

    missing.forEach((plan) => {
      const sig = `${plan.id}:${plan.dayLabel || ''}:${(plan.steps || []).map((s) => s.titulo).join('|')}`;
      attemptedAdminBackfillRef.current.add(sig);
    });

    let active = true;
    void fetch('/api/ai/parse-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'translate',
        plans: missing.slice(0, 8).map((p) => ({
          id: p.id,
          dayLabel: p.dayLabel || '',
          steps: (p.steps || []).map((s) => ({
            titulo: s.titulo,
            categoria: s.categoria || '',
            descricao: s.descricao || '',
          })),
        })),
      }),
    })
      .then(async (resp) => {
        if (!resp.ok) return null;
        return (await resp.json()) as {
          plans?: Array<{
            id: string;
            dayLabelTranslations?: AiPlanningCardData['dayLabelTranslations'];
            steps?: Array<{
              translations?: AiPlanningCardData['steps'][number]['translations'];
            }>;
          }>;
        };
      })
      .then(async (data) => {
        if (!active || !data || !Array.isArray(data.plans) || data.plans.length === 0) return;
        const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
          'configuracoes'
        ).catch(() => []);
        const row = cfg.find((r) => r.chave === 'ai_plannings');
        let currentList: AiPlanningCardData[] = publishedPlannings;
        if (row?.valor) {
          try {
            const parsed = JSON.parse(row.valor);
            if (Array.isArray(parsed)) currentList = parsed;
          } catch {
            // fallback to prop list
          }
        }
        let changed = false;
        const updatedList = currentList.map((plan) => {
          const trPlan = data.plans?.find((item) => item.id === plan.id);
          if (!trPlan) return plan;
          changed = true;
          return {
            ...plan,
            dayLabelTranslations: trPlan.dayLabelTranslations || plan.dayLabelTranslations,
            steps: (plan.steps || []).map((st, idx) => ({
              ...st,
              translations: trPlan.steps?.[idx]?.translations || st.translations,
            })),
          };
        });
        if (changed && active) {
          await upsertConfigKey('ai_plannings', JSON.stringify(updatedList.slice(0, 40)));
          await onReload();
        }
      })
      .catch(() => {
        // Silent retry guard
      });

    return () => {
      active = false;
    };
  }, [publishedPlannings, onReload]);

  const handleUseExample = () => {
    if (selectedVolunteer) {
      setPromptInput(
        '10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina'
      );
    } else {
      setPromptInput(
        'Diego 10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina. Junior 10-13h Exteriores, 13h Lavar y secar ollas, 15-17h Programar.'
      );
    }
  };

  const handleToggleVoice = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus({
        ok: false,
        msg: tx('voiceNotSupported'),
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimePref = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimePref
        ? new MediaRecorder(stream, { mimeType: mimePref })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setStatus({ ok: true, msg: tx('listening') });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        setIsRecording(false);
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
          mediaStreamRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) {
          setStatus({ ok: false, msg: tx('audioShort') });
          return;
        }
        setStatus({ ok: true, msg: tx('transcribing') });
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => {
              const res = String(fr.result || '');
              resolve(res.includes(',') ? res.split(',')[1] : res);
            };
            fr.onerror = () => reject(fr.error);
            fr.readAsDataURL(blob);
          });
          const resp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const data = await readAiJsonResponse<{ text?: string }>(resp);
          if (!resp.ok) {
            throw new Error(data.error || `Erro HTTP ${resp.status}`);
          }
          if (data.text) {
            setPromptInput((prev) =>
              prev.trim() ? `${prev.trim()}\n${data.text}` : String(data.text)
            );
          }
          setStatus({
            ok: true,
            msg: tx('transcribedOk'),
          });
        } catch (err) {
          setStatus({
            ok: false,
            msg: `❌ ${err instanceof Error ? err.message : tx('transcribeErr')}`,
          });
        }
      };

      recorder.start();
    } catch {
      setIsRecording(false);
      setStatus({
        ok: false,
        msg: tx('micPermissionErr'),
      });
    }
  };

  const handleGenerate = async () => {
    const txt = promptInput.trim();
    if (!txt) {
      setStatus({ ok: false, msg: tx('needTextErr') });
      return;
    }
    const labelToUse = dayLabel.trim() || getDefaultAiDayLabel(lang);
    setIsGenerating(true);
    setStatus({ ok: true, msg: tx('generatingStatus') });

    try {
      const volNames = volunteers.map((v) => v.nome || v.name).filter(Boolean) as string[];
      const callParseApi = () =>
        fetch('/api/ai/parse-tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: txt,
            volunteers: volNames,
            dayLabel: labelToUse,
            selectedVolunteer,
            lang,
          }),
        });

      let resp = await callParseApi();
      if (resp.status === 503 || resp.status === 504) {
        setStatus({
          ok: true,
          msg:
            lang === 'es'
              ? '⏳ Pico temporal en la IA — reintentando automáticamente...'
              : lang === 'en'
              ? '⏳ Temporary AI demand spike — retrying automatically...'
              : lang === 'ca'
              ? '⏳ Pic temporal a la IA — tornant-ho a provar automàticament...'
              : '⏳ Pico temporário na IA — tentando novamente automaticamente...',
        });
        await new Promise((r) => setTimeout(r, 1800));
        resp = await callParseApi();
      }

      const data = await readAiJsonResponse<{
        dayLabel?: string;
        dayLabelTranslations?: MultilingualTextMap;
        plans?: GeneratedPlan[];
      }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      const nextPlans = (Array.isArray(data.plans) ? data.plans : []).map((p) => ({
        ...p,
        dayLabelTranslations: data.dayLabelTranslations || p.dayLabelTranslations,
      }));
      if (data.dayLabelTranslations?.[lang]) {
        setDayLabel(data.dayLabelTranslations[lang]!);
      } else if (data.dayLabel) {
        setDayLabel(data.dayLabel);
      }
      setGeneratedPlans(nextPlans);
      const total = nextPlans.reduce((acc, p) => acc + p.tasks.length, 0);
      setStatus({
        ok: true,
        msg:
          lang === 'es'
            ? `✅ ¡${nextPlans.length} figura(s) y ${total} tarea(s) generadas! Revisa los horarios y envíalas a la app.`
            : lang === 'en'
            ? `✅ ${nextPlans.length} card(s) and ${total} task(s) generated! Check the schedule and send to the app.`
            : lang === 'ca'
            ? `✅ ${nextPlans.length} figura/es i ${total} tasca/ques generades! Revisa els horaris i envia-les a l’app.`
            : `✅ ${nextPlans.length} figura(s) e ${total} tarefa(s) geradas! Confira os horários e envie para o app.`,
      });
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('generateErr')}`,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const resolveExactVolunteer = (name: string): string | null => {
    const n = normalizeText(name);
    if (!n || n === 'todos') return null;
    const match = volunteers.find((v) => normalizeText(v.nome || v.name) === n);
    return match ? match.nome || match.name || name : name;
  };

  const parseHourBounds = (horario: string): { inicio: string | null; fim: string | null } => {
    const m = horario.match(/(\d{1,2}(?::\d{2})?)\s*[-a]\s*(\d{1,2}(?::\d{2})?)/i);
    if (m) {
      const fmt = (raw: string) => {
        if (raw.includes(':')) return raw.padStart(5, '0');
        return `${raw.padStart(2, '0')}:00`;
      };
      return { inicio: fmt(m[1]), fim: fmt(m[2]) };
    }
    const single = horario.match(/(\d{1,2}(?::\d{2})?)/);
    if (single) {
      const raw = single[1];
      const f = raw.includes(':') ? raw.padStart(5, '0') : `${raw.padStart(2, '0')}:00`;
      return { inicio: f, fim: null };
    }
    return { inicio: null, fim: null };
  };

  const publishPlansList = async (
    plansToPublish: GeneratedPlan[],
    overrideDateIso?: string,
    overrideDayLabel?: string
  ) => {
    const dataIso = overrideDateIso || dateIso || new Date().toISOString().slice(0, 10);
    const labelFinal = (overrideDayLabel ?? dayLabel).trim() || getDefaultAiDayLabel(lang);
    setIsPublishing(true);
    try {
      let count = 0;
      const newCards: AiPlanningCardData[] = [];

      for (const plan of plansToPublish) {
        const respName = resolveExactVolunteer(plan.volunteer);
        const manualDayChanged =
          Boolean(overrideDayLabel?.trim()) ||
          (Boolean(labelFinal) && labelFinal !== (plan.dayLabelTranslations?.[lang]?.trim() || ''));
        const resolvedDayLabel =
          overrideDayLabel?.trim() ||
          labelFinal ||
          plan.dayLabelTranslations?.[lang]?.trim() ||
          getDefaultAiDayLabel(lang);
        const normalizedDayTranslations: MultilingualTextMap =
          plan.dayLabelTranslations && !manualDayChanged
            ? plan.dayLabelTranslations
            : {
                pt: translateDayLabelFallback(resolvedDayLabel, 'pt'),
                es: translateDayLabelFallback(resolvedDayLabel, 'es'),
                en: translateDayLabelFallback(resolvedDayLabel, 'en'),
                ca: translateDayLabelFallback(resolvedDayLabel, 'ca'),
              };
        normalizedDayTranslations[lang] = resolvedDayLabel;

        const validTasks = plan.tasks.filter(
          (tk) => resolveLocalizedStep(tk, lang).titulo.length > 0
        );
        const steps = await Promise.all(
          validTasks.map(async (task, i) => {
            const loc = resolveLocalizedStep(task, lang);
            const baseTitle = loc.titulo || task.titulo.trim();
            const baseCat = loc.categoria || task.categoria || tx('generalCat');
            const baseDesc = loc.descricao || task.descricao || '';
            const horario = (task.horario || '').trim();
            const tituloSaved = horario ? `${horario} · ${baseTitle}` : baseTitle;
            const vis = getTaskVisual(baseTitle, baseCat, task.iconKey);
            const bounds = parseHourBounds(horario);

            const createdRows = await postSeguro<Task>('tarefas', {
              titulo: tituloSaved,
              categoria: baseCat || vis.catAuto || null,
              responsavel: respName,
              data_limite: dataIso,
              data: dataIso,
              hora_inicio: bounds.inicio,
              hora_fim: bounds.fim,
              descricao: baseDesc || vis.descAuto || null,
              status: 'pendente',
              concluida: false,
            });
            const createdId =
              Array.isArray(createdRows) && createdRows[0] ? createdRows[0].id : null;
            return {
              taskId: createdId,
              horario,
              titulo: baseTitle,
              categoria: baseCat || vis.catAuto || tx('generalCat'),
              iconKey: vis.key || task.iconKey || 'general',
              descricao: baseDesc || vis.descAuto || '',
              paletteIdx: i % PLAN_STEP_PALETTE.length,
              translations: task.translations,
            };
          })
        );
        count += steps.length;
        if (steps.length > 0) {
          newCards.push({
            id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dayLabel: resolvedDayLabel,
            dayLabelTranslations: normalizedDayTranslations,
            date: dataIso,
            volunteer: respName || 'Todos',
            createdAt: new Date().toISOString(),
            steps,
          });
        }
      }

      if (newCards.length > 0) {
        const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
          'configuracoes'
        ).catch(() => []);
        const row = cfg.find((r) => r.chave === 'ai_plannings');
        let existing: AiPlanningCardData[] = [];
        if (row?.valor) {
          try {
            const parsed = JSON.parse(row.valor);
            if (Array.isArray(parsed)) existing = parsed;
          } catch {
            // Keep empty
          }
        }
        const merged = [...newCards, ...existing].slice(0, 40);
        await upsertConfigKey('ai_plannings', JSON.stringify(merged));
        newCards.forEach((card) => {
          void sendPushNotification({
            targetType: card.volunteer === 'Todos' ? 'group' : 'individual',
            volunteerName: card.volunteer,
            title: 'KMC Barcelona · Novas atividades',
            body: `${card.dayLabel || 'Planejamento'}: ${card.steps.length} atividade(s) publicada(s).`,
            url: '/voluntario',
            tag: `kmc-tasks-${card.volunteer}`,
          });
        });
      }

      setStatus({
        ok: true,
        msg:
          lang === 'es'
            ? `🚀 ¡Figuras + ${count} tarea(s) enviadas a la app! Cuando el voluntario marque la casilla, lo verás aquí en tiempo real.`
            : lang === 'en'
            ? `🚀 Cards + ${count} task(s) sent to the app! You will see live updates here as volunteers check them off.`
            : lang === 'ca'
            ? `🚀 Figures + ${count} tasca/ques enviades a l’app! Quan el voluntari marqui la casella, ho veuràs aquí en temps real.`
            : `🚀 Figuras + ${count} tarefa(s) enviadas para o app! Quando o voluntário marcar a caixinha, você verá aqui em tempo real.`,
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('publishErr')}`,
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeletePublishedPlan = async (planId: string) => {
    setConfirmDelPlanId(null);
    try {
      const target = publishedPlannings.find((p) => p.id === planId);
      if (target && Array.isArray(target.steps)) {
        const idsToDelete = new Set<string>();
        for (const st of target.steps) {
          if (st.taskId != null && String(st.taskId).trim() !== '') {
            idsToDelete.add(String(st.taskId));
          }
          const matchedRows = findMatchingTasksForStepByVolunteer(st, tasks, target.volunteer);
          matchedRows.forEach((tk) => idsToDelete.add(String(tk.id)));
        }
        await Promise.all(
          Array.from(idsToDelete).map((tid) =>
            deleteRow('tarefas', tid, { skipPlanCleanup: true }).catch(() => {})
          )
        );
      }

      const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
        'configuracoes'
      ).catch(() => []);
      const row = cfg.find((r) => r.chave === 'ai_plannings');
      let latestList: AiPlanningCardData[] = publishedPlannings;
      if (row?.valor) {
        try {
          const parsed = JSON.parse(row.valor);
          if (Array.isArray(parsed)) latestList = parsed;
        } catch {
          // Keep current prop list
        }
      }
      const next = latestList.filter((p) => p.id !== planId);
      await upsertConfigKey('ai_plannings', JSON.stringify(next.slice(0, 40)));
      setStatus({
        ok: true,
        msg: tx('removeSuccess'),
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('removeErr')}`,
      });
    }
  };

  const handleDeleteSingleStep = async (plan: AiPlanningCardData, stepIdx: number) => {
    const step = plan.steps?.[stepIdx];
    if (!step) return;
    const stepKey = `${plan.id}:${stepIdx}`;
    setDeletingStepKey(stepKey);
    try {
      const matchedRows = findMatchingTasksForStepByVolunteer(step, tasks, plan.volunteer);
      const idsToDelete = new Set<string>();
      if (step.taskId != null && String(step.taskId).trim() !== '') {
        idsToDelete.add(String(step.taskId));
      }
      matchedRows.forEach((tk) => idsToDelete.add(String(tk.id)));

      await Promise.all(
        Array.from(idsToDelete).map((tid) =>
          deleteRow('tarefas', tid, { skipPlanCleanup: true }).catch(() => {})
        )
      );

      const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
        'configuracoes'
      ).catch(() => []);
      const row = cfg.find((r) => r.chave === 'ai_plannings');
      let latestList: AiPlanningCardData[] = publishedPlannings;
      if (row?.valor) {
        try {
          const parsed = JSON.parse(row.valor);
          if (Array.isArray(parsed)) latestList = parsed;
        } catch {
          // Keep current prop list
        }
      }

      const updated = latestList
        .map((p) => {
          if (p.id !== plan.id) return p;
          const keptSteps = (p.steps || []).filter((st, idx) => {
            if (idx === stepIdx) return false;
            if (
              step.taskId != null &&
              st.taskId != null &&
              String(st.taskId) === String(step.taskId)
            ) {
              return false;
            }
            return true;
          });
          return { ...p, steps: keptSteps };
        })
        .filter((p) => Array.isArray(p.steps) && p.steps.length > 0);

      await upsertConfigKey('ai_plannings', JSON.stringify(updated.slice(0, 40)));
      setStatus({
        ok: true,
        msg: tx('removeStepSuccess'),
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('removeErr')}`,
      });
    } finally {
      setDeletingStepKey(null);
    }
  };

  const startEditPublishedStep = (
    plan: AiPlanningCardData,
    stepIdx: number,
    localizedTitle: string
  ) => {
    const step = plan.steps?.[stepIdx];
    if (!step) return;
    setEditingPlanId(null);
    setEditingStepKey(`${plan.id}:${stepIdx}`);
    setEditStepHorario(step.horario || '');
    setEditStepTitulo(localizedTitle || step.titulo || '');
  };

  const handleSaveEditedStep = async (plan: AiPlanningCardData, stepIdx: number) => {
    const step = plan.steps?.[stepIdx];
    const cleanTitle = editStepTitulo.trim();
    if (!step || !cleanTitle) return;
    setSavingEditStep(true);
    try {
      const cleanHorario = editStepHorario.trim();
      const baseCat = step.categoria || tx('generalCat');
      const vis = getTaskVisual(cleanTitle, baseCat);
      const nextCat = vis.catAuto || baseCat;
      const nextDesc = vis.descAuto || step.descricao || '';
      const bounds = parseHourBounds(cleanHorario);
      const tituloSaved = cleanHorario ? `${cleanHorario} · ${cleanTitle}` : cleanTitle;
      const respName = plan.volunteer === 'Todos' ? null : resolveExactVolunteer(plan.volunteer);

      const matchedRows = findMatchingTasksForStepByVolunteer(step, tasks, plan.volunteer);
      const idsToPatch = new Set<string>();
      if (step.taskId != null && String(step.taskId).trim() !== '') {
        idsToPatch.add(String(step.taskId));
      }
      matchedRows.forEach((tk) => idsToPatch.add(String(tk.id)));

      let resolvedTaskId: string | number | null = step.taskId ?? null;
      if (idsToPatch.size > 0) {
        await Promise.all(
          Array.from(idsToPatch).map((tid) =>
            patchSeguro('tarefas', tid, {
              titulo: tituloSaved,
              categoria: nextCat,
              hora_inicio: bounds.inicio,
              hora_fim: bounds.fim,
              descricao: nextDesc || null,
            }).catch(() => {})
          )
        );
      } else {
        const createdRows = await postSeguro<Task>('tarefas', {
          titulo: tituloSaved,
          categoria: nextCat || null,
          responsavel: respName,
          data_limite: plan.date || dateIso || new Date().toISOString().slice(0, 10),
          data: plan.date || dateIso || new Date().toISOString().slice(0, 10),
          hora_inicio: bounds.inicio,
          hora_fim: bounds.fim,
          descricao: nextDesc || null,
          status: 'pendente',
          concluida: false,
        });
        if (Array.isArray(createdRows) && createdRows[0]) {
          resolvedTaskId = createdRows[0].id;
        }
      }

      const nextTranslations: MultilingualTaskMap = {
        pt: {
          titulo: lang === 'pt' ? cleanTitle : translateTaskTextFallback(cleanTitle, 'pt', 'titulo'),
          categoria: translateTaskTextFallback(nextCat, 'pt', 'categoria'),
          descricao: translateTaskTextFallback(nextDesc, 'pt', 'descricao'),
        },
        es: {
          titulo: lang === 'es' ? cleanTitle : translateTaskTextFallback(cleanTitle, 'es', 'titulo'),
          categoria: translateTaskTextFallback(nextCat, 'es', 'categoria'),
          descricao: translateTaskTextFallback(nextDesc, 'es', 'descricao'),
        },
        en: {
          titulo: lang === 'en' ? cleanTitle : translateTaskTextFallback(cleanTitle, 'en', 'titulo'),
          categoria: translateTaskTextFallback(nextCat, 'en', 'categoria'),
          descricao: translateTaskTextFallback(nextDesc, 'en', 'descricao'),
        },
        ca: {
          titulo: lang === 'ca' ? cleanTitle : translateTaskTextFallback(cleanTitle, 'ca', 'titulo'),
          categoria: translateTaskTextFallback(nextCat, 'ca', 'categoria'),
          descricao: translateTaskTextFallback(nextDesc, 'ca', 'descricao'),
        },
      };

      const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
        'configuracoes'
      ).catch(() => []);
      const row = cfg.find((r) => r.chave === 'ai_plannings');
      let latestList: AiPlanningCardData[] = publishedPlannings;
      if (row?.valor) {
        try {
          const parsed = JSON.parse(row.valor);
          if (Array.isArray(parsed)) latestList = parsed;
        } catch {
          // Keep prop list
        }
      }

      const updatedList = latestList.map((p) => {
        if (p.id !== plan.id) return p;
        return {
          ...p,
          steps: (p.steps || []).map((st, idx) => {
            const sameByTaskId =
              step.taskId != null &&
              st.taskId != null &&
              String(st.taskId) === String(step.taskId);
            if (idx !== stepIdx && !sameByTaskId) return st;
            return {
              ...st,
              taskId: resolvedTaskId ?? st.taskId,
              horario: cleanHorario,
              titulo: cleanTitle,
              categoria: nextCat,
              iconKey: vis.key || st.iconKey || 'general',
              descricao: nextDesc,
              translations: nextTranslations,
            };
          }),
        };
      });

      await upsertConfigKey('ai_plannings', JSON.stringify(updatedList.slice(0, 40)));
      pngCacheRef.current.delete(plan.id);
      setEditingStepKey(null);
      setStatus({ ok: true, msg: tx('editStepSuccess') });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('publishErr')}`,
      });
    } finally {
      setSavingEditStep(false);
    }
  };

  const startEditPublishedPlan = (plan: AiPlanningCardData) => {
    setEditingStepKey(null);
    setClonePlanId(null);
    setSaveTplPlanId(null);
    setEditingPlanId(plan.id);
    setEditPlanDay(resolveLocalizedDayLabel(plan, lang) || getDefaultAiDayLabel(lang));
    setEditPlanVol(plan.volunteer === 'Todos' ? '' : plan.volunteer);
  };

  const handleSaveEditedPlanHeader = async (plan: AiPlanningCardData) => {
    const cleanDay = editPlanDay.trim() || getDefaultAiDayLabel(lang);
    const resolvedVol = editPlanVol.trim() ? resolveExactVolunteer(editPlanVol.trim()) || editPlanVol.trim() : 'Todos';
    setSavingEditPlan(true);
    try {
      const respName = resolvedVol === 'Todos' ? null : resolvedVol;
      if (normalizeText(resolvedVol) !== normalizeText(plan.volunteer)) {
        const idsToPatch = new Set<string>();
        for (const st of plan.steps || []) {
          if (st.taskId != null && String(st.taskId).trim() !== '') {
            idsToPatch.add(String(st.taskId));
          }
          const matchedRows = findMatchingTasksForStepByVolunteer(st, tasks, plan.volunteer);
          matchedRows.forEach((tk) => idsToPatch.add(String(tk.id)));
        }
        await Promise.all(
          Array.from(idsToPatch).map((tid) =>
            patchSeguro('tarefas', tid, { responsavel: respName }).catch(() => {})
          )
        );
      }

      const nextDayTranslations: MultilingualTextMap = {
        pt: lang === 'pt' ? cleanDay : translateDayLabelFallback(cleanDay, 'pt'),
        es: lang === 'es' ? cleanDay : translateDayLabelFallback(cleanDay, 'es'),
        en: lang === 'en' ? cleanDay : translateDayLabelFallback(cleanDay, 'en'),
        ca: lang === 'ca' ? cleanDay : translateDayLabelFallback(cleanDay, 'ca'),
      };

      const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
        'configuracoes'
      ).catch(() => []);
      const row = cfg.find((r) => r.chave === 'ai_plannings');
      let latestList: AiPlanningCardData[] = publishedPlannings;
      if (row?.valor) {
        try {
          const parsed = JSON.parse(row.valor);
          if (Array.isArray(parsed)) latestList = parsed;
        } catch {
          // Keep prop list
        }
      }

      const updatedList = latestList.map((p) =>
        p.id === plan.id
          ? {
              ...p,
              dayLabel: cleanDay,
              dayLabelTranslations: nextDayTranslations,
              volunteer: resolvedVol,
            }
          : p
      );

      await upsertConfigKey('ai_plannings', JSON.stringify(updatedList.slice(0, 40)));
      pngCacheRef.current.delete(plan.id);
      setEditingPlanId(null);
      setStatus({ ok: true, msg: tx('editCardSuccess') });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('publishErr')}`,
      });
    } finally {
      setSavingEditPlan(false);
    }
  };

  const handleOpenClone = (plan: AiPlanningCardData) => {
    setSaveTplPlanId(null);
    setConfirmDelPlanId(null);
    setClonePlanId(plan.id);
    setCloneTargetVol(plan.volunteer === 'Todos' ? '' : plan.volunteer);
    setCloneDateIso(dateIso || new Date().toISOString().slice(0, 10));
    setCloneDayLabel(resolveLocalizedDayLabel(plan, lang) || getDefaultAiDayLabel(lang));
  };

  const handleConfirmClone = async (plan: AiPlanningCardData) => {
    const originalLocalizedDay = resolveLocalizedDayLabel(plan, lang);
    const sameDay = cloneDayLabel.trim() === originalLocalizedDay;
    const clonedPlan: GeneratedPlan = {
      volunteer: cloneTargetVol.trim() || 'Todos',
      dayLabelTranslations: sameDay
        ? plan.dayLabelTranslations
        : plan.dayLabelTranslations
        ? { ...plan.dayLabelTranslations, [lang]: cloneDayLabel.trim() }
        : undefined,
      tasks: (plan.steps || []).map((st) => ({
        horario: st.horario || '',
        titulo: st.titulo || '',
        categoria: st.categoria || tx('generalCat'),
        iconKey: st.iconKey || 'general',
        descricao: st.descricao || '',
        translations: st.translations,
      })),
    };
    setClonePlanId(null);
    await publishPlansList([clonedPlan], cloneDateIso, cloneDayLabel);
  };

  const handleOpenSaveTemplate = (plan: AiPlanningCardData) => {
    setClonePlanId(null);
    setConfirmDelPlanId(null);
    setSaveTplPlanId(plan.id);
    const localizedDay = resolveLocalizedDayLabel(plan, lang);
    setTplNameInput(localizedDay ? `${localizedDay} (${plan.volunteer})` : `${tx('templateBtn')} ${plan.volunteer}`);
  };

  const handleConfirmSaveTemplate = async (plan: AiPlanningCardData) => {
    const name = tplNameInput.trim();
    if (!name) return;
    try {
      const nextTpl: AiPlanTemplate = {
        id: `tpl-${Date.now()}`,
        name,
        dayLabel: plan.dayLabel,
        dayLabelTranslations: plan.dayLabelTranslations,
        createdAt: new Date().toISOString(),
        steps: (plan.steps || []).map((st) => ({
          horario: st.horario || '',
          titulo: st.titulo,
          categoria: st.categoria,
          iconKey: st.iconKey,
          descricao: st.descricao,
          paletteIdx: st.paletteIdx,
          translations: st.translations,
        })),
      };
      const updated = [nextTpl, ...planTemplates].slice(0, 20);
      await upsertConfigKey('ai_plan_templates', JSON.stringify(updated));
      setSaveTplPlanId(null);
      setTplNameInput('');
      setStatus({
        ok: true,
        msg:
          lang === 'es'
            ? `✅ ¡Plantilla "${name}" guardada para reutilizar!`
            : lang === 'en'
            ? `✅ Template "${name}" saved for reuse!`
            : lang === 'ca'
            ? `✅ Plantilla "${name}" desada per reutilitzar!`
            : `✅ Modelo "${name}" salvo para reutilização!`,
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('saveTplErr')}`,
      });
    }
  };

  const handleApplyTemplate = (tpl: AiPlanTemplate) => {
    const targetVol = selectedVolunteer.trim() || 'Todos';
    const nextPlan: GeneratedPlan = {
      volunteer: targetVol,
      dayLabelTranslations: tpl.dayLabelTranslations,
      tasks: (tpl.steps || []).map((st) => ({
        horario: st.horario || '',
        titulo: st.titulo || '',
        categoria: st.categoria || tx('generalCat'),
        iconKey: st.iconKey || 'general',
        descricao: st.descricao || '',
        translations: st.translations,
      })),
    };
    const localizedTplDay = resolveLocalizedDayLabel(tpl, lang);
    if (localizedTplDay) setDayLabel(localizedTplDay);
    setGeneratedPlans([nextPlan]);
    setStatus({
      ok: true,
      msg:
        lang === 'es'
          ? `✅ Plantilla "${tpl.name}" cargada para ${targetVol}. Ajusta si hace falta y pulsa Enviar.`
          : lang === 'en'
          ? `✅ Template "${tpl.name}" loaded for ${targetVol}. Adjust if needed and click Send.`
          : lang === 'ca'
          ? `✅ Plantilla "${tpl.name}" carregada per a ${targetVol}. Ajusta si cal i prem Envia.`
          : `✅ Modelo "${tpl.name}" carregado na prévia para ${targetVol}. Ajuste se precisar e clique em Enviar.`,
    });
  };

  const handleDeleteTemplate = async (tplId: string) => {
    try {
      const next = planTemplates.filter((t) => t.id !== tplId);
      await upsertConfigKey('ai_plan_templates', JSON.stringify(next));
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('removeTplErr')}`,
      });
    }
  };

  const updateStepField = (
    pIdx: number,
    tIdx: number,
    field: 'horario' | 'titulo',
    value: string
  ) => {
    setGeneratedPlans((prev) =>
      prev.map((plan, i) => {
        if (i !== pIdx) return plan;
        return {
          ...plan,
          tasks: plan.tasks.map((tk, j) => {
            if (j !== tIdx) return tk;
            if (field === 'titulo') {
              const baseCat = tk.categoria || tx('generalCat');
              const baseDesc = tk.descricao || '';
              const nextTranslations: MultilingualTaskMap = {
                pt: {
                  titulo: lang === 'pt' ? value : translateTaskTextFallback(value, 'pt', 'titulo'),
                  categoria: translateTaskTextFallback(baseCat, 'pt', 'categoria'),
                  descricao: translateTaskTextFallback(baseDesc, 'pt', 'descricao'),
                },
                es: {
                  titulo: lang === 'es' ? value : translateTaskTextFallback(value, 'es', 'titulo'),
                  categoria: translateTaskTextFallback(baseCat, 'es', 'categoria'),
                  descricao: translateTaskTextFallback(baseDesc, 'es', 'descricao'),
                },
                en: {
                  titulo: lang === 'en' ? value : translateTaskTextFallback(value, 'en', 'titulo'),
                  categoria: translateTaskTextFallback(baseCat, 'en', 'categoria'),
                  descricao: translateTaskTextFallback(baseDesc, 'en', 'descricao'),
                },
                ca: {
                  titulo: lang === 'ca' ? value : translateTaskTextFallback(value, 'ca', 'titulo'),
                  categoria: translateTaskTextFallback(baseCat, 'ca', 'categoria'),
                  descricao: translateTaskTextFallback(baseDesc, 'ca', 'descricao'),
                },
              };
              return { ...tk, titulo: value, translations: nextTranslations };
            }
            return { ...tk, [field]: value };
          }),
        };
      })
    );
  };

  const removeStep = (pIdx: number, tIdx: number) => {
    setGeneratedPlans((prev) =>
      prev
        .map((plan, i) =>
          i === pIdx
            ? { ...plan, tasks: plan.tasks.filter((_, j) => j !== tIdx) }
            : plan
        )
        .filter((plan) => plan.tasks.length > 0)
    );
  };

  const findVolunteerPhone = (volunteerName: string): string => {
    const norm = normalizeText(volunteerName);
    if (!norm || norm === 'todos') return '';
    const match = volunteers.find((v) => normalizeText(v.nome || v.name) === norm);
    return (match?.telefone || match?.whatsapp || '').trim();
  };

  const openExternalWhatsAppTab = (url: string) => {
    openWhatsAppDirect(url);
  };

  const getPlanSignature = (plan: ExportablePlan, customDay?: string): string => {
    const dayText = customDay || plan.dayLabel || getDefaultAiDayLabel(lang);
    const steps = plan.tasks || plan.steps || [];
    return JSON.stringify({
      l: lang,
      v: plan.volunteer || '',
      d: dayText,
      s: steps.map((st) => [st.horario || '', st.titulo || '', st.iconKey || '']),
    });
  };

  const getOrCreatePlanPng = async (
    cardKey: string,
    plan: ExportablePlan,
    customDay?: string,
    uploadToCdn = false
  ): Promise<{ blob: Blob; filename: string; previewUrl: string; cdnUrl?: string }> => {
    const signature = getPlanSignature(plan, customDay);
    const cached = pngCacheRef.current.get(cardKey);
    if (cached && cached.signature === signature) {
      if (uploadToCdn && !cached.cdnUrl) {
        try {
          const cdnUrl = await uploadAiPlanImage(cached.blob, cached.filename);
          const updated = { ...cached, cdnUrl };
          pngCacheRef.current.set(cardKey, updated);
          return updated;
        } catch {
          return cached;
        }
      }
      return cached;
    }
    const { blob, filename } = await renderAiPlanPngBlob(plan, customDay, lang);
    const previewUrl = URL.createObjectURL(blob);
    if (cached) {
      URL.revokeObjectURL(cached.previewUrl);
    }
    let cdnUrl: string | undefined;
    if (uploadToCdn) {
      try {
        cdnUrl = await uploadAiPlanImage(blob, filename);
      } catch {
        // Keep local PNG preview/download if CDN upload fails
      }
    }
    const entry = { signature, blob, filename, previewUrl, cdnUrl };
    pngCacheRef.current.set(cardKey, entry);
    return entry;
  };

  const prewarmPlanPng = (cardKey: string, plan: ExportablePlan, customDay?: string) => {
    void getOrCreatePlanPng(cardKey, plan, customDay, false).catch(() => {});
  };

  const handleSendPlanWhatsApp = async (
    cardKey: string,
    plan: ExportablePlan,
    customDay?: string
  ) => {
    setSharingWaKey(cardKey);
    setWaShareNotice(null);
    const dayText = customDay || plan.dayLabel || getDefaultAiDayLabel(lang);
    const volLabel = (plan.volunteer || '').trim();
    const phone = findVolunteerPhone(volLabel);
    const alreadyContacted = phone ? hasContactedWhatsApp(phone) : false;
    const planTasks = (plan.tasks || plan.steps || []).map((st) => ({
      horario: st.horario || '',
      titulo: st.titulo || '',
    }));
    const volunteerAppUrl =
      !alreadyContacted && typeof window !== 'undefined'
        ? `${window.location.origin}/voluntario?inicio=1`
        : '';

    try {
      const { blob, filename, previewUrl, cdnUrl } = await getOrCreatePlanPng(
        cardKey,
        plan,
        dayText,
        true
      );
      const formattedMessage = buildAiPlanWhatsAppMessage({
        volunteerName: volLabel,
        dayLabel: dayText,
        tasks: planTasks,
        imageUrl: cdnUrl,
        volunteerAppUrl,
        lang,
      });
      const waUrl = buildWhatsAppShareUrl(phone, formattedMessage);
      const imageFile = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [imageFile] })
      ) {
        try {
          await navigator.share({
            files: [imageFile],
            title: `${volLabel || tx('allOpt')} · ${dayText}`,
            text: formattedMessage,
          });
          if (phone) markWhatsAppContacted(phone);
          setWaShareNotice({
            key: cardKey,
            ok: true,
            msg: tx('shareSuccess'),
            waUrl,
            previewUrl,
            cdnUrl,
            filename,
          });
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            return;
          }
          // Fall through to clipboard / PNG preview fallback
        }
      }

      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          openExternalWhatsAppTab(waUrl);
          if (phone) markWhatsAppContacted(phone);
          setWaShareNotice({
            key: cardKey,
            ok: true,
            msg:
              lang === 'es'
                ? phone
                  ? `✅ ¡Mensaje con URL de la imagen enviado a WhatsApp e imagen PNG copiada! En el chat de ${volLabel}, puedes pulsar Ctrl+V (o ⌘+V) si deseas adjuntar también el archivo.`
                  : '✅ ¡Mensaje con URL de la imagen abierto en WhatsApp e imagen PNG copiada! Elige el contacto y envía (o pulsa Ctrl+V para pegar el archivo).'
                : lang === 'en'
                ? phone
                  ? `✅ Message with image URL opened in WhatsApp and PNG copied! In ${volLabel}'s chat you can also press Ctrl+V (or ⌘+V) to attach the file.`
                  : '✅ Message with image URL opened in WhatsApp and PNG copied! Select the contact and send (or press Ctrl+V to paste the file).'
                : lang === 'ca'
                ? phone
                  ? `✅ Missatge amb la URL de la imatge obert a WhatsApp i imatge PNG copiada! Al xat de ${volLabel}, també pots prémer Ctrl+V (o ⌘+V) per adjuntar el fitxer.`
                  : '✅ Missatge amb la URL de la imatge obert a WhatsApp i imatge PNG copiada! Tria el contacte i envia (o prem Ctrl+V per enganxar el fitxer).'
                : phone
                ? `✅ Mensagem com link da figura aberta no WhatsApp de ${volLabel} e imagem PNG copiada! Se quiser, aperte Ctrl+V (ou ⌘+V) para colar também o arquivo.`
                : '✅ Mensagem com link da figura aberta no WhatsApp e imagem PNG copiada! Escolha o contato e envie (ou aperte Ctrl+V para colar o arquivo).',
            waUrl,
            previewUrl,
            cdnUrl,
            filename,
          });
          return;
        } catch {
          // Fall through to opening WhatsApp with formatted text + CDN image URL & PNG download
        }
      }

      if (cdnUrl) {
        openExternalWhatsAppTab(waUrl);
        if (phone) markWhatsAppContacted(phone);
      } else {
        triggerBlobDownload(blob, filename);
      }
      setWaShareNotice({
        key: cardKey,
        ok: true,
        msg: cdnUrl
          ? lang === 'es'
            ? '✅ Mensaje formateado con la URL pública de la imagen abierto en WhatsApp para vista previa.'
            : lang === 'en'
            ? '✅ Formatted message with public image URL opened in WhatsApp for preview.'
            : lang === 'ca'
            ? '✅ Missatge formatat amb la URL pública de la imatge obert a WhatsApp per previsualitzar.'
            : '✅ Mensagem formatada com a URL pública da imagem aberta no WhatsApp para pré-visualização.'
          : lang === 'es'
          ? `📥 Figura PNG descargada (${filename}). Haz clic derecho en la imagen de abajo → "Copiar imagen" y pégala en WhatsApp, o adjunta el archivo PNG.`
          : lang === 'en'
          ? `📥 PNG card downloaded (${filename}). Right-click the image below → "Copy image" and paste in WhatsApp, or attach the downloaded PNG.`
          : lang === 'ca'
          ? `📥 Figura PNG descarregada (${filename}). Fes clic dret a la imatge de sota → "Copia la imatge" i enganxa-la a WhatsApp, o adjunta el PNG.`
          : `📥 Figura PNG baixada (${filename})! Clique com o botão direito na figura abaixo → "Copiar imagem" e cole no WhatsApp, ou anexe o arquivo PNG baixado.`,
        waUrl,
        previewUrl,
        cdnUrl,
        filename,
      });
    } catch (err) {
      const fallbackMsg = buildAiPlanWhatsAppMessage({
        volunteerName: volLabel,
        dayLabel: dayText,
        tasks: planTasks,
        volunteerAppUrl,
        lang,
      });
      setWaShareNotice({
        key: cardKey,
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : tx('pngGenerateErr')}`,
        waUrl: buildWhatsAppShareUrl(phone, fallbackMsg),
      });
    } finally {
      setSharingWaKey(null);
    }
  };

  const totalGeneratedTasks = generatedPlans.reduce((acc, p) => acc + p.tasks.length, 0);

  return (
    <div className="space-y-5">
      {/* AI Creation Panel */}
      <div className="kmc-glass rounded-2xl p-4 sm:p-5">
        {aiOnline === false && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FAB80E]" />
            <span>{tx('aiOffline')}</span>
          </div>
        )}

        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#1E2E2E]">
            <Sparkles className="h-4 w-4 shrink-0 text-[#006D79]" />
            <span>{tx('title').replace(/^✨\s*/u, '')}</span>
          </h3>
          <p className="mt-1 text-xs text-[#5A6E71]">{tx('subtitle')}</p>
        </div>

        <label className="mt-4 block text-xs font-medium text-[#1E2E2E]">{tx('step1')}</label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedVolunteer('')}
            className={`cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedVolunteer === ''
                ? 'border-[#006D79] bg-[#006D79] text-white'
                : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]'
            }`}
          >
            {tx('detectText').replace(/^✨\s*/u, '')}
          </button>
          {volunteers.map((v) => {
            const name = (v.nome || v.name || '').trim();
            if (!name) return null;
            const active = normalizeText(selectedVolunteer) === normalizeText(name);
            return (
              <button
                key={String(v.id)}
                type="button"
                onClick={() => setSelectedVolunteer(name)}
                className={`cursor-pointer rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#006D79] bg-[#006D79] text-white'
                    : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>

        <select
          value={selectedVolunteer}
          onChange={(e) => setSelectedVolunteer(e.target.value)}
          className="mt-2.5 h-9 w-full max-w-sm rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs font-medium text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
        >
          <option value="">{tx('detectTextOpt')}</option>
          {volunteers.map((v) => {
            const name = (v.nome || v.name || '').trim();
            return (
              <option key={String(v.id)} value={name}>
                {name}
              </option>
            );
          })}
        </select>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
              {tx('dayHeaderLabel')}
            </label>
            <input
              type="text"
              value={dayLabel}
              onChange={(e) => setDayLabel(e.target.value)}
              placeholder={tx('dayHeaderPh')}
              className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
              {tx('dateAppLabel')}
            </label>
            <input
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <label className="mt-3 mb-1 block text-xs font-medium text-[#1E2E2E]">{tx('step2')}</label>
        <textarea
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          rows={4}
          placeholder={
            selectedVolunteer
              ? `${tx('promptPhSelPrefix')} ${selectedVolunteer}: ${tx('promptPhSelSuffix')}`
              : tx('promptPhAll')
          }
          className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleVoice()}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              isRecording
                ? 'animate-pulse border-red-600 bg-red-600 text-white'
                : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]'
            }`}
          >
            {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#006D79]" />}
            <span>{isRecording ? tx('stopTranscribe') : tx('voiceBtn')}</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerate()}
            className="kmc-btn-primary inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isGenerating ? tx('generatingBtn') : tx('generateBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleUseExample}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#FAB80E]" />
            <span>{tx('exampleBtn')}</span>
          </button>
        </div>

        {status && (
          <div
            className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              status.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <span>{status.msg}</span>
            {!status.ok && promptInput.trim() && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerate()}
                className="cursor-pointer rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
              >
                {lang === 'es'
                  ? 'Reintentar'
                  : lang === 'en'
                  ? 'Retry'
                  : lang === 'ca'
                  ? 'Reintentar'
                  : 'Tentar novamente'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Reusable Saved Planning Templates */}
      {planTemplates.length > 0 && (
        <div className="kmc-glass rounded-2xl p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold tracking-wide text-[#5A6E71] uppercase">
                {tx('templatesTitle')} ({planTemplates.length})
              </h4>
              <p className="text-xs text-[#5A6E71]">{tx('templatesSubtitle')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {planTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-2.5 py-1 text-xs"
              >
                <span className="font-medium text-[#1E2E2E]">{tpl.name}</span>
                <span className="font-mono text-[11px] text-[#5A6E71]">({tpl.steps.length})</span>
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="ml-1 cursor-pointer rounded-lg bg-[#006D79] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#00555E]"
                >
                  {tx('applyBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteTemplate(tpl.id)}
                  title={tx('removeTplTitle')}
                  className="cursor-pointer rounded p-0.5 text-[#5A6E71] hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generated Editable Flowchart Previews */}
      {generatedPlans.length > 0 && (
        <div className="space-y-4">
          <div className="kmc-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div>
              <b className="text-sm font-semibold text-[#1E2E2E]">
                {generatedPlans.length} {tx('readyPlansMid')} · {totalGeneratedTasks}{' '}
                {tx('readySuffix')}
              </b>
              <p className="text-xs text-[#5A6E71]">{tx('previewSubtitle')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGeneratedPlans([])}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#5A6E71]" />
                <span>{tx('clearPreview')}</span>
              </button>
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => void publishPlansList(generatedPlans)}
                className="kmc-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>
                  {tx('sendAllPrefix')} ({totalGeneratedTasks})
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {generatedPlans.map((plan, pIdx) => {
              const previewExportPlan = localizeExportablePlan(plan, lang, dayLabel);
              const previewDayText =
                previewExportPlan.dayLabel || getDefaultAiDayLabel(lang);

              return (
              <div
                key={`${plan.volunteer}-${pIdx}`}
                className="kmc-glass flex flex-col rounded-2xl p-4"
              >
                <div className="flex items-baseline justify-between gap-2 pb-3">
                  <span
                    className="text-xl font-bold italic text-[#2B6CB0]"
                    style={{ fontFamily: '"Segoe Script", "Bradley Hand", Georgia, cursive' }}
                  >
                    {previewDayText}
                  </span>
                  <span className="text-xl font-black tracking-wider text-[#D81B60] uppercase">
                    {plan.volunteer}
                  </span>
                </div>

                <div className="flex flex-col items-stretch">
                  {plan.tasks.map((task, tIdx) => {
                    const pal = PLAN_STEP_PALETTE[tIdx % PLAN_STEP_PALETTE.length];
                    const locTask = resolveLocalizedStep(task, lang);
                    const vis = getTaskVisual(locTask.titulo, locTask.categoria, task.iconKey);
                    return (
                      <React.Fragment key={tIdx}>
                        <div
                          className="flex items-center gap-3 rounded-2xl border p-3"
                          style={{ backgroundColor: pal.bg, borderColor: pal.border }}
                        >
                          <div
                            className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-white/80 bg-white/90 p-1.5 shadow-xs"
                            dangerouslySetInnerHTML={{
                              __html: getScopedTaskSvg(vis.key, `adm-prev-${pIdx}-${tIdx}`),
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <input
                              type="text"
                              value={task.horario}
                              onChange={(e) =>
                                updateStepField(pIdx, tIdx, 'horario', e.target.value)
                              }
                              placeholder={tx('horarioPh')}
                              className="w-full rounded bg-transparent px-1 text-sm font-black text-[#1E2E2E] focus:bg-white/85 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={locTask.titulo}
                              onChange={(e) =>
                                updateStepField(pIdx, tIdx, 'titulo', e.target.value)
                              }
                              className="mt-0.5 w-full rounded bg-transparent px-1 text-xs font-bold text-[#1E2E2E] focus:bg-white/85 focus:outline-none"
                            />
                            <div className="px-1 text-[11px] font-semibold text-[#1E2E2E]/70">
                              {locTask.categoria || vis.catAuto || tx('generalCat')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStep(pIdx, tIdx)}
                            title={tx('removeTaskTitle')}
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/75 text-red-700 hover:bg-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="flex h-6 items-center justify-center text-[#94A3B8]">
                          {ARROWS_DOWN_SVG}
                        </div>
                      </React.Fragment>
                    );
                  })}

                  <div className="flex items-center gap-3 rounded-2xl border border-[#4A9A9A] bg-gradient-to-br from-[#74C2C2] to-[#5DAFAF] p-3.5">
                    <div
                      className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-white/60 bg-white/85 p-1 shadow-xs"
                      dangerouslySetInnerHTML={{ __html: getScopedTaskSvg('lotus', `adm-lot-${pIdx}`) }}
                    />
                    <div>
                      <h4 className="text-sm font-black tracking-wide text-white">
                        {volTr('thanksTitle')}
                      </h4>
                      <p className="text-[11px] font-semibold leading-snug text-[#0D3333]">
                        {volTr('thanksDedication')}
                      </p>
                    </div>
                  </div>
                </div>

                {waShareNotice?.key === `preview-${pIdx}` && (
                  <div
                    className={`mt-3 space-y-2 rounded-xl border p-3 text-xs font-medium ${
                      waShareNotice.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex-1">{waShareNotice.msg}</span>
                      {waShareNotice.waUrl && (
                        <a
                          href={waShareNotice.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>{tx('openWhatsapp')}</span>
                        </a>
                      )}
                    </div>
                    {waShareNotice.previewUrl && (
                      <div className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white p-2">
                        <img
                          src={waShareNotice.previewUrl}
                          alt={`PNG ${plan.volunteer}`}
                          className="h-24 w-auto rounded border border-[#E6DDD6] object-contain"
                        />
                        <div className="min-w-0 flex-1 space-y-1.5 text-[11px] text-[#5A6E71]">
                          <div>{tx('pngReadyHint')}</div>
                          {waShareNotice.cdnUrl && (
                            <input
                              type="text"
                              readOnly
                              value={waShareNotice.cdnUrl}
                              onFocus={(e) => e.currentTarget.select()}
                              onClick={(e) => e.currentTarget.select()}
                              className="w-full rounded border border-[#E6DDD6] bg-[#F7FAFB] px-2 py-1 font-mono text-[10px] text-[#1E2E2E]"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E6DDD6] pt-3">
                  <button
                    type="button"
                    onClick={() => void downloadAiPlanPng(previewExportPlan, previewDayText, lang)}
                    className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{tx('downloadPng')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={sharingWaKey === `preview-${pIdx}`}
                    onMouseEnter={() =>
                      prewarmPlanPng(`preview-${pIdx}`, previewExportPlan, previewDayText)
                    }
                    onTouchStart={() =>
                      prewarmPlanPng(`preview-${pIdx}`, previewExportPlan, previewDayText)
                    }
                    onClick={() =>
                      void handleSendPlanWhatsApp(
                        `preview-${pIdx}`,
                        previewExportPlan,
                        previewDayText
                      )
                    }
                    className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#15803D] disabled:opacity-60"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>
                      {sharingWaKey === `preview-${pIdx}` ? tx('preparing') : 'WhatsApp'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={() => void publishPlansList([plan])}
                    className="kmc-btn-primary inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap text-white disabled:opacity-60"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    <span>{tx('sendToVol')}</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Published Plannings Real-Time Tracker */}
      {publishedPlannings.length > 0 && (
        <div className="space-y-3 border-t border-[#E6DDD6] pt-5">
          <div>
            <h4 className="text-sm font-semibold text-[#1E2E2E]">{tx('sentTitle')}</h4>
            <p className="text-xs text-[#5A6E71]">{tx('sentDesc')}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {publishedPlannings.slice(0, 12).map((p) => {
              const steps = Array.isArray(p.steps) ? p.steps : [];
              const localizedPlan = localizeExportablePlan(p, lang);
              const localizedDay = resolveLocalizedDayLabel(p, lang);
              let doneCount = 0;
              const rows = steps.map((st, idx) => {
                const pal = PLAN_STEP_PALETTE[idx % PLAN_STEP_PALETTE.length];
                const locStep = resolveLocalizedStep(st, lang);
                const vis = getTaskVisual(locStep.titulo, locStep.categoria, st.iconKey);
                const liveTask = findMatchingTasksForStepByVolunteer(st, tasks, p.volunteer)[0];
                const isDone = Boolean(
                  liveTask && (liveTask.status === 'concluida' || liveTask.concluida === true)
                );
                if (isDone) doneCount++;
                return { st, locStep, pal, vis, isDone, idx };
              });
              const perc = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

              return (
                <div
                  key={p.id}
                  className="kmc-glass flex flex-col rounded-2xl p-4"
                >
                  <div className="flex items-baseline justify-between gap-2 pb-1">
                    <span
                      className="text-lg font-bold italic text-[#2B6CB0]"
                      style={{ fontFamily: '"Segoe Script", "Bradley Hand", Georgia, cursive' }}
                    >
                      {localizedDay}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-lg font-black tracking-wider text-[#D81B60] uppercase">
                        {p.volunteer || 'Todos'}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditPublishedPlan(p)}
                        title={tx('editCardTitle')}
                        aria-label={tx('editCardTitle')}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#006D79] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {editingPlanId === p.id && (
                    <div className="mb-2.5 space-y-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-2.5 text-xs">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editPlanDay}
                          onChange={(e) => setEditPlanDay(e.target.value)}
                          placeholder={tx('dayPh')}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                        />
                        <select
                          value={editPlanVol}
                          onChange={(e) => setEditPlanVol(e.target.value)}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:outline-none"
                        >
                          <option value="">{tx('allOpt')}</option>
                          {volunteers.map((v) => {
                            const n = (v.nome || v.name || '').trim();
                            return (
                              <option key={String(v.id)} value={n}>
                                {n}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={savingEditPlan}
                          onClick={() => void handleSaveEditedPlanHeader(p)}
                          className="kmc-btn-primary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{tx('saveChanges')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPlanId(null)}
                          className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0]"
                        >
                          {tx('cancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="mb-2.5 text-xs font-bold text-[#5A6E71] tabular-nums">
                    {tx('liveProgress')} {doneCount}/{steps.length} ({perc}%)
                  </p>

                  <div className="space-y-1.5">
                    {rows.map(({ st, locStep, pal, vis, isDone, idx }) => {
                      const stepKey = `${p.id}:${idx}`;
                      const isDeletingStep = deletingStepKey === stepKey;
                      const isEditingStep = editingStepKey === stepKey;
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border p-2.5"
                          style={{
                            backgroundColor: isDone ? '#E9F7EE' : pal.bg,
                            borderColor: isDone ? '#86EFAC' : pal.border,
                          }}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/75 bg-white/90 p-1 shadow-xs"
                              dangerouslySetInnerHTML={{
                                __html: getScopedTaskSvg(vis.key, `adm-pub-${p.id}-${idx}`),
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              {st.horario && (
                                <div className="text-xs font-black text-[#1E2E2E]">{st.horario}</div>
                              )}
                              <div
                                className={`text-xs font-bold text-[#1E2E2E] ${
                                  isDone ? 'line-through opacity-75' : ''
                                }`}
                              >
                                {locStep.titulo}
                              </div>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                                isDone
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-[#F3D17A] bg-[#FFF8E1] text-[#8A6200]'
                              }`}
                            >
                              {isDone ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" /> {tx('doneBadge')}
                                </>
                              ) : (
                                <>
                                  <Clock className="h-3 w-3" /> {tx('pendingBadge')}
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditPublishedStep(p, idx, locStep.titulo)}
                              title={tx('editStepTitle')}
                              aria-label={`${tx('editStepTitle')}: ${locStep.titulo}`}
                              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white/95 text-[#006D79] transition-colors hover:border-[#9ECBD0] hover:bg-[#E6F3F5]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingStep}
                              onClick={() => void handleDeleteSingleStep(p, idx)}
                              title={tx('deleteStepTitle')}
                              aria-label={`${tx('deleteStepTitle')}: ${locStep.titulo}`}
                              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-white/95 text-red-700 transition-colors hover:border-red-300 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {isEditingStep && (
                            <div className="mt-2 flex flex-col gap-1.5 rounded-lg border border-[#E6DDD6] bg-white p-2 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                value={editStepHorario}
                                onChange={(e) => setEditStepHorario(e.target.value)}
                                placeholder={tx('horarioPh')}
                                className="w-full rounded-lg border border-[#E6DDD6] bg-[#FAF6F0]/60 px-2 py-1 text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none sm:w-28"
                              />
                              <input
                                type="text"
                                value={editStepTitulo}
                                onChange={(e) => setEditStepTitulo(e.target.value)}
                                placeholder={tx('taskTitlePh')}
                                className="min-w-0 flex-1 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0]/60 px-2 py-1 text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                              />
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  disabled={savingEditStep || !editStepTitulo.trim()}
                                  onClick={() => void handleSaveEditedStep(p, idx)}
                                  className="kmc-btn-primary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-55"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{tx('saveChanges')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingStepKey(null)}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] bg-white text-[#5A6E71] hover:text-red-700"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {clonePlanId === p.id && (
                    <div className="mt-3 space-y-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-3 text-xs">
                      <div className="font-semibold text-[#006D79]">{tx('cloneTitle')}</div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={cloneTargetVol}
                          onChange={(e) => setCloneTargetVol(e.target.value)}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs text-[#1E2E2E]"
                        >
                          <option value="">{tx('allOpt')}</option>
                          {volunteers.map((v) => {
                            const n = (v.nome || v.name || '').trim();
                            return (
                              <option key={String(v.id)} value={n}>
                                {n}
                              </option>
                            );
                          })}
                        </select>
                        <input
                          type="text"
                          value={cloneDayLabel}
                          onChange={(e) => setCloneDayLabel(e.target.value)}
                          placeholder={tx('dayPh')}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs text-[#1E2E2E]"
                        />
                        <input
                          type="date"
                          value={cloneDateIso}
                          onChange={(e) => setCloneDateIso(e.target.value)}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs text-[#1E2E2E]"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={() => void handleConfirmClone(p)}
                          className="kmc-btn-primary cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                        >
                          {tx('createCopy')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setClonePlanId(null)}
                          className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0]"
                        >
                          {tx('cancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {saveTplPlanId === p.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-2.5 text-xs">
                      <input
                        type="text"
                        value={tplNameInput}
                        onChange={(e) => setTplNameInput(e.target.value)}
                        placeholder={tx('tplNamePh')}
                        className="min-w-[160px] flex-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs text-[#1E2E2E]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleConfirmSaveTemplate(p)}
                        className="kmc-btn-primary cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {tx('save')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSaveTplPlanId(null)}
                        className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0]"
                      >
                        {tx('cancel')}
                      </button>
                    </div>
                  )}

                  {waShareNotice?.key === p.id && (
                    <div
                      className={`mt-3 space-y-2 rounded-xl border p-3 text-xs font-medium ${
                        waShareNotice.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex-1">{waShareNotice.msg}</span>
                        {waShareNotice.waUrl && (
                          <a
                            href={waShareNotice.waUrl}
                            target={getWhatsAppLinkTarget(waShareNotice.waUrl)}
                            rel="noopener noreferrer"
                            onClick={() => {
                              const ph = findVolunteerPhone(p.volunteer || '');
                              if (ph) markWhatsAppContacted(ph);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#15803D]"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>{tx('openWhatsapp')}</span>
                          </a>
                        )}
                      </div>
                      {waShareNotice.previewUrl && (
                        <div className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white p-2">
                          <img
                            src={waShareNotice.previewUrl}
                            alt={`PNG ${p.volunteer}`}
                            className="h-24 w-auto rounded border border-[#E6DDD6] object-contain"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5 text-[11px] text-[#5A6E71]">
                            <div>{tx('pngReadyHint')}</div>
                            {waShareNotice.cdnUrl && (
                              <input
                                type="text"
                                readOnly
                                value={waShareNotice.cdnUrl}
                                onFocus={(e) => e.currentTarget.select()}
                                onClick={(e) => e.currentTarget.select()}
                                className="w-full rounded border border-[#E6DDD6] bg-[#FAF6F0]/80 px-2 py-1 font-mono text-[10px] text-[#1E2E2E]"
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#E6DDD6] pt-3">
                    <button
                      type="button"
                      disabled={sharingWaKey === p.id}
                      onMouseEnter={() =>
                        prewarmPlanPng(p.id, localizedPlan, localizedDay || undefined)
                      }
                      onTouchStart={() =>
                        prewarmPlanPng(p.id, localizedPlan, localizedDay || undefined)
                      }
                      onClick={() =>
                        void handleSendPlanWhatsApp(p.id, localizedPlan, localizedDay || undefined)
                      }
                      title={tx('whatsappTitle')}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#15803D] disabled:opacity-60"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{sharingWaKey === p.id ? tx('preparing') : 'WhatsApp'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAiPlanPng(localizedPlan, localizedDay || undefined, lang)
                      }
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenClone(p)}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                    >
                      <Copy className="h-3.5 w-3.5 text-[#006D79]" />
                      <span>{tx('duplicateBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenSaveTemplate(p)}
                      className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-[#FAB80E]" />
                      <span>{tx('templateBtn')}</span>
                    </button>
                    {confirmDelPlanId === p.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeletePublishedPlan(p.id)}
                          className="h-8 cursor-pointer rounded-xl bg-red-600 px-3 text-xs font-semibold whitespace-nowrap text-white"
                        >
                          {tx('confirmBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelPlanId(null)}
                          className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E]"
                        >
                          {tx('noBtn')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelPlanId(p.id)}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
