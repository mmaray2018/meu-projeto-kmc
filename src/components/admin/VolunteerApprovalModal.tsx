import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileImage,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import type { LangCode, Volunteer, VolunteerHistoryRecord } from '../../types';
import { extractVolunteerMetadata } from '../../services/volunteerHistory';
import { ADMIN_LOCALE_MAP, FUNCAO_LABELS } from '../../i18n/adminTranslations';
import {
  buildWhatsAppUrl,
  getWhatsAppLinkTarget,
  hasContactedWhatsApp,
  markWhatsAppContacted,
  type WhatsAppOpenMode,
} from '../../utils/whatsapp';

interface ApprovalCopy {
  dossierBadge: string;
  title: string;
  submittedAt: string;
  originSelf: string;
  originAdmin: string;
  googleVerified: string;
  contactSection: string;
  phoneLabel: string;
  emailLabel: string;
  notProvided: string;
  staySection: string;
  entryLabel: string;
  exitLabel: string;
  stayDuration: string;
  daysUnit: string;
  openEnded: string;
  roleAssignLabel: string;
  notesLabel: string;
  docsSection: string;
  profilePhotoLabel: string;
  docPhotoLabel: string;
  photoMissing: string;
  photoBroken: string;
  clickToZoom: string;
  approveBtn: string;
  approvingBtn: string;
  rejectBtn: string;
  confirmRejectBtn: string;
  cancelBtn: string;
  whatsappBtn: string;
  closeLabel: string;
  prevVol: string;
  nextVol: string;
  helloPrefix: string;
}

const APPROVAL_COPY: Record<LangCode, ApprovalCopy> = {
  pt: {
    dossierBadge: 'Revisão de Cadastro',
    title: 'Ficha de Aprovação',
    submittedAt: 'Enviado em',
    originSelf: 'Auto-cadastro pelo app',
    originAdmin: 'Cadastro manual',
    googleVerified: 'Google Verificado',
    contactSection: 'Dados de Contato',
    phoneLabel: 'Telefone / WhatsApp',
    emailLabel: 'E-mail',
    notProvided: 'Não informado',
    staySection: 'Período e Função',
    entryLabel: 'Data de Entrada',
    exitLabel: 'Data de Saída',
    stayDuration: 'Duração prevista',
    daysUnit: 'dia(s)',
    openEnded: 'Em aberto',
    roleAssignLabel: 'Função atribuída ao aprovar',
    notesLabel: 'Observações do cadastro',
    docsSection: 'Fotos Enviadas',
    profilePhotoLabel: 'Foto de Perfil',
    docPhotoLabel: 'Documento de Identidade',
    photoMissing: 'Não enviada (opcional)',
    photoBroken: 'Imagem indisponível',
    clickToZoom: 'Ampliar',
    approveBtn: 'Aprovar Acesso',
    approvingBtn: 'Aprovando...',
    rejectBtn: 'Rejeitar',
    confirmRejectBtn: 'Confirmar rejeição',
    cancelBtn: 'Cancelar',
    whatsappBtn: 'WhatsApp',
    closeLabel: 'Fechar ficha',
    prevVol: 'Anterior',
    nextVol: 'Próximo',
    helloPrefix: 'Olá',
  },
  es: {
    dossierBadge: 'Revisión de Registro',
    title: 'Ficha de Aprobación',
    submittedAt: 'Enviado el',
    originSelf: 'Autorregistro desde la app',
    originAdmin: 'Registro manual',
    googleVerified: 'Google Verificado',
    contactSection: 'Datos de Contacto',
    phoneLabel: 'Teléfono / WhatsApp',
    emailLabel: 'Correo electrónico',
    notProvided: 'No indicado',
    staySection: 'Estancia y Función',
    entryLabel: 'Fecha de Entrada',
    exitLabel: 'Fecha de Salida',
    stayDuration: 'Duración prevista',
    daysUnit: 'día(s)',
    openEnded: 'Sin definir',
    roleAssignLabel: 'Función asignada al aprobar',
    notesLabel: 'Observaciones del registro',
    docsSection: 'Fotos Enviadas',
    profilePhotoLabel: 'Foto de Perfil',
    docPhotoLabel: 'Documento de Identidad',
    photoMissing: 'No enviada (opcional)',
    photoBroken: 'Imagen no disponible',
    clickToZoom: 'Ampliar',
    approveBtn: 'Aprobar Acceso',
    approvingBtn: 'Aprobando...',
    rejectBtn: 'Rechazar',
    confirmRejectBtn: 'Confirmar rechazo',
    cancelBtn: 'Cancelar',
    whatsappBtn: 'WhatsApp',
    closeLabel: 'Cerrar ficha',
    prevVol: 'Anterior',
    nextVol: 'Siguiente',
    helloPrefix: 'Hola',
  },
  en: {
    dossierBadge: 'Sign-Up Review',
    title: 'Approval Dossier',
    submittedAt: 'Submitted on',
    originSelf: 'Self-registered via app',
    originAdmin: 'Added manually',
    googleVerified: 'Google Verified',
    contactSection: 'Contact Details',
    phoneLabel: 'Phone / WhatsApp',
    emailLabel: 'Email',
    notProvided: 'Not provided',
    staySection: 'Stay & Role',
    entryLabel: 'Arrival Date',
    exitLabel: 'Departure Date',
    stayDuration: 'Planned duration',
    daysUnit: 'day(s)',
    openEnded: 'Open-ended',
    roleAssignLabel: 'Role assigned upon approval',
    notesLabel: 'Registration notes',
    docsSection: 'Submitted Photos',
    profilePhotoLabel: 'Profile Photo',
    docPhotoLabel: 'ID Document Photo',
    photoMissing: 'Not uploaded (optional)',
    photoBroken: 'Image unavailable',
    clickToZoom: 'Expand',
    approveBtn: 'Approve Access',
    approvingBtn: 'Approving...',
    rejectBtn: 'Reject',
    confirmRejectBtn: 'Confirm rejection',
    cancelBtn: 'Cancel',
    whatsappBtn: 'WhatsApp',
    closeLabel: 'Close dossier',
    prevVol: 'Previous',
    nextVol: 'Next',
    helloPrefix: 'Hello',
  },
  ca: {
    dossierBadge: 'Revisió de Registre',
    title: 'Fitxa d’Aprovació',
    submittedAt: 'Enviat el',
    originSelf: 'Autoregistre des de l’app',
    originAdmin: 'Registre manual',
    googleVerified: 'Google Verificat',
    contactSection: 'Dades de Contacte',
    phoneLabel: 'Telèfon / WhatsApp',
    emailLabel: 'Correu electrònic',
    notProvided: 'No indicat',
    staySection: 'Estada i Funció',
    entryLabel: 'Data d’Entrada',
    exitLabel: 'Data de Sortida',
    stayDuration: 'Durada prevista',
    daysUnit: 'dia/es',
    openEnded: 'Sense definir',
    roleAssignLabel: 'Funció assignada en aprovar',
    notesLabel: 'Observacions del registre',
    docsSection: 'Fotos Enviades',
    profilePhotoLabel: 'Foto de Perfil',
    docPhotoLabel: 'Document d’Identitat',
    photoMissing: 'No enviada (opcional)',
    photoBroken: 'Imatge no disponible',
    clickToZoom: 'Ampliar',
    approveBtn: 'Aprovar Accés',
    approvingBtn: 'Aprovant...',
    rejectBtn: 'Rebutjar',
    confirmRejectBtn: 'Confirmar rebuig',
    cancelBtn: 'Cancel·lar',
    whatsappBtn: 'WhatsApp',
    closeLabel: 'Tancar fitxa',
    prevVol: 'Anterior',
    nextVol: 'Següent',
    helloPrefix: 'Hola',
  },
};

function initials(nome?: string | null): string {
  return (nome || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function calcStayDays(startIso?: string | null, endIso?: string | null): number | null {
  if (!startIso || !endIso) return null;
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return diff >= 0 ? diff : null;
}

export interface VolunteerApprovalOverrides {
  funcao: string;
  data_entrada: string | null;
  data_saida: string | null;
}

interface VolunteerApprovalModalProps {
  open: boolean;
  volunteer: Volunteer | null;
  pendingList: Volunteer[];
  historyRecords: VolunteerHistoryRecord[];
  roleOptions: string[];
  lang: LangCode;
  waMode: WhatsAppOpenMode;
  onSelectVolunteer: (v: Volunteer) => void;
  onClose: () => void;
  onApprove: (v: Volunteer, overrides?: VolunteerApprovalOverrides) => Promise<void>;
  onReject: (v: Volunteer) => Promise<void>;
  onWaContacted?: () => void;
}

export const VolunteerApprovalModal: React.FC<VolunteerApprovalModalProps> = ({
  open,
  volunteer,
  pendingList,
  historyRecords,
  roleOptions,
  lang,
  waMode,
  onSelectVolunteer,
  onClose,
  onApprove,
  onReject,
  onWaContacted,
}) => {
  const copy = APPROVAL_COPY[lang] || APPROVAL_COPY.pt;
  const localeCode = ADMIN_LOCALE_MAP[lang] || 'pt-BR';

  const historyRec = useMemo(() => {
    if (!volunteer) return null;
    return (
      historyRecords.find(
        (r) =>
          (r.volunteerId != null && String(r.volunteerId) === String(volunteer.id)) ||
          r.nome.trim().toLowerCase() === String(volunteer.nome || volunteer.name || '').trim().toLowerCase()
      ) || null
    );
  }, [volunteer, historyRecords]);

  const meta = useMemo(
    () => (volunteer ? extractVolunteerMetadata(volunteer, historyRec) : null),
    [volunteer, historyRec]
  );

  const [selectedRole, setSelectedRole] = useState('Recepção');
  const [editEntrada, setEditEntrada] = useState('');
  const [editSaida, setEditSaida] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [perfilFailed, setPerfilFailed] = useState(false);
  const [docFailed, setDocFailed] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [busyApprove, setBusyApprove] = useState(false);
  const [busyReject, setBusyReject] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; label: string } | null>(null);

  useEffect(() => {
    if (!volunteer || !meta) return;
    const defaultRole = roleOptions.includes(meta.funcao) ? meta.funcao : roleOptions[0] || 'Recepção';
    setSelectedRole(meta.funcao === 'Voluntário' ? defaultRole : meta.funcao || defaultRole);
    setEditEntrada(meta.dataEntrada || '');
    setEditSaida(meta.dataSaida || '');
    setAvatarFailed(false);
    setPerfilFailed(false);
    setDocFailed(false);
    setConfirmReject(false);
    setZoomPhoto(null);
  }, [volunteer?.id, meta?.funcao, meta?.dataEntrada, meta?.dataSaida, roleOptions]);

  if (!open || !volunteer || !meta) return null;

  const currentIdx = pendingList.findIndex((item) => String(item.id) === String(volunteer.id));
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < pendingList.length - 1;
  const stayDays = calcStayDays(editEntrada || meta.dataEntrada, editSaida || meta.dataSaida);

  const waUrl = meta.telefone
    ? buildWhatsAppUrl(
        meta.telefone,
        hasContactedWhatsApp(meta.telefone)
          ? undefined
          : `${copy.helloPrefix} ${meta.nome}!`,
        waMode
      )
    : '';

  const trRole = (val: string) => FUNCAO_LABELS[lang]?.[val] || val;

  const handleApproveClick = async () => {
    setBusyApprove(true);
    try {
      await onApprove(volunteer, {
        funcao: selectedRole,
        data_entrada: editEntrada.trim() || null,
        data_saida: editSaida.trim() || null,
      });
    } finally {
      setBusyApprove(false);
    }
  };

  const handleRejectClick = async () => {
    setBusyReject(true);
    try {
      await onReject(volunteer);
    } finally {
      setBusyReject(false);
      setConfirmReject(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${copy.title} — ${meta.nome}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#002F35]/55 p-3 backdrop-blur-xs sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6DDD6] bg-white shadow-2xl">
        {/* Executive Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-[#002F35] via-[#00555E] to-[#006D79] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3.5">
            {meta.fotoPerfil && !avatarFailed ? (
              <button
                type="button"
                onClick={() => setZoomPhoto({ src: meta.fotoPerfil!, label: copy.profilePhotoLabel })}
                title={copy.clickToZoom}
                className="group relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-2xl border-2 border-white/30 bg-white shadow-sm"
              >
                <img
                  src={meta.fotoPerfil}
                  alt={meta.nome}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </button>
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 font-display text-base font-bold text-white">
                {initials(meta.nome)}
              </div>
            )}

            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-[#F3D17A]">
                {copy.dossierBadge}
                {pendingList.length > 1 && currentIdx >= 0
                  ? ` · ${currentIdx + 1}/${pendingList.length}`
                  : ''}
              </p>
              <h2 className="truncate font-display text-lg font-bold tracking-tight text-white">
                {meta.nome}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/80">
                <span>{meta.origem === 'auto_cadastro' ? copy.originSelf : copy.originAdmin}</span>
                {meta.googleVerified && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#F3D17A]">
                      <ShieldCheck className="h-3 w-3" />
                      {copy.googleVerified}
                    </span>
                  </>
                )}
                {meta.registeredAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {copy.submittedAt}{' '}
                      {new Date(meta.registeredAt).toLocaleString(localeCode, {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {pendingList.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => hasPrev && onSelectVolunteer(pendingList[currentIdx - 1])}
                  title={copy.prevVol}
                  aria-label={copy.prevVol}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => hasNext && onSelectVolunteer(pendingList[currentIdx + 1])}
                  title={copy.nextVol}
                  aria-label={copy.nextVol}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              title={copy.closeLabel}
              aria-label={copy.closeLabel}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Section 1: Contact Details */}
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-[#5A6E71]">
              {copy.contactSection}
            </h3>
            <div className="mt-2 grid grid-cols-1 divide-y divide-[#E6DDD6] rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/65 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="flex items-start gap-2.5 p-3.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#006D79]" />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#5A6E71]">{copy.phoneLabel}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-[#1E2E2E] tabular-nums">
                    {meta.telefone || copy.notProvided}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#006D79]" />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#5A6E71]">{copy.emailLabel}</div>
                  <div className="mt-0.5 break-all text-sm font-semibold text-[#1E2E2E]">
                    {meta.email || copy.notProvided}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Stay Dates & Assigned Role */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-[#5A6E71]">
                {copy.staySection}
              </h3>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#006D79] tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {copy.stayDuration}:{' '}
                {stayDays !== null ? `${stayDays} ${copy.daysUnit}` : copy.openEnded}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[#5A6E71]">
                  <Calendar className="h-3 w-3 text-[#006D79]" />
                  <span>{copy.entryLabel}</span>
                </label>
                <input
                  type="date"
                  value={editEntrada}
                  onChange={(e) => setEditEntrada(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 font-mono text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[#5A6E71]">
                  <Calendar className="h-3 w-3 text-[#006D79]" />
                  <span>{copy.exitLabel}</span>
                </label>
                <input
                  type="date"
                  min={editEntrada || undefined}
                  value={editSaida}
                  onChange={(e) => setEditSaida(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 font-mono text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[#5A6E71]">
                  <UserCheck className="h-3 w-3 text-[#006D79]" />
                  <span>{copy.roleAssignLabel}</span>
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs font-semibold text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                >
                  {!roleOptions.includes(selectedRole) && (
                    <option value={selectedRole}>{trRole(selectedRole)}</option>
                  )}
                  {roleOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {trRole(opt)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Optional Readable Notes */}
          {meta.cleanNotes && (
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-[#5A6E71]">
                {copy.notesLabel}
              </h3>
              <p className="mt-1.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/65 px-3.5 py-2.5 text-xs leading-relaxed text-[#1E2E2E]">
                {meta.cleanNotes}
              </p>
            </div>
          )}

          {/* Section 3: Profile Photo & ID Document Showcase */}
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-[#5A6E71]">
              {copy.docsSection}
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Profile Photo */}
              <div className="rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/45 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#1E2E2E]">
                  <span>{copy.profilePhotoLabel}</span>
                  {meta.fotoPerfil && !perfilFailed && (
                    <button
                      type="button"
                      onClick={() => setZoomPhoto({ src: meta.fotoPerfil!, label: copy.profilePhotoLabel })}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#006D79] hover:underline"
                    >
                      <ZoomIn className="h-3 w-3" />
                      <span>{copy.clickToZoom}</span>
                    </button>
                  )}
                </div>
                {meta.fotoPerfil && !perfilFailed ? (
                  <button
                    type="button"
                    onClick={() => setZoomPhoto({ src: meta.fotoPerfil!, label: copy.profilePhotoLabel })}
                    className="block w-full cursor-pointer overflow-hidden rounded-lg border border-[#E6DDD6] bg-white"
                  >
                    <img
                      src={meta.fotoPerfil}
                      alt={`${copy.profilePhotoLabel} — ${meta.nome}`}
                      referrerPolicy="no-referrer"
                      onError={() => setPerfilFailed(true)}
                      className="h-44 w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                    />
                  </button>
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D5CBC3] bg-white/70 text-xs text-[#5A6E71]">
                    <FileImage className="h-5 w-5 text-[#5A6E71]/60" />
                    <span>{perfilFailed ? copy.photoBroken : copy.photoMissing}</span>
                  </div>
                )}
              </div>

              {/* Document Photo */}
              <div className="rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/45 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#1E2E2E]">
                  <span>{copy.docPhotoLabel}</span>
                  {meta.fotoDocumento && !docFailed && (
                    <button
                      type="button"
                      onClick={() => setZoomPhoto({ src: meta.fotoDocumento!, label: copy.docPhotoLabel })}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#006D79] hover:underline"
                    >
                      <ZoomIn className="h-3 w-3" />
                      <span>{copy.clickToZoom}</span>
                    </button>
                  )}
                </div>
                {meta.fotoDocumento && !docFailed ? (
                  <button
                    type="button"
                    onClick={() => setZoomPhoto({ src: meta.fotoDocumento!, label: copy.docPhotoLabel })}
                    className="block w-full cursor-pointer overflow-hidden rounded-lg border border-[#E6DDD6] bg-white"
                  >
                    <img
                      src={meta.fotoDocumento}
                      alt={`${copy.docPhotoLabel} — ${meta.nome}`}
                      referrerPolicy="no-referrer"
                      onError={() => setDocFailed(true)}
                      className="h-44 w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                    />
                  </button>
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D5CBC3] bg-white/70 text-xs text-[#5A6E71]">
                    <FileImage className="h-5 w-5 text-[#5A6E71]/60" />
                    <span>{docFailed ? copy.photoBroken : copy.photoMissing}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Decision Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E6DDD6] bg-[#FAF6F0]/85 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {waUrl && (
              <a
                href={waUrl}
                target={getWhatsAppLinkTarget(waUrl)}
                rel="noopener noreferrer"
                onClick={() => {
                  markWhatsAppContacted(meta.telefone);
                  onWaContacted?.();
                }}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-semibold text-[#1E2E2E] transition-colors hover:border-[#9ECBD0]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                <span>{copy.whatsappBtn}</span>
              </a>
            )}

            {confirmReject ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyReject}
                  onClick={() => void handleRejectClick()}
                  className="h-9 cursor-pointer whitespace-nowrap rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {copy.confirmRejectBtn}
                </button>
                <button
                  type="button"
                  disabled={busyReject}
                  onClick={() => setConfirmReject(false)}
                  className="h-9 cursor-pointer whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#1E2E2E]"
                >
                  {copy.cancelBtn}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReject(true)}
                className="h-9 cursor-pointer whitespace-nowrap rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"
              >
                {copy.rejectBtn}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={busyApprove || busyReject}
            onClick={() => void handleApproveClick()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{busyApprove ? copy.approvingBtn : copy.approveBtn}</span>
          </button>
        </div>
      </div>

      {/* Built-in Photo Zoom Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="relative max-h-[90dvh] max-w-3xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl">
            <div className="flex items-center justify-between px-2 pb-2 text-xs font-semibold text-[#1E2E2E]">
              <span>
                {zoomPhoto.label} · {meta.nome}
              </span>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomPhoto.src}
              alt={zoomPhoto.label}
              referrerPolicy="no-referrer"
              className="max-h-[80dvh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
