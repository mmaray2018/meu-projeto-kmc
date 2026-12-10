import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, FolderOpen, UserPlus, LogIn, AlertCircle, X, QrCode, Loader2 } from 'lucide-react';
import type { LangCode, Volunteer } from '../types';
import type { TranslationKeys } from '../i18n/translations';
import {
  fileToCompactDataUrl,
  getVolunteersTable,
  isPendenteVol,
  postSeguroVol,
  uploadFotoVol,
} from '../services/supabase';
import { signInWithGoogle, signOutGoogle, type GoogleVolunteerProfile } from '../services/googleAuth';
import { recordVolunteerHistory } from '../services/volunteerHistory';
import { lsRemove, lsSet } from '../utils/storage';
import { normalizeText } from '../utils/volunteerScope';
import { KMC_LOGO_PATH } from '../constants/programa';
import { VolunteerQrModal } from './VolunteerQrModal';

function extractVolunteerEmail(v: Volunteer): string {
  const direct = (v.email || '').trim().toLowerCase();
  if (direct) return direct;
  const notas = String(v.notas || '');
  const match = notas.match(/email:([^\s|]+)/i);
  return match ? match[1].trim().toLowerCase() : '';
}

function extractPhoneDigits(value?: string | null): string {
  return String(value || '').replace(/\D/g, '');
}

function addDaysIso(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

function extractVolunteerPhoneCandidates(v: Volunteer): string[] {
  const rawList: string[] = [];
  if (v.whatsapp) rawList.push(v.whatsapp);
  if (v.telefone) rawList.push(v.telefone);
  const notas = String(v.notas || '');
  const waMatch = notas.match(/whatsapp:([^|]+)/i);
  if (waMatch?.[1]) rawList.push(waMatch[1]);
  const telMatch = notas.match(/telefone:([^|]+)/i);
  if (telMatch?.[1]) rawList.push(telMatch[1]);
  return rawList.map((item) => extractPhoneDigits(item)).filter(Boolean);
}

function matchesVolunteerContact(v: Volunteer, contactInput: string): boolean {
  const clean = contactInput.trim().toLowerCase();
  if (!clean) return false;
  if (clean.includes('@')) {
    const volEmail = extractVolunteerEmail(v);
    return Boolean(volEmail) && volEmail === clean;
  }
  const inputDigits = extractPhoneDigits(clean);
  if (inputDigits.length < 6) return false;
  const phoneCandidates = extractVolunteerPhoneCandidates(v);
  return phoneCandidates.some((volPhoneDigits) => {
    if (volPhoneDigits === inputDigits) return true;
    if (Math.min(volPhoneDigits.length, inputDigits.length) >= 8) {
      return volPhoneDigits.endsWith(inputDigits) || inputDigits.endsWith(volPhoneDigits);
    }
    return false;
  });
}

function pickPreferredVolunteer(matches: Volunteer[]): Volunteer | null {
  if (matches.length === 0) return null;
  const approved = matches.find((v) => !isPendenteVol(v));
  return approved || matches[0];
}

const GoogleLogoIcon: React.FC = () => (
  <svg
    aria-hidden="true"
    className="h-4.5 w-4.5 shrink-0"
    viewBox="0 0 48 48"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

interface EntryViewProps {
  volunteers: Volunteer[];
  loading: boolean;
  lang?: LangCode;
  initialShowSignup?: boolean;
  t: (key: TranslationKeys) => string;
  onEnterVolunteer: (id: string, nome: string, verifiedVolunteer?: Volunteer) => void;
  onEnterPending: (id: string, nome: string) => void;
  onReload: () => Promise<void>;
}

export const EntryView: React.FC<EntryViewProps> = ({
  volunteers,
  loading,
  lang = 'pt',
  initialShowSignup = false,
  t,
  onEnterVolunteer,
  onEnterPending,
  onReload,
}) => {
  const [typedName, setTypedName] = useState('');
  const [typedContact, setTypedContact] = useState('');
  const [entryError, setEntryError] = useState('');

  const [showSignup, setShowSignup] = useState(Boolean(initialShowSignup));
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    if (initialShowSignup) {
      setShowSignup(true);
    }
  }, [initialShowSignup]);
  const [cadNome, setCadNome] = useState('');
  const [cadEmail, setCadEmail] = useState('');
  const [cadTel, setCadTel] = useState('');
  const [cadEntrada, setCadEntrada] = useState(() => new Date().toISOString().slice(0, 10));
  const [cadSaida, setCadSaida] = useState('');
  const [cadSaidaAutoGoogle, setCadSaidaAutoGoogle] = useState(false);
  const [perfilFile, setPerfilFile] = useState<File | null>(null);
  const [perfilPreview, setPerfilPreview] = useState<string>('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docPreview, setDocPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [cadStatus, setCadStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleProfile, setGoogleProfile] = useState<GoogleVolunteerProfile | null>(null);

  const cadTelInputRef = useRef<HTMLInputElement>(null);
  const perfilFileInputRef = useRef<HTMLInputElement>(null);
  const perfilCamInputRef = useRef<HTMLInputElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const docCamInputRef = useRef<HTMLInputElement>(null);

  const [loginBusy, setLoginBusy] = useState(false);

  const handleEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError('');

    const trimmedName = typedName.trim();
    const trimmedContact = typedContact.trim();

    if (!trimmedName || !trimmedContact) {
      setEntryError(t('privateLoginRequired'));
      return;
    }

    if (loading && volunteers.length === 0) {
      setEntryError(t('loadingData'));
      return;
    }

    const nameNorm = normalizeText(trimmedName);
    const findMatchInPool = (pool: Volunteer[]) => {
      const matches = pool.filter(
        (v) =>
          normalizeText(v.nome || v.name) === nameNorm &&
          matchesVolunteerContact(v, trimmedContact)
      );
      return pickPreferredVolunteer(matches);
    };

    let vCheck = findMatchInPool(volunteers);
    if (!vCheck) {
      setLoginBusy(true);
      try {
        const latest = await getVolunteersTable(8000);
        if (Array.isArray(latest)) {
          vCheck = findMatchInPool(latest);
        }
      } catch {
        // Ignore network fetch fallback errors
      } finally {
        setLoginBusy(false);
      }
    }

    if (!vCheck) {
      setEntryError(t('privateLoginMismatch'));
      if (trimmedName && !cadNome.trim()) {
        setCadNome(trimmedName);
      }
      if (trimmedContact.includes('@') && !cadEmail.trim()) {
        setCadEmail(trimmedContact);
      } else if (extractPhoneDigits(trimmedContact).length >= 6 && !cadTel.trim()) {
        setCadTel(trimmedContact);
      }
      setCadStatus(null);
      return;
    }

    const resolvedName = vCheck.nome || vCheck.name || trimmedName;

    if (isPendenteVol(vCheck)) {
      onEnterPending(String(vCheck.id), resolvedName);
      return;
    }

    onEnterVolunteer(String(vCheck.id), resolvedName, vCheck);
  };

  const handleFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'perfil' | 'doc'
  ) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(file.name)) {
      setCadStatus({
        type: 'err',
        text:
          lang === 'es'
            ? 'Por favor selecciona una imagen válida (JPG, PNG, WEBP).'
            : lang === 'en'
            ? 'Please choose a valid image file (JPG, PNG, WEBP).'
            : lang === 'ca'
            ? 'Selecciona una imatge vàlida (JPG, PNG, WEBP).'
            : 'Selecione uma imagem válida (JPG, PNG, WEBP).',
      });
      return;
    }
    setCadStatus(null);
    let previewUrl = '';
    try {
      previewUrl = await fileToCompactDataUrl(file, kind === 'perfil' ? 300 : 340, 0.68);
    } catch {
      previewUrl = '';
    }
    if (!previewUrl) {
      previewUrl = URL.createObjectURL(file);
    }
    if (kind === 'perfil') {
      setPerfilFile(file);
      setPerfilPreview(previewUrl);
    } else {
      setDocFile(file);
      setDocPreview(previewUrl);
    }
  };

  const handleClearPhoto = (kind: 'perfil' | 'doc') => {
    if (kind === 'perfil') {
      setPerfilFile(null);
      setPerfilPreview(googleProfile?.photoUrl || '');
    } else {
      setDocFile(null);
      setDocPreview('');
    }
  };

  const handleGoogleContinue = async () => {
    setEntryError('');
    setCadStatus(null);
    setGoogleLoading(true);
    try {
      const profile = await signInWithGoogle();
      let pool = volunteers;
      try {
        const latest = await getVolunteersTable(8000);
        if (Array.isArray(latest)) {
          pool = latest;
        }
      } catch {
        // Fall back to loaded volunteers list
      }

      const emailNorm = profile.email.trim().toLowerCase();
      const emailMatches = pool.filter((v) => extractVolunteerEmail(v) === emailNorm);

      let matchedVol: Volunteer | null = null;
      if (emailMatches.length === 1) {
        matchedVol = emailMatches[0];
      } else if (emailMatches.length > 1) {
        const candidateNameNorm =
          normalizeText(typedName) || normalizeText(profile.displayName);
        if (candidateNameNorm) {
          const sameNameMatches = emailMatches.filter(
            (v) => normalizeText(v.nome || v.name) === candidateNameNorm
          );
          if (sameNameMatches.length === 1) {
            matchedVol = sameNameMatches[0];
          }
        }
        if (!matchedVol) {
          // Never guess between multiple accounts sharing the same email; require individual confirmation
          setTypedContact(profile.email);
          setEntryError(t('googleDuplicateEmail'));
          return;
        }
      }

      if (matchedVol) {
        const resolvedName =
          matchedVol.nome || matchedVol.name || profile.displayName || profile.email;
        if (isPendenteVol(matchedVol)) {
          onEnterPending(String(matchedVol.id), resolvedName);
        } else {
          if (!volunteers.some((v) => String(v.id) === String(matchedVol.id))) {
            await onReload();
          }
          onEnterVolunteer(String(matchedVol.id), resolvedName, matchedVol);
        }
        return;
      }

      // New volunteer via Gmail: prefill form with 1-week stay (today -> +7 days) and keep pending until Admin approves
      const todayIso = new Date().toISOString().slice(0, 10);
      const entryDate = cadEntrada.trim() || todayIso;
      setGoogleProfile(profile);
      if (profile.displayName) setCadNome(profile.displayName);
      setCadEmail(profile.email);
      setCadEntrada(entryDate);
      setCadSaida(addDaysIso(entryDate, 7));
      setCadSaidaAutoGoogle(true);
      if (profile.photoUrl && !perfilFile) {
        setPerfilPreview(profile.photoUrl);
      }
      setShowSignup(true);
      setCadStatus({ type: 'ok', text: t('googleConnectedHint') });
      window.setTimeout(() => {
        cadTelInputRef.current?.focus();
      }, 120);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg =
        err instanceof Error ? err.message : '';
      console.error('[GoogleAuth] error:', code || rawMsg, err);

      let friendlyMsg = t('googleAuthError');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        friendlyMsg = t('googlePopupClosed');
      } else if (code === 'auth/popup-blocked') {
        friendlyMsg = t('googlePopupBlocked');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        friendlyMsg = host
          ? `${t('googleUnauthorizedDomain')} (${host})`
          : t('googleUnauthorizedDomain');
      } else if (code || rawMsg) {
        friendlyMsg = `${t('googleAuthError')} [${code || rawMsg}]`;
      }

      setEntryError(friendlyMsg);
      if (showSignup) {
        setCadStatus({ type: 'err', text: friendlyMsg });
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDisconnectGoogle = () => {
    const prevEmail = googleProfile?.email || '';
    const prevPhoto = googleProfile?.photoUrl || '';
    setGoogleProfile(null);
    if (prevEmail && cadEmail === prevEmail) {
      setCadEmail('');
    }
    if (cadSaidaAutoGoogle) {
      setCadSaida('');
      setCadSaidaAutoGoogle(false);
    }
    if (!perfilFile && prevPhoto && perfilPreview === prevPhoto) {
      setPerfilPreview('');
    }
    setCadStatus(null);
    void signOutGoogle();
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCadStatus(null);

    const nome = cadNome.trim();
    const email = (googleProfile?.email || cadEmail).trim();
    const tel = cadTel.trim();
    const dataEntrada = cadEntrada.trim() || new Date().toISOString().slice(0, 10);
    const dataSaida = cadSaida.trim() || null;

    if (!nome) {
      setCadStatus({ type: 'err', text: t('nomeObrigatorio') });
      return;
    }
    if (!tel) {
      setCadStatus({ type: 'err', text: t('telObrigatorio') });
      return;
    }
    if (dataSaida && dataSaida < dataEntrada) {
      setCadStatus({ type: 'err', text: t('cadDatasInvalidas') });
      return;
    }

    setSubmitting(true);
    try {
      const sanitizePhotoUrl = (raw: string): string => {
        if (!raw || raw.startsWith('blob:')) return '';
        if (raw.startsWith('data:') && raw.length > 28000) return '';
        return raw;
      };

      const [resolvedPerfilUrl, resolvedDocUrl] = await Promise.all([
        perfilFile
          ? uploadFotoVol(perfilFile)
              .then(sanitizePhotoUrl)
              .catch(() => sanitizePhotoUrl(perfilPreview))
          : Promise.resolve(sanitizePhotoUrl(googleProfile?.photoUrl || '')),
        docFile
          ? uploadFotoVol(docFile)
              .then(sanitizePhotoUrl)
              .catch(() => sanitizePhotoUrl(docPreview))
          : Promise.resolve(''),
      ]);

      const fotoPerfilUrl = resolvedPerfilUrl;
      const fotoDocUrl = resolvedDocUrl;

      const registeredIso = new Date().toISOString();
      let notas = `PENDENTE_APROVACAO | cadastro_em:${registeredIso}`;
      if (googleProfile?.email) notas += ' | google_auth:1';
      if (fotoPerfilUrl) notas += ` | foto_perfil:${fotoPerfilUrl}`;
      if (fotoDocUrl) notas += ` | foto_documento:${fotoDocUrl}`;

      const payload: Record<string, unknown> = {
        nome,
        funcao: 'Voluntário',
        telefone: tel,
        whatsapp: tel,
        email: email || null,
        notas,
        ativo: false,
        aprovado: false,
        status_aprovacao: 'pendente',
        data_entrada: dataEntrada,
        data_saida: dataSaida,
      };

      const criado = await postSeguroVol<Volunteer>('voluntarios', payload);
      const createdRow = Array.isArray(criado) && criado[0] ? criado[0] : null;
      const id =
        createdRow && createdRow.id ? String(createdRow.id) : `nome:${nome}`;

      lsRemove('kmc_vol_id');
      lsRemove('kmc_vol_nome');
      lsSet('kmc_vol_pendente_id', id);
      lsSet('kmc_vol_pendente_nome', nome);

      setCadStatus({ type: 'ok', text: t('cadastroEnviado') });
      onEnterPending(id, nome);

      void recordVolunteerHistory(
        createdRow || {
          id,
          nome,
          funcao: 'Voluntário',
          telefone: tel,
          whatsapp: tel,
          email: email || null,
          notas,
          ativo: false,
          aprovado: false,
          status_aprovacao: 'pendente',
          data_entrada: dataEntrada,
          data_saida: dataSaida,
        },
        {
          status: 'pendente',
          origem: 'auto_cadastro',
          fotoPerfil: fotoPerfilUrl || null,
          fotoDocumento: fotoDocUrl || null,
        }
      ).catch(() => {});

      void onReload().catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setCadStatus({ type: 'err', text: `${t('cadastroErro')} ${msg}`.trim() });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      {/* Main identification card */}
      <section className="kmc-glass overflow-hidden rounded-2xl">
        <div className="kmc-command-surface relative px-5 py-6 text-white sm:px-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#FAB80E]/15 blur-2xl"
          />
          <div className="relative flex flex-col items-center text-center sm:flex-row sm:items-center sm:gap-5 sm:text-left">
            <img
              src={KMC_LOGO_PATH}
              alt="Budisme Kadampa NKT-IKBU Barcelona"
              referrerPolicy="no-referrer"
              className="mb-4 h-24 w-24 shrink-0 rounded-2xl border border-white/20 bg-white/95 object-contain p-1.5 shadow-lg ring-1 ring-[#FAB80E]/35 sm:mb-0 sm:h-28 sm:w-28"
            />
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#F3D17A]">
                {t('appSubtitle')}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
                {t('whoAreYou')}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-white/80">{t('entryDesc')}</p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <button
            type="button"
            onClick={handleGoogleContinue}
            disabled={googleLoading}
            className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-[#dadce0] bg-white px-5 py-2.5 text-sm font-semibold text-[#1f1f1f] shadow-xs transition-all hover:border-[#c6c9ce] hover:bg-[#f8f9fa] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {googleLoading ? (
              <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin text-[#006D79]" />
            ) : (
              <GoogleLogoIcon />
            )}
            <span>{googleLoading ? t('googleConnecting') : t('googleContinueBtn')}</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs font-medium text-[#5A6E71]">
            <div className="h-px flex-1 bg-[#E6DDD6]" />
            <span>{t('ouWord')}</span>
            <div className="h-px flex-1 bg-[#E6DDD6]" />
          </div>

          <form onSubmit={handleEnter} className="space-y-4">
            <div>
              <label htmlFor="volNomeInput" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                {t('fullNameLabel')}
              </label>
              <input
                id="volNomeInput"
                type="text"
                autoComplete="name"
                value={typedName}
                onChange={(e) => {
                  setTypedName(e.target.value);
                  setEntryError('');
                }}
                placeholder={t('namePlaceholder')}
                className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 transition-all focus:border-[#006D79] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#006D79]/15"
              />
            </div>

            <div>
              <label htmlFor="volContactInput" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                {t('contactLoginLabel')}
              </label>
              <input
                id="volContactInput"
                type="text"
                autoComplete="email"
                value={typedContact}
                onChange={(e) => {
                  setTypedContact(e.target.value);
                  setEntryError('');
                }}
                placeholder={t('contactLoginPlaceholder')}
                className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 transition-all focus:border-[#006D79] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#006D79]/15"
              />
            </div>

            {entryError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>{entryError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="kmc-btn-primary flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loginBusy ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4 shrink-0" />
              )}
              <span>{t('enterBtn')}</span>
            </button>
          </form>

          {/* Divider & New Volunteer CTA */}
          <div className="my-5 flex items-center gap-3 text-xs font-medium text-[#5A6E71]">
            <div className="h-px flex-1 bg-[#E6DDD6]" />
            <span>{t('ouWord')}</span>
            <div className="h-px flex-1 bg-[#E6DDD6]" />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSignup((prev) => !prev);
                setCadStatus(null);
              }}
              className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 px-5 py-2.5 text-sm font-semibold text-[#1E2E2E] transition-all hover:border-[#9ECBD0] hover:bg-white"
            >
              {showSignup ? (
                <>
                  <X className="h-4 w-4 shrink-0" />
                  <span>{t('cancelarCadastro')}</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 shrink-0 text-[#006D79]" />
                  <span>{t('souNovoBtn')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              title={t('qrAccessTitle')}
              aria-label={t('qrAccessTitle')}
              className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2.5 text-xs font-semibold text-[#1E2E2E] transition-all hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
            >
              <QrCode className="h-4 w-4 text-[#006D79]" />
              <span>QR Code</span>
            </button>
          </div>

          {/* Expanded New Volunteer Sign-up Form */}
          {showSignup && (
            <form
              onSubmit={handleSignup}
              className="mt-5 space-y-4 border-t border-[#E6DDD6] pt-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#1E2E2E]">{t('cadastroTitle')}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A6E71]">{t('cadastroDesc')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignup(false)}
                  className="cursor-pointer text-xs font-semibold text-[#006D79] hover:underline"
                >
                  {t('qrAlreadyRegistered')}
                </button>
              </div>

              {googleProfile ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#9ECBD0] bg-[#E6F3F5]/65 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {googleProfile.photoUrl ? (
                      <img
                        src={googleProfile.photoUrl}
                        alt={googleProfile.displayName || googleProfile.email}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full border border-[#006D79]/40 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#9ECBD0] bg-white">
                        <GoogleLogoIcon />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#006D79]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{t('googleVerifiedBadge')}</span>
                      </p>
                      <p className="truncate text-xs font-semibold text-[#1E2E2E]">
                        {googleProfile.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    {t('googleSwitchAccount')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleContinue}
                  disabled={googleLoading}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-[#dadce0] bg-white px-4 py-2 text-xs font-semibold text-[#1f1f1f] shadow-xs transition-all hover:border-[#c6c9ce] hover:bg-[#f8f9fa] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {googleLoading ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#006D79]" />
                  ) : (
                    <GoogleLogoIcon />
                  )}
                  <span>{googleLoading ? t('googleConnecting') : t('googleContinueBtn')}</span>
                </button>
              )}

              <div>
                <label htmlFor="cadNome" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                  {t('cadNomeLabel')}
                </label>
                <input
                  id="cadNome"
                  type="text"
                  value={cadNome}
                  onChange={(e) => setCadNome(e.target.value)}
                  placeholder={t('cadNomePh')}
                  className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cadEmail" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                    {t('cadEmailLabel')}
                  </label>
                  <input
                    id="cadEmail"
                    type="email"
                    value={cadEmail}
                    readOnly={Boolean(googleProfile)}
                    onChange={(e) => setCadEmail(e.target.value)}
                    placeholder={t('cadEmailPh')}
                    className={`min-h-[46px] w-full rounded-xl border px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:outline-none ${
                      googleProfile
                        ? 'border-[#9ECBD0] bg-[#E6F3F5]/45'
                        : 'border-[#E6DDD6] bg-[#FAF6F0]/80 focus:bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="cadTel" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                    {t('cadTelLabel')}
                  </label>
                  <input
                    ref={cadTelInputRef}
                    id="cadTel"
                    type="tel"
                    value={cadTel}
                    onChange={(e) => setCadTel(e.target.value)}
                    placeholder={t('cadTelPh')}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cadEntrada" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                    {t('cadEntradaLabel')}
                  </label>
                  <input
                    id="cadEntrada"
                    type="date"
                    required
                    value={cadEntrada}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCadEntrada(next);
                      if (cadSaidaAutoGoogle && next) {
                        setCadSaida(addDaysIso(next, 7));
                      } else if (cadSaida && next && cadSaida < next) {
                        setCadSaida(next);
                      }
                    }}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cadSaida" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                    {t('cadSaidaLabel')}
                  </label>
                  <input
                    id="cadSaida"
                    type="date"
                    min={cadEntrada || undefined}
                    value={cadSaida}
                    onChange={(e) => {
                      setCadSaida(e.target.value);
                      setCadSaidaAutoGoogle(false);
                    }}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#5A6E71]">
                    {cadSaidaAutoGoogle ? t('cadSaidaGoogleAutoHint') : t('cadSaidaHint')}
                  </p>
                </div>
              </div>

              {/* Optional Profile Photo */}
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                  {t('fotoPerfilLabel')}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => perfilFileInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    <FolderOpen className="h-4 w-4 text-[#006D79]" />
                    <span>{t('escolherArquivo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => perfilCamInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    <Camera className="h-4 w-4 text-[#006D79]" />
                    <span>{t('tirarFoto')}</span>
                  </button>
                </div>
                <input
                  ref={perfilFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e, 'perfil')}
                />
                <input
                  ref={perfilCamInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e, 'perfil')}
                />
                {perfilPreview && (
                  <div className="mt-3 inline-flex items-center gap-3 rounded-xl border border-[#9ECBD0]/70 bg-[#E6F3F5]/45 p-2 pr-3">
                    <img
                      src={perfilPreview}
                      alt={t('fotoPerfilLabel')}
                      referrerPolicy="no-referrer"
                      onError={() => setPerfilPreview('')}
                      className="h-16 w-16 shrink-0 rounded-full border-2 border-[#006D79] bg-white object-cover"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-[#1E2E2E]">
                        {perfilFile ? perfilFile.name : googleProfile?.displayName || t('fotoPerfilLabel')}
                      </p>
                      {(perfilFile || !googleProfile?.photoUrl) && (
                        <button
                          type="button"
                          onClick={() => handleClearPhoto('perfil')}
                          className="mt-1 inline-flex cursor-pointer items-center gap-1 font-medium text-red-700 hover:underline"
                        >
                          <X className="h-3 w-3" />
                          <span>{lang === 'es' ? 'Quitar' : lang === 'en' ? 'Remove' : lang === 'ca' ? 'Treure' : 'Remover'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional ID Document Photo */}
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                  {t('fotoDocLabel')}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    <FolderOpen className="h-4 w-4 text-[#006D79]" />
                    <span>{t('escolherArquivo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docCamInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#9ECBD0] hover:bg-[#FAF6F0]"
                  >
                    <Camera className="h-4 w-4 text-[#006D79]" />
                    <span>{t('tirarFoto')}</span>
                  </button>
                </div>
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e, 'doc')}
                />
                <input
                  ref={docCamInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e, 'doc')}
                />
                {docPreview && (
                  <div className="mt-3 inline-flex items-center gap-3 rounded-xl border border-[#9ECBD0]/70 bg-[#E6F3F5]/45 p-2 pr-3">
                    <img
                      src={docPreview}
                      alt={t('fotoDocLabel')}
                      referrerPolicy="no-referrer"
                      onError={() => setDocPreview('')}
                      className="h-20 w-32 shrink-0 rounded-lg border border-[#006D79]/40 bg-white object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleClearPhoto('doc')}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{lang === 'es' ? 'Quitar' : lang === 'en' ? 'Remove' : lang === 'ca' ? 'Treure' : 'Remover'}</span>
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#5A6E71]">{t('fotosOpcionais')}</p>

              {cadStatus && (
                <div
                  role="status"
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
                    cadStatus.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {cadStatus.type === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  )}
                  <span>{cadStatus.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="kmc-btn-primary flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{submitting ? t('enviandoCadastro') : t('enviarCadastroBtn')}</span>
              </button>
            </form>
          )}
        </div>
      </section>

      <VolunteerQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        lang={lang}
      />
    </div>
  );
};
