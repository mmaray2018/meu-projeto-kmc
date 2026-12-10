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
  isVoiceAlertEnabled,
  normalizeExternalAudioUrl,
  parseGlobalCustomSound,
  playNotificationSound,
  previewCustomAudio,
  saveCustomSoundFile,
  saveCustomSoundUrl,
  setVoiceAlertEnabled,
  speakMessageAlert,
  stopNotificationSound,
  subscribeSoundPlayback,
  type AudioPreviewFailureReason,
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
    urlHint: string;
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
    errUnsupportedFile: string;
    errWebStreamingPage: string;
    errNotDirectAudio: string;
    errTooLarge: string;
    errTestPlay: string;
    errSaveFailed: string;
    errNothingSelected: string;
    voiceToggleLabel: string;
    voiceToggleHint: string;
    testVoiceBtn: string;
    closeLabel: string;
  }
> = {
  pt: {
    title: 'Toque / Música das Mensagens',
    subtitleVol:
      'Suba qualquer música ou toque do seu aparelho (MP3, WAV, M4A, OGG, AAC, FLAC) ou cole um link de áudio para tocar quando chegarem mensagens.',
    subtitleAdmin:
      'Suba uma música ou cole uma URL de áudio para tocar quando chegarem mensagens no painel Admin — e, se desejar, defina como padrão para os voluntários.',
    currentLabel: 'Toque atual',
    defaultBell: 'Sino suave padrão do app',
    globalFromAdmin: 'Padrão definido pela Administração',
    localFileTag: 'Arquivo do aparelho',
    customUrlTag: 'Link de áudio (URL)',
    uploadTitle: '1. Subir arquivo de música ou toque (todos os formatos)',
    uploadHint: 'Aceita MP3, MP4, WAV, OGG, M4A, AAC, FLAC, WebM, OPUS e toques do celular.',
    chooseFileBtn: 'Escolher áudio no aparelho',
    orDivider: 'ou',
    urlLabel: '2. Colar URL de áudio / música',
    urlHint:
      'Aceita links diretos (.mp3, .wav, .ogg, .m4a), Dropbox ou Google Drive público. Para YouTube/Spotify, baixe o áudio no aparelho e envie na opção 1.',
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
      'Toque salvo neste aparelho! (O servidor não aceitou o upload público desse formato para outros aparelhos; para compartilhar com todos, use um link URL direto ou Google Drive/Dropbox.)',
    resetOk: 'Sino padrão restaurado!',
    errInvalidFile: 'Selecione um arquivo de áudio válido.',
    errUnsupportedFile:
      'Este formato específico de arquivo não pôde ser decodificado por este navegador. Tente enviar em MP3, WAV, M4A, OGG ou AAC.',
    errWebStreamingPage:
      'Links do YouTube, Spotify ou redes sociais abrem páginas da web, não arquivos de áudio diretos. Baixe a música no aparelho e envie pelo botão "Escolher áudio no aparelho".',
    errNotDirectAudio:
      'Esse link abre uma página da web em vez de um arquivo de áudio direto (.mp3, .wav, .m4a, .ogg). Use um link direto ou envie o arquivo do aparelho.',
    errTooLarge: 'O arquivo dessa URL ultrapassa 15 MB. Use um arquivo menor ou suba direto do aparelho.',
    errTestPlay:
      'Não foi possível acessar ou reproduzir esta URL. Verifique se o link está público e aponta para um áudio válido.',
    errSaveFailed: 'Não foi possível salvar no servidor agora. Tente novamente.',
    errNothingSelected: 'Escolha um arquivo de áudio ou cole uma URL antes de salvar.',
    voiceToggleLabel: 'Aviso por voz: "Você tem uma mensagem"',
    voiceToggleHint:
      'Quando a administração enviar uma mensagem individual para você, o app fala o aviso no seu idioma ativo.',
    testVoiceBtn: 'Ouvir voz',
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
    uploadHint: 'Compatible con MP3, MP4, WAV, OGG, M4A, AAC, FLAC, WebM y OPUS.',
    chooseFileBtn: 'Elegir audio del dispositivo',
    orDivider: 'o',
    urlLabel: '2. Pegar URL de audio / música',
    urlHint:
      'Admite enlaces directos (.mp3, .wav, .ogg, .m4a), Dropbox o Google Drive público. Para YouTube/Spotify, descarga el audio y súbelo en la opción 1.',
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
      '¡Tono guardado en este dispositivo! (Para compartir con otros dispositivos usa una URL directa o Google Drive/Dropbox.)',
    resetOk: '¡Campana predeterminada restaurada!',
    errInvalidFile: 'Selecciona un archivo de audio válido.',
    errUnsupportedFile:
      'Este navegador no pudo decodificar este formato de archivo. Prueba con MP3, WAV, M4A, OGG o AAC.',
    errWebStreamingPage:
      'Los enlaces de YouTube, Spotify o redes sociales son páginas web, no archivos de audio directos. Descarga el audio y súbelo desde tu dispositivo.',
    errNotDirectAudio:
      'Este enlace abre una página web en lugar de un archivo de audio directo (.mp3, .wav, .m4a, .ogg).',
    errTooLarge: 'El archivo de esta URL supera los 15 MB. Sube el archivo directo desde tu dispositivo.',
    errTestPlay: 'No se pudo acceder o reproducir esta URL en este navegador.',
    errSaveFailed: 'No se pudo guardar en el servidor ahora. Inténtalo de nuevo.',
    errNothingSelected: 'Elige un archivo de audio o pega una URL antes de guardar.',
    voiceToggleLabel: 'Aviso por voz: "Tienes un mensaje"',
    voiceToggleHint:
      'Cuando administración te envíe un mensaje individual, la app dirá el aviso en tu idioma.',
    testVoiceBtn: 'Escuchar voz',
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
    uploadHint: 'Supports MP3, MP4, WAV, OGG, M4A, AAC, FLAC, WebM, and OPUS.',
    chooseFileBtn: 'Choose audio file',
    orDivider: 'or',
    urlLabel: '2. Paste audio / music URL',
    urlHint:
      'Supports direct links (.mp3, .wav, .ogg, .m4a), Dropbox, or public Google Drive. For YouTube/Spotify, download the audio file and upload in option 1.',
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
    errUnsupportedFile:
      'Your browser could not decode this specific file format. Please try MP3, WAV, M4A, OGG, or AAC.',
    errWebStreamingPage:
      'YouTube, Spotify, or social links are web pages rather than direct audio files. Download the audio and upload it using "Choose audio file".',
    errNotDirectAudio:
      'This URL opens a web page instead of a direct audio file (.mp3, .wav, .m4a, .ogg).',
    errTooLarge: 'The audio file at this URL exceeds 15 MB. Please upload it directly from your device.',
    errTestPlay: 'Could not reach or play this audio URL. Check that it is public.',
    errSaveFailed: 'Could not save to the server right now. Please try again.',
    errNothingSelected: 'Choose an audio file or paste a URL before saving.',
    voiceToggleLabel: 'Voice alert: "You have a message"',
    voiceToggleHint:
      'When Admin sends an individual message to you, the app speaks the alert in your language.',
    testVoiceBtn: 'Test voice',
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
    uploadHint: 'Compatible amb MP3, MP4, WAV, OGG, M4A, AAC, FLAC, WebM i OPUS.',
    chooseFileBtn: 'Triar àudio al dispositiu',
    orDivider: 'o',
    urlLabel: '2. Enganxar URL d’àudio / música',
    urlHint:
      'Accepta enllaços directes (.mp3, .wav, .ogg, .m4a), Dropbox o Google Drive públic. Per a YouTube/Spotify, descarrega l’àudio i puja’l a l’opció 1.',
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
    errUnsupportedFile:
      'Aquest navegador no ha pogut descodificar aquest format. Prova amb MP3, WAV, M4A, OGG o AAC.',
    errWebStreamingPage:
      'Els enllaços de YouTube, Spotify o xarxes socials són pàgines web, no arxius d’àudio directes. Descarrega l’àudio i puja’l des del dispositiu.',
    errNotDirectAudio:
      'Aquest enllaç obre una pàgina web en lloc d’un arxiu d’àudio directe (.mp3, .wav, .m4a, .ogg).',
    errTooLarge: 'L’arxiu d’aquesta URL supera els 15 MB. Puja’l directament des del dispositiu.',
    errTestPlay: 'No s’ha pogut accedir o reproduir aquesta URL.',
    errSaveFailed: 'No s’ha pogut desar al servidor ara. Torna-ho a provar.',
    errNothingSelected: 'Tria un arxiu d’àudio o enganxa una URL abans de desar.',
    voiceToggleLabel: 'Avís per veu: "Tens un missatge"',
    voiceToggleHint:
      'Quan administració t’enviï un missatge individual, l’app dirà l’avís en el teu idioma.',
    testVoiceBtn: 'Escoltar veu',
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
  const [voiceEnabled, setVoiceEnabled] = useState(() => isVoiceAlertEnabled());
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [currentSummary, setCurrentSummary] = useState('');

  const mapFailureReason = (reason?: AudioPreviewFailureReason): string => {
    switch (reason) {
      case 'web_streaming_page':
        return txt.errWebStreamingPage;
      case 'not_direct_audio':
        return txt.errNotDirectAudio;
      case 'too_large':
        return txt.errTooLarge;
      case 'unsupported_file_format':
        return txt.errUnsupportedFile;
      default:
        return txt.errTestPlay;
    }
  };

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
    setVoiceEnabled(isVoiceAlertEnabled());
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
      file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      file.type === 'application/ogg' ||
      /\.(mp3|wav|ogg|oga|m4a|mp4|aac|flac|webm|opus|amr|3gp|wma|aiff|caf)$/i.test(
        file.name
      );
    if (!isAudio) {
      setStatusMsg({ ok: false, text: txt.errInvalidFile });
      return;
    }
    setSelectedFile(file);
    setStatusMsg(null);
  };

  const handleTest = async () => {
    setStatusMsg(null);
    setTesting(true);
    try {
      if (selectedFile) {
        const res = await previewCustomAudio({ type: 'file', file: selectedFile });
        if (!res.ok) setStatusMsg({ ok: false, text: mapFailureReason(res.reason) });
        return;
      }
      if (urlInput.trim()) {
        const res = await previewCustomAudio({ type: 'url', url: urlInput.trim() });
        if (!res.ok) {
          setStatusMsg({ ok: false, text: mapFailureReason(res.reason) });
        } else if (res.resolvedUrl && res.resolvedUrl !== urlInput.trim()) {
          setUrlInput(res.resolvedUrl);
        }
        return;
      }
      await playNotificationSound(scope, globalSoundRaw);
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setStatusMsg(null);
    const trimmedUrl = normalizeExternalAudioUrl(urlInput);
    if (!selectedFile && !trimmedUrl) {
      setStatusMsg({ ok: false, text: txt.errNothingSelected });
      return;
    }

    setSaving(true);
    try {
      let localOnlyFallback = false;

      if (selectedFile) {
        const testFile = await previewCustomAudio({ type: 'file', file: selectedFile });
        if (!testFile.ok && testFile.reason === 'unsupported_file_format') {
          setStatusMsg({ ok: false, text: txt.errUnsupportedFile });
          setSaving(false);
          return;
        }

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
        const testUrl = await previewCustomAudio({ type: 'url', url: trimmedUrl });
        if (!testUrl.ok && testUrl.reason !== 'autoplay_blocked') {
          setStatusMsg({ ok: false, text: mapFailureReason(testUrl.reason) });
          setSaving(false);
          return;
        }

        const finalUrl = testUrl.resolvedUrl || trimmedUrl;
        setUrlInput(finalUrl);
        await saveCustomSoundUrl(scope, finalUrl);
        if (scope === 'admin' && shareWithVolunteers) {
          await upsertConfigKey(
            'custom_message_sound',
            JSON.stringify({ url: finalUrl, name: finalUrl })
          );
        }
      }

      if (onSaved) {
        try {
          await onSaved();
        } catch {
          // Ignore background reload errors after saving
        }
      }
      refreshSummary();
      setSelectedFile(null);
      setStatusMsg({
        ok: true,
        text: localOnlyFallback ? txt.savedLocalOnlyNote : txt.savedOk,
      });
    } catch {
      setStatusMsg({ ok: false, text: txt.errSaveFailed });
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
        try {
          await onSaved();
        } catch {
          // Ignore reload failure
        }
      }
      refreshSummary();
      setStatusMsg({ ok: true, text: txt.resetOk });
      await previewCustomAudio({ type: 'default' });
    } catch {
      setStatusMsg({ ok: false, text: txt.errSaveFailed });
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
              accept="audio/*,video/mp4,video/webm,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.webm,.opus,.amr,.3gp,.wma,.mp4,.aiff,.caf"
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
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1E2E2E]">
              <Link2 className="h-3.5 w-3.5 text-[#006D79]" />
              <span>{txt.urlLabel}</span>
            </label>
            <p className="mb-2 text-[11px] leading-relaxed text-[#5A6E71]">{txt.urlHint}</p>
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

          {scope === 'volunteer' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9ECBD0]/70 bg-[#E6F3F5]/55 p-3 text-xs">
              <label className="flex flex-1 cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={voiceEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setVoiceEnabled(next);
                    setVoiceAlertEnabled(next);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[#006D79]"
                />
                <div>
                  <span className="font-semibold text-[#1E2E2E]">{txt.voiceToggleLabel}</span>
                  <p className="mt-0.5 text-[11px] text-[#5A6E71]">{txt.voiceToggleHint}</p>
                </div>
              </label>
              <button
                type="button"
                onClick={() => void speakMessageAlert(lang)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#9ECBD0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#006D79] hover:bg-[#FAF6F0]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{txt.testVoiceBtn}</span>
              </button>
            </div>
          )}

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
            className={`mt-3 rounded-xl border px-3 py-2 text-xs leading-relaxed font-medium ${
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
              disabled={testing || saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-semibold text-[#1E2E2E] hover:bg-[#FAF6F0] disabled:opacity-50"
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
              disabled={saving || testing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-medium text-[#5A6E71] hover:bg-[#FAF6F0] hover:text-[#1E2E2E] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{txt.resetBtn}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || testing}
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
