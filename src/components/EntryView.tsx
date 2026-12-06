import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, FolderOpen, UserPlus, LogIn, AlertCircle, X, QrCode } from 'lucide-react';
import type { LangCode, Volunteer } from '../types';
import type { TranslationKeys } from '../i18n/translations';
import { postSeguroVol, uploadFotoVol, isPendenteVol } from '../services/supabase';
import { recordVolunteerHistory } from '../services/volunteerHistory';
import { lsSet } from '../utils/storage';
import { normalizeText } from '../utils/volunteerScope';
import { KMC_LOGO_PATH } from '../constants/programa';
import { VolunteerQrModal } from './VolunteerQrModal';

interface EntryViewProps {
  volunteers: Volunteer[];
  loading: boolean;
  lang?: LangCode;
  initialShowSignup?: boolean;
  t: (key: TranslationKeys) => string;
  onEnterVolunteer: (id: string, nome: string) => void;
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
  const approvedVolunteers = useMemo(
    () => volunteers.filter((v) => !isPendenteVol(v)),
    [volunteers]
  );

  const [selectedId, setSelectedId] = useState('');
  const [typedName, setTypedName] = useState('');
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
  const [perfilFile, setPerfilFile] = useState<File | null>(null);
  const [perfilPreview, setPerfilPreview] = useState<string>('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docPreview, setDocPreview] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [cadStatus, setCadStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const perfilFileInputRef = useRef<HTMLInputElement>(null);
  const perfilCamInputRef = useRef<HTMLInputElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const docCamInputRef = useRef<HTMLInputElement>(null);

  const handleEnter = (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError('');

    let id = selectedId;
    let nome = '';
    const trimmed = typedName.trim();

    if (id) {
      const found = volunteers.find((v) => String(v.id) === String(id));
      nome = found ? found.nome || found.name || '' : '';
    }

    if (!id && trimmed) {
      const trimmedNorm = normalizeText(trimmed);
      const found = volunteers.find(
        (v) => normalizeText(v.nome || v.name) === trimmedNorm
      );
      if (found) {
        id = String(found.id);
        nome = found.nome || found.name || '';
      } else {
        id = `nome:${trimmed}`;
        nome = trimmed;
      }
    }

    if (!id) {
      setEntryError(t('chooseNameOrWrite'));
      return;
    }

    const nomeNorm = normalizeText(nome);
    const vCheck =
      volunteers.find((v) => String(v.id) === String(id)) ||
      volunteers.find((v) => normalizeText(v.nome || v.name) === nomeNorm);

    if (vCheck && isPendenteVol(vCheck)) {
      onEnterPending(String(vCheck.id), vCheck.nome || vCheck.name || nome);
      return;
    }

    onEnterVolunteer(id, nome);
  };

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'perfil' | 'doc'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (kind === 'perfil') {
      setPerfilFile(file);
      setPerfilPreview(url);
    } else {
      setDocFile(file);
      setDocPreview(url);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCadStatus(null);

    const nome = cadNome.trim();
    const email = cadEmail.trim();
    const tel = cadTel.trim();

    if (!nome) {
      setCadStatus({ type: 'err', text: t('nomeObrigatorio') });
      return;
    }
    if (!tel) {
      setCadStatus({ type: 'err', text: t('telObrigatorio') });
      return;
    }

    setSubmitting(true);
    try {
      let fotoPerfilUrl = '';
      let fotoDocUrl = '';

      if (perfilFile) {
        fotoPerfilUrl = await uploadFotoVol(perfilFile);
      }
      if (docFile) {
        fotoDocUrl = await uploadFotoVol(docFile);
      }

      let notas = 'PENDENTE_APROVACAO';
      if (fotoPerfilUrl) notas += ` | foto_perfil:${fotoPerfilUrl}`;
      if (fotoDocUrl) notas += ` | foto_documento:${fotoDocUrl}`;

      const hoje = new Date().toISOString().slice(0, 10);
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
        data_entrada: hoje,
      };

      const criado = await postSeguroVol<Volunteer>('voluntarios', payload);
      const createdRow = Array.isArray(criado) && criado[0] ? criado[0] : null;
      const id =
        createdRow && createdRow.id ? String(createdRow.id) : `nome:${nome}`;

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
          data_entrada: hoje,
        },
        {
          status: 'pendente',
          origem: 'auto_cadastro',
          fotoPerfil: fotoPerfilUrl || null,
          fotoDocumento: fotoDocUrl || null,
        }
      ).catch(() => {});

      lsSet('kmc_vol_pendente_id', id);
      lsSet('kmc_vol_pendente_nome', nome);
      lsSet('kmc_vol_id', id);

      setCadStatus({ type: 'ok', text: t('cadastroEnviado') });
      await onReload();
      onEnterPending(id, nome);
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
          <form onSubmit={handleEnter} className="space-y-4">
            <div>
              <label htmlFor="volSelect" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                {t('selectName')}
              </label>
              <select
                id="volSelect"
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  if (e.target.value) setTypedName('');
                  setEntryError('');
                }}
                className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] transition-all focus:border-[#3E7480] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3E7480]/15"
              >
                <option value="">
                  {loading
                    ? t('loadingOption')
                    : approvedVolunteers.length > 0
                    ? t('chooseOption')
                    : t('noVolYet')}
                </option>
                {approvedVolunteers.map((v) => (
                  <option key={String(v.id)} value={String(v.id)}>
                    {v.nome || v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="volNomeInput" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                {t('orWriteName')}
              </label>
              <input
                id="volNomeInput"
                type="text"
                value={typedName}
                onChange={(e) => {
                  setTypedName(e.target.value);
                  if (e.target.value.trim()) setSelectedId('');
                  setEntryError('');
                }}
                placeholder={t('namePlaceholder')}
                className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 transition-all focus:border-[#3E7480] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3E7480]/15"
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
              className="kmc-btn-primary flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>{t('enterBtn')}</span>
            </button>
          </form>

          {/* Divider & New Volunteer CTA */}
          <div className="my-6 flex items-center gap-3 text-xs font-medium text-[#5A6E71]">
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
              className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 px-5 py-2.5 text-sm font-semibold text-[#1E2E2E] transition-all hover:border-[#BBD6DC] hover:bg-white"
            >
              {showSignup ? (
                <>
                  <X className="h-4 w-4 shrink-0" />
                  <span>{t('cancelarCadastro')}</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 shrink-0 text-[#3E7480]" />
                  <span>{t('souNovoBtn')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              title={t('qrAccessTitle')}
              aria-label={t('qrAccessTitle')}
              className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2.5 text-xs font-semibold text-[#1E2E2E] transition-all hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
            >
              <QrCode className="h-4 w-4 text-[#3E7480]" />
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
                  className="cursor-pointer text-xs font-semibold text-[#3E7480] hover:underline"
                >
                  {t('qrAlreadyRegistered')}
                </button>
              </div>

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
                  className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#3E7480] focus:bg-white focus:outline-none"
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
                    onChange={(e) => setCadEmail(e.target.value)}
                    placeholder={t('cadEmailPh')}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#3E7480] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cadTel" className="mb-1.5 block text-sm font-semibold text-[#1E2E2E]">
                    {t('cadTelLabel')}
                  </label>
                  <input
                    id="cadTel"
                    type="tel"
                    value={cadTel}
                    onChange={(e) => setCadTel(e.target.value)}
                    placeholder={t('cadTelPh')}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#3E7480] focus:bg-white focus:outline-none"
                  />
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
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
                  >
                    <FolderOpen className="h-4 w-4 text-[#3E7480]" />
                    <span>{t('escolherArquivo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => perfilCamInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
                  >
                    <Camera className="h-4 w-4 text-[#3E7480]" />
                    <span>{t('tirarFoto')}</span>
                  </button>
                </div>
                <input
                  ref={perfilFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e, 'perfil')}
                />
                <input
                  ref={perfilCamInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e, 'perfil')}
                />
                {perfilPreview && (
                  <img
                    src={perfilPreview}
                    alt={t('fotoPerfilLabel')}
                    className="mt-3 h-20 w-20 rounded-full border-2 border-[#3E7480] object-cover"
                  />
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
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
                  >
                    <FolderOpen className="h-4 w-4 text-[#3E7480]" />
                    <span>{t('escolherArquivo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docCamInputRef.current?.click()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-medium text-[#1E2E2E] hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
                  >
                    <Camera className="h-4 w-4 text-[#3E7480]" />
                    <span>{t('tirarFoto')}</span>
                  </button>
                </div>
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e, 'doc')}
                />
                <input
                  ref={docCamInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e, 'doc')}
                />
                {docPreview && (
                  <img
                    src={docPreview}
                    alt={t('fotoDocLabel')}
                    className="mt-3 h-24 w-40 rounded-xl border-2 border-[#3E7480] object-cover"
                  />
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
