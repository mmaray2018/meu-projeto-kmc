import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Link2,
  Music,
  Play,
  RotateCcw,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { LangCode } from '../types';
import { uploadAudioFile, upsertConfigKey } from '../services/supabase';
import {
  clearCustomSound,
  getCustomSoundConfig,
  parseGlobalCustomSound,
  playNotificationSound,
  previewCustomAudio,
  saveCustomSoundFile,
  saveCustomSoundUrl,
  stopNotificationSound,
  subscribeSoundPlayback,
  type SoundScope,
} from '../utils/soundAlert';

interface CustomSoundModalProps {
  open: boolean;
  onClose: () => void;
  scope: SoundScope;
  lang: LangCode;
  globalSoundRaw?: string | null;
  onSaved?: () => Promise<void> | void;
}

export const SOUND_BUTTON_LABELS: Record<
  LangCode,
  { ringtone: string; ringtoneTitle: string; stop: string }
> = {
  pt: { ringtone: 'Toque', ringtoneTitle: 'Toque / Música das Mensagens', stop: 'Parar' },
  es: { ringtone: 'Tono', ringtoneTitle: 'Tono / Música de Mensajes', stop: 'Detener' },
  en: { ringtone: 'Tone', ringtoneTitle: 'Message Ringtone / Music', stop: 'Stop' },
  ca: { ringtone: 'To', ringtoneTitle: 'To / Música dels Missatges', stop: 'Aturar' },
};

const SOUND_I18N: Record<
  LangCode,
  {
    title: string;
    subtitleVol: string;
    subtitleAdmin: string;
    currentLabel: string;
    defaultBell: string;
    globalFromAdmin: string;
    localFileTag: string;
    customUrlTag: string;
    uploadTitle: string;
    uploadHint: string;
    chooseFileBtn: string;
    orDivider: string;
    urlLabel: string;
    urlPlaceholder: string;
    adminShareToggle: string;
    adminShareHint: string;
    testBtn: string;
    stopBtn: string;
    resetBtn: string;
    saveBtn: string;
    savingBtn: string;
    savedOk: string;
    savedLocalOnlyNote: string;
    resetOk: string;
    errInvalidFile: string;
    errTestPlay: string;
    errNothingSelected: string;
    closeLabel: string;
  }
> = {
  pt: {
    title: 'Toque / Música das Mensagens',
    subtitleVol:
      'Escolha qualquer música ou toque do seu aparelho (MP3, WAV, M4A, OGG, AAC, FLAC) ou cole um link de áudio para tocar quando chegarem mensagens.',
    subtitleAdmin:
      'Suba uma música ou cole uma URL de áudio para tocar quando chegarem mensagens no painel Admin — e, se desejar, defina como padrão para os voluntários.',
    currentLabel: 'Toque atual',
    defaultBell: 'Sino suave padrão do app',
    globalFromAdmin: 'Padrão definido pela Administração',
    localFileTag: 'Arquivo do aparelho',
    customUrlTag: 'Link de áudio (URL)',
    uploadTitle: '1. Subir arquivo de música ou toque (todos os formatos)',
    uploadHint: 'Aceita MP3, WAV, OGG, M4A, AAC, FLAC, WebM, OPUS e toques do celular.',
    chooseFileBtn: 'Escolher áudio no aparelho',
    orDivider: 'ou',
    urlLabel: '2. Colar URL direta de áudio / música',
    urlPlaceholder: 'https://exemplo.com/toque-ou-musica.mp3',
    adminShareToggle: 'Usar também como toque padrão para todos os voluntários',
    adminShareHint:
      'Voluntários sem toque próprio ouvirão esta música automaticamente ao receber mensagens.',
    testBtn: 'Testar / Ouvir',
    stopBtn: 'Parar',
    resetBtn: 'Usar sino padrão',
    saveBtn: 'Salvar toque',
    savingBtn: 'Salvando...',
    savedOk: 'Toque salvo com sucesso!',
    savedLocalOnlyNote:
      'Toque salvo neste aparelho! (O servidor não aceitou o upload público desse formato para outros aparelhos; para compartilhar com todos, use um link URL.)',
    resetOk: 'Sino padrão restaurado!',
    errInvalidFile: 'Selecione um arquivo de áudio válido.',
    errTestPlay:
      'Não foi possível reproduzir este link ou formato aqui. Verifique se a URL aponta direto para um arquivo de áudio.',
    errNothingSelected: 'Escolha um arquivo de áudio ou cole uma URL antes de salvar.',
    closeLabel: 'Fechar',
  },
  es: {
    title: 'Tono / Música de Mensajes',
    subtitleVol:
      'Elige cualquier música o tono de tu dispositivo (MP3, WAV, M4A, OGG, AAC, FLAC) o pega un enlace de audio para cuando lleguen mensajes.',
    subtitleAdmin:
      'Sube una música o pega una URL de audio para las alertas de mensajes del Admin y, si quieres, establécelo para los voluntarios.',
    currentLabel: 'Tono actual',
    defaultBell: 'Campana suave predeterminada',
    globalFromAdmin: 'Predeterminado por Administración',
    localFileTag: 'Archivo del dispositivo',
    customUrlTag: 'Enlace de audio (URL)',
    uploadTitle: '1. Subir archivo de música o tono (todos los formatos)',
    uploadHint: 'Compatible con MP3, WAV, OGG, M4A, AAC, FLAC, WebM y OPUS.',
    chooseFileBtn: 'Elegir audio del dispositivo',
    orDivider: 'o',
    urlLabel: '2. Pegar URL directa de audio / música',
    urlPlaceholder: 'https://ejemplo.com/tono-o-musica.mp3',
    adminShareToggle: 'Usar también como tono predeterminado para todos los voluntarios',
    adminShareHint:
      'Los voluntarios que no elijan su propio tono escucharán esta música al recibir mensajes.',
    testBtn: 'Probar / Escuchar',
    stopBtn: 'Detener',
    resetBtn: 'Usar campana padrão',
    saveBtn: 'Guardar tono',
    savingBtn: 'Guardando...',
    savedOk: '¡Tono guardado con éxito!',
    savedLocalOnlyNote:
      '¡Tono guardado en este dispositivo! (Para compartir con otros dispositivos usa una URL directa.)',
    resetOk: '¡Campana predeterminada restaurada!',
    errInvalidFile: 'Selecciona un archivo de audio válido.',
    errTestPlay: 'No se pudo reproducir este enlace o formato en este navegador.',
    errNothingSelected: 'Elige un archivo de audio o pega una URL antes de guardar.',
    closeLabel: 'Cerrar',
  },
  en: {
    title: 'Message Ringtone / Music',
    subtitleVol:
      'Upload any ringtone or song from your device (MP3, WAV, M4A, OGG, AAC, FLAC) or paste an audio URL to play when messages arrive.',
    subtitleAdmin:
      'Upload music or paste an audio URL for Admin message alerts — and optionally set it as the default tone for volunteers.',
    currentLabel: 'Current tone',
    defaultBell: 'Default app bell chime',
    globalFromAdmin: 'Default set by Admin',
    localFileTag: 'Device audio file',
    customUrlTag: 'Audio link (URL)',
    uploadTitle: '1. Upload music or ringtone file (all formats)',
    uploadHint: 'Supports MP3, WAV, OGG, M4A, AAC, FLAC, WebM, and OPUS.',
    chooseFileBtn: 'Choose audio file',
    orDivider: 'or',
    urlLabel: '2. Paste direct audio / music URL',
    urlPlaceholder: 'https://example.com/ringtone.mp3',
    adminShareToggle: 'Also set as default tone for all volunteers',
    adminShareHint:
      'Volunteers without their own custom tone will hear this automatically when messages arrive.',
    testBtn: 'Test / Play',
    stopBtn: 'Stop',
    resetBtn: 'Use default bell',
    saveBtn: 'Save tone',
    savingBtn: 'Saving...',
    savedOk: 'Ringtone saved successfully!',
    savedLocalOnlyNote:
      'Saved on this device! (To share across devices, paste a direct audio URL.)',
    resetOk: 'Default bell restored!',
    errInvalidFile: 'Please select a valid audio file.',
    errTestPlay: 'Could not play this audio link or format in your browser.',
    errNothingSelected: 'Choose an audio file or paste a URL before saving.',
    closeLabel: 'Close',
  },
  ca: {
    title: 'To / Música dels Missatges',
    subtitleVol:
      'Tria qualsevol música o to del teu dispositiu (MP3, WAV, M4A, OGG, AAC, FLAC) o enganxa un enllaç d’àudio quan arribin missatges.',
    subtitleAdmin:
      'Puja una música o enganxa una URL d’àudio per als avisos de missatges de l’Admin i, si vols, defineix-ho per als voluntaris.',
    currentLabel: 'To actual',
    defaultBell: 'Campana suau predeterminada',
    globalFromAdmin: 'Predeterminat per Administració',
    localFileTag: 'Arxiu del dispositiu',
    customUrlTag: 'Enllaç d’àudio (URL)',
    uploadTitle: '1. Pujar arxiu de música o to (tots els formats)',
    uploadHint: 'Compatible amb MP3, WAV, OGG, M4A, AAC, FLAC, WebM i OPUS.',
    chooseFileBtn: 'Triar àudio al dispositiu',
    orDivider: 'o',
    urlLabel: '2. Enganxar URL directa d’àudio / música',
    urlPlaceholder: 'https://exemple.com/to-o-musica.mp3',
    adminShareToggle: 'Utilitzar també com a to per defecte per a tots els voluntaris',
    adminShareHint:
      'Els voluntaris que no tinguin to propi sentiran aquesta música quan arribin missatges.',
    testBtn: 'Provar / Escoltar',
    stopBtn: 'Aturar',
    resetBtn: 'Usar campana per defecte',
    saveBtn: 'Desar to',
    savingBtn: 'Desant...',
    savedOk: 'To desat correctament!',
    savedLocalOnlyNote:
      'To desat en aquest dispositiu! (Per compartir-ho amb tots, utilitza una URL directa.)',
    resetOk: 'Campana per defecte restaurada!',
    errInvalidFile: 'Selecciona un arxiu d’àudio vàlid.',
    errTestPlay: 'No s’ha pogut reproduir aquest enllaç o format en aquest navegador.',
    errNothingSelected: 'Tria un arxiu d’àudio o enganxa una URL abans de desar.',
    closeLabel: 'Tancar',
  },
};

export const CustomSoundModal: React.FC<CustomSoundModalProps> = ({
  open,
  onClose,
  scope,
  lang,
  globalSoundRaw,
  onSaved,
}) => {
  const txt = SOUND_I18N[lang] || SOUND_I18N.pt;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [shareWithVolunteers, setShareWithVolunteers] = useState(scope === 'admin');
  const [saving, setSaving] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [currentSummary, setCurrentSummary] = useState('');

  const refreshSummary = () => {
    const localCfg = getCustomSoundConfig(scope);
    const globalCfg = parseGlobalCustomSound(globalSoundRaw);
    if (localCfg.source === 'file') {
      setCurrentSummary(`${txt.localFileTag}: ${localCfg.fileName || 'Audio'}`);
    } else if (localCfg.source === 'url' && localCfg.url) {
      setCurrentSummary(`${txt.customUrlTag}: ${localCfg.fileName || localCfg.url}`);
    } else if (globalCfg.url) {
      setCurrentSummary(`${txt.globalFromAdmin}: ${globalCfg.name || globalCfg.url}`);
    } else {
      setCurrentSummary(txt.defaultBell);
    }
  };

  useEffect(() => {
    if (!open) return;
    const localCfg = getCustomSoundConfig(scope);
    const globalCfg = parseGlobalCustomSound(globalSoundRaw);
    setSelectedFile(null);
    setUrlInput(
      localCfg.source === 'url'
        ? localCfg.url || ''
        : scope === 'admin' && globalCfg.url
          ? globalCfg.url
          : ''
    );
    setShareWithVolunteers(scope === 'admin');
    setStatusMsg(null);
    refreshSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope, globalSoundRaw, lang]);

  useEffect(() => {
    return subscribeSoundPlayback((isPlaying) => {
      setPlaying(isPlaying);
    });
  }, []);

  if (!open) return null;

  const handleClose = () => {
    stopNotificationSound();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    const isAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus|amr|3gp|wma|aiff)$/i.test(file.name);
    if (!isAudio) {
      setStatusMsg({ ok: false, text: txt.errInvalidFile });
      return;
    }
    setSelectedFile(file);
    setStatusMsg(null);
  };

  const handleTest = async () => {
    setStatusMsg(null);
    if (selectedFile) {
      const ok = await previewCustomAudio({ type: 'file', file: selectedFile });
      if (!ok) setStatusMsg({ ok: false, text: txt.errTestPlay });
      return;
    }
    if (urlInput.trim()) {
      const ok = await previewCustomAudio({ type: 'url', url: urlInput.trim() });
      if (!ok) setStatusMsg({ ok: false, text: txt.errTestPlay });
      return;
    }
    await playNotificationSound(scope, globalSoundRaw);
  };

  const handleSave = async () => {
    setStatusMsg(null);
    const trimmedUrl = urlInput.trim();
    if (!selectedFile && !trimmedUrl) {
      setStatusMsg({ ok: false, text: txt.errNothingSelected });
      return;
    }

    setSaving(true);
    try {
      let localOnlyFallback = false;

      if (selectedFile) {
        const savedLocal = await saveCustomSoundFile(scope, selectedFile);
        if (!savedLocal) {
          setStatusMsg({ ok: false, text: txt.errInvalidFile });
          setSaving(false);
          return;
        }
        if (scope === 'admin' && shareWithVolunteers) {
          const uploadedUrl = await uploadAudioFile(selectedFile);
          if (uploadedUrl) {
            await upsertConfigKey(
              'custom_message_sound',
              JSON.stringify({ url: uploadedUrl, name: selectedFile.name })
            );
          } else {
            localOnlyFallback = true;
          }
        }
      } else if (trimmedUrl) {
        await saveCustomSoundUrl(scope, trimmedUrl);
        if (scope === 'admin' && shareWithVolunteers) {
          await upsertConfigKey(
            'custom_message_sound',
            JSON.stringify({ url: trimmedUrl, name: trimmedUrl })
          );
        }
      }

      if (onSaved) {
        await onSaved();
      }
      refreshSummary();
      setSelectedFile(null);
      setStatusMsg({
        ok: true,
        text: localOnlyFallback ? txt.savedLocalOnlyNote : txt.savedOk,
      });
      await playNotificationSound(scope, trimmedUrl || globalSoundRaw);
    } catch {
      setStatusMsg({ ok: false, text: txt.errTestPlay });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      stopNotificationSound();
      await clearCustomSound(scope);
      setSelectedFile(null);
      setUrlInput('');
      if (scope === 'admin' && shareWithVolunteers) {
        await upsertConfigKey('custom_message_sound', '');
      }
      if (onSaved) {
        await onSaved();
      }
      refreshSummary();
      setStatusMsg({ ok: true, text: txt.resetOk });
      await previewCustomAudio({ type: 'default' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E6DDD6] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F3F5] text-[#006D79]">
              <Music className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#1E2E2E]">
                {txt.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#5A6E71]">
                {scope === 'admin' ? txt.subtitleAdmin : txt.subtitleVol}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={txt.closeLabel}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#5A6E71] hover:bg-[#FAF6F0] hover:text-[#1E2E2E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-[#5A6E71]">{txt.currentLabel}: </span>
          <span className="break-all font-medium text-[#1E2E2E]">{currentSummary}</span>
        </div>

        <div className="space-y-3.5">
          {/* Option 1: Upload file */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-3.5">
            <p className="text-xs font-semibold text-[#1E2E2E]">{txt.uploadTitle}</p>
            <p className="mt-0.5 text-[11px] text-[#5A6E71]">{txt.uploadHint}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm,.opus,.amr,.3gp,.wma"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] px-3.5 py-2 text-xs font-semibold text-[#006D79] transition-colors hover:bg-[#d7edf0]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{txt.chooseFileBtn}</span>
              </button>
              {selectedFile && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#E6F4EE] px-2.5 py-1 text-xs font-medium text-[#1E6B4B]">
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="max-w-[220px] truncate">{selectedFile.name}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-[#8C7E73]">
            <div className="h-px flex-1 bg-[#E6DDD6]" />
            <span>{txt.orDivider}</span>
            <div className="h-px flex-1 bg-[#E6DDD6]" />
          </div>

          {/* Option 2: Audio URL */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-3.5">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#1E2E2E]">
              <Link2 className="h-3.5 w-3.5 text-[#006D79]" />
              <span>{txt.urlLabel}</span>
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (selectedFile) setSelectedFile(null);
              }}
              placeholder={txt.urlPlaceholder}
              className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/60 px-3 py-2 text-xs text-[#1E2E2E] outline-none transition-colors focus:border-[#006D79] focus:bg-white"
            />
          </div>

          {scope === 'admin' && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-3 text-xs">
              <input
                type="checkbox"
                checked={shareWithVolunteers}
                onChange={(e) => setShareWithVolunteers(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#006D79]"
              />
              <div>
                <span className="font-semibold text-[#1E2E2E]">{txt.adminShareToggle}</span>
                <p className="mt-0.5 text-[11px] text-[#5A6E71]">{txt.adminShareHint}</p>
              </div>
            </label>
          )}
        </div>

        {statusMsg && (
          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
              statusMsg.ok
                ? 'border-[#B8DEC8] bg-[#E6F4EE] text-[#1E6B4B]'
                : 'border-[#F2B8B5] bg-[#FDECEC] text-[#9E2A2B]'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DDD6] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTest()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0]"
            >
              <Play className="h-3.5 w-3.5 text-[#006D79]" />
              <span>{txt.testBtn}</span>
            </button>

            {playing && (
              <button
                type="button"
                onClick={stopNotificationSound}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#F2B8B5] bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#9E2A2B] hover:bg-[#fbdcdc]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{txt.stopBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-medium text-[#5A6E71] hover:bg-[#FAF6F0] hover:text-[#1E2E2E] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{txt.resetBtn}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#006D79] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#005862] disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? txt.savingBtn : txt.saveBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
