import React, { useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, FolderOpen, UserPlus, LogIn, AlertCircle, X } from 'lucide-react';
import type { Volunteer } from '../types';
import type { TranslationKeys } from '../i18n/translations';
import { postSeguroVol, uploadFotoVol, isPendenteVol } from '../services/supabase';
import { recordVolunteerHistory } from '../services/volunteerHistory';
import { lsSet } from '../utils/storage';
import { normalizeText } from '../utils/volunteerScope';
import { KMC_LOGO_PATH } from '../constants/programa';

interface EntryViewProps {
  volunteers: Volunteer[];
  loading: boolean;
  t: (key: TranslationKeys) => string;
  onEnterVolunteer: (id: string, nome: string) => void;
  onEnterPending: (id: string, nome: string) => void;
  onReload: () => Promise<void>;
}

export const EntryView: React.FC<EntryViewProps> = ({
  volunteers,
  loading,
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

  const [showSignup, setShowSignup] = useState(false);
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
      <section className="rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-7">
        <div className="mb-6 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left sm:gap-5">
          <img
            src={KMC_LOGO_PATH}
            alt="Budisme Kadampa NKT-IKBU Barcelona"
            referrerPolicy="no-referrer"
            className="mb-4 h-32 w-32 shrink-0 rounded-2xl border border-[#E6DDD6] bg-[#F6F6F6] object-contain p-1 sm:mb-0 sm:h-36 sm:w-36"
          />
          <div>
            <p className="text-xs font-medium text-[#3E7480]">{t('appSubtitle')}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1E2E2E]">
              {t('whoAreYou')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5A6E71]">{t('entryDesc')}</p>
          </div>
        </div>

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
              className="min-h-[48px] w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2.5 text-base text-[#1E2E2E] transition-colors focus:border-[#3E7480] focus:outline-none focus:ring-2 focus:ring-[#3E7480]/20"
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
              className="min-h-[48px] w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#8A9A9C] transition-colors focus:border-[#3E7480] focus:outline-none focus:ring-2 focus:ring-[#3E7480]/20"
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
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FAB80E] px-5 py-3 text-sm font-bold text-[#1E2E2E] transition-transform duration-150 hover:bg-[#eab00c] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E2E2E]"
          >
            <LogIn className="h-4 w-4 shrink-0" />
            <span>{t('enterBtn')}</span>
          </button>
        </form>

        {/* Divider & New Volunteer CTA */}
        <div className="my-6 flex items-center gap-3 text-xs font-medium text-[#7D8F91]">
          <div className="h-px flex-1 bg-[#E6DDD6]" />
          <span>{t('ouWord')}</span>
          <div className="h-px flex-1 bg-[#E6DDD6]" />
        </div>

        <button
          type="button"
          onClick={() => {
            setShowSignup((prev) => !prev);
            setCadStatus(null);
          }}
          className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-5 py-3 text-sm font-bold text-[#1E2E2E] transition-colors duration-150 hover:border-[#3E7480] hover:bg-[#EAF2F4]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7480]"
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

        {/* Expanded New Volunteer Sign-up Form */}
        {showSignup && (
          <form
            onSubmit={handleSignup}
            className="mt-5 space-y-4 border-t border-[#E6DDD6] pt-5"
          >
            <div>
              <h2 className="text-lg font-bold text-[#1E2E2E]">{t('cadastroTitle')}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5A6E71]">{t('cadastroDesc')}</p>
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
                className="min-h-[48px] w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#8A9A9C] focus:border-[#3E7480] focus:outline-none focus:ring-2 focus:ring-[#3E7480]/20"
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
                  className="min-h-[48px] w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#8A9A9C] focus:border-[#3E7480] focus:outline-none focus:ring-2 focus:ring-[#3E7480]/20"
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
                  className="min-h-[48px] w-full rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-3.5 py-2.5 text-base text-[#1E2E2E] placeholder:text-[#8A9A9C] focus:border-[#3E7480] focus:outline-none focus:ring-2 focus:ring-[#3E7480]/20"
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
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]/40"
                >
                  <FolderOpen className="h-4 w-4 text-[#3E7480]" />
                  <span>{t('escolherArquivo')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => perfilCamInputRef.current?.click()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]/40"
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
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]/40"
                >
                  <FolderOpen className="h-4 w-4 text-[#3E7480]" />
                  <span>{t('escolherArquivo')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => docCamInputRef.current?.click()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]/40"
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

            <p className="text-xs text-[#6B7E80]">{t('fotosOpcionais')}</p>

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
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3E7480] px-5 py-3 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#34636e] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7480]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{submitting ? t('enviandoCadastro') : t('enviarCadastroBtn')}</span>
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
