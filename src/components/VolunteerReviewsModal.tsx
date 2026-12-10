import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Send,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { LangCode, Volunteer, VolunteerReview } from '../types';
import { parseVolunteerReviews, submitVolunteerReview } from '../services/reviews';
import { FUNCAO_LABELS } from '../i18n/adminTranslations';
import {
  getCachedRealtimeTranslation,
  requestRealtimeTranslations,
} from '../utils/realtimeTranslate';

interface VolunteerReviewsModalProps {
  open: boolean;
  onClose: () => void;
  volunteer: Volunteer | null;
  volId: string;
  lang: LangCode;
  reviewsRaw?: string | null;
  onSubmitted?: () => Promise<void> | void;
}

export const EXPERIENCE_TAB_LABELS: Record<LangCode, { nav: string; button: string }> = {
  pt: { nav: 'Experiência', button: 'Avaliar' },
  es: { nav: 'Experiencia', button: 'Opinar' },
  en: { nav: 'Experience', button: 'Review' },
  ca: { nav: 'Experiència', button: 'Valorar' },
};

const QUICK_TAG_IDS = [
  'acolhimento',
  'organizacao',
  'paz',
  'equipe',
  'aprendizado',
  'ambiente',
] as const;

const TAG_LABELS: Record<LangCode, Record<string, string>> = {
  pt: {
    acolhimento: 'Acolhimento',
    organizacao: 'Organização',
    paz: 'Paz & Meditação',
    equipe: 'Trabalho em Equipe',
    aprendizado: 'Aprendizado',
    ambiente: 'Ambiente Harmonioso',
  },
  es: {
    acolhimento: 'Acogida',
    organizacao: 'Organización',
    paz: 'Paz y Meditación',
    equipe: 'Trabajo en Equipo',
    aprendizado: 'Aprendizaje',
    ambiente: 'Ambiente Armonioso',
  },
  en: {
    acolhimento: 'Warm Welcome',
    organizacao: 'Organization',
    paz: 'Peace & Meditation',
    equipe: 'Teamwork',
    aprendizado: 'Learning',
    ambiente: 'Harmonious Space',
  },
  ca: {
    acolhimento: 'Acollida',
    organizacao: 'Organització',
    paz: 'Pau i Meditació',
    equipe: 'Treball en Equip',
    aprendizado: 'Aprenentatge',
    ambiente: 'Ambient Harmoniós',
  },
};

const MODAL_I18N: Record<
  LangCode,
  {
    title: string;
    subtitle: string;
    tabRate: string;
    tabWall: string;
    howWasIt: string;
    ratingLabels: Record<number, string>;
    tagsPrompt: string;
    commentLabel: string;
    commentPh: string;
    moderationHint: string;
    submitBtn: string;
    submittingBtn: string;
    submittedOk: string;
    submitErr: string;
    needContent: string;
    avgLabel: string;
    reviewsCountLabel: string;
    noApprovedYet: string;
    pendingBadge: string;
    closeLabel: string;
  }
> = {
  pt: {
    title: 'Sua Experiência no Centro',
    subtitle: 'Avalie com estrelas e conte brevemente como está sendo seu voluntariado.',
    tabRate: 'Deixar avaliação',
    tabWall: 'Experiências',
    howWasIt: 'Como você avalia sua experiência?',
    ratingLabels: {
      1: 'Precisa melhorar',
      2: 'Regular',
      3: 'Boa',
      4: 'Muito boa',
      5: 'Excelente!',
    },
    tagsPrompt: 'O que mais marcou você? (opcional)',
    commentLabel: 'Conte sua experiência',
    commentPh: 'Ex.: Senti muita paz nas atividades, equipe muito acolhedora...',
    moderationHint:
      'Sua avaliação é enviada para a administração, que decide quando liberá-la na página.',
    submitBtn: 'Enviar avaliação',
    submittingBtn: 'Enviando...',
    submittedOk:
      'Obrigado! Sua avaliação foi enviada e aguarda liberação da administração.',
    submitErr: 'Não foi possível enviar sua avaliação agora. Tente novamente.',
    needContent: 'Selecione ao menos uma estrela e escreva ou marque um destaque.',
    avgLabel: 'Média da comunidade',
    reviewsCountLabel: 'avaliações publicadas',
    noApprovedYet:
      'Ainda não há experiências publicadas. Seja o primeiro voluntário a compartilhar!',
    pendingBadge: 'Aguardando liberação do Admin',
    closeLabel: 'Fechar',
  },
  es: {
    title: 'Tu Experiencia en el Centro',
    subtitle: 'Valora con estrellas y comparte brevemente cómo está siendo tu voluntariado.',
    tabRate: 'Dejar valoración',
    tabWall: 'Experiencias',
    howWasIt: '¿Cómo valoras tu experiencia?',
    ratingLabels: {
      1: 'Necesita mejorar',
      2: 'Regular',
      3: 'Buena',
      4: 'Muy buena',
      5: '¡Excelente!',
    },
    tagsPrompt: '¿Qué destacarías más? (opcional)',
    commentLabel: 'Cuéntanos tu experiencia',
    commentPh: 'Ej.: Sentí mucha paz en las actividades, equipo muy acogedor...',
    moderationHint:
      'Tu valoración se envía primero a administración, quien decide si publicarla en la página.',
    submitBtn: 'Enviar valoración',
    submittingBtn: 'Enviando...',
    submittedOk:
      '¡Gracias! Tu valoración fue enviada y espera aprobación de administración.',
    submitErr: 'No se pudo enviar tu valoración ahora. Inténtalo de nuevo.',
    needContent: 'Elige las estrellas y escribe o marca al menos un aspecto.',
    avgLabel: 'Media de la comunidad',
    reviewsCountLabel: 'valoraciones publicadas',
    noApprovedYet:
      'Aún no hay experiencias publicadas. ¡Sé el primero en compartir la tuya!',
    pendingBadge: 'Pendiente de aprobación del Admin',
    closeLabel: 'Cerrar',
  },
  en: {
    title: 'Your Center Experience',
    subtitle: 'Rate with stars and share a quick note on your volunteering journey.',
    tabRate: 'Leave review',
    tabWall: 'Experiences',
    howWasIt: 'How would you rate your experience?',
    ratingLabels: {
      1: 'Needs work',
      2: 'Fair',
      3: 'Good',
      4: 'Very good',
      5: 'Excellent!',
    },
    tagsPrompt: 'What stood out most? (optional)',
    commentLabel: 'Share your experience',
    commentPh: 'E.g., Peaceful activities, very welcoming team...',
    moderationHint:
      'Your review goes to Admin first, who chooses when to publish it on the page.',
    submitBtn: 'Submit review',
    submittingBtn: 'Sending...',
    submittedOk: 'Thank you! Your review was sent and is awaiting Admin approval.',
    submitErr: 'Could not submit your review right now. Please try again.',
    needContent: 'Select stars and either write a note or pick a highlight.',
    avgLabel: 'Community average',
    reviewsCountLabel: 'published reviews',
    noApprovedYet: 'No published experiences yet. Be the first volunteer to share!',
    pendingBadge: 'Awaiting Admin approval',
    closeLabel: 'Close',
  },
  ca: {
    title: 'La Teva Experiència al Centre',
    subtitle: 'Valora amb estrelles i explica breument com està sent el teu voluntariat.',
    tabRate: 'Deixar valoració',
    tabWall: 'Experiències',
    howWasIt: 'Com valores la teva experiència?',
    ratingLabels: {
      1: 'Cal millorar',
      2: 'Regular',
      3: 'Bona',
      4: 'Molt bona',
      5: 'Excel·lent!',
    },
    tagsPrompt: 'Què destacaries més? (opcional)',
    commentLabel: 'Explica la teva experiència',
    commentPh: 'Ex.: Vaig sentir molta pau a les activitats, equip molt acollidor...',
    moderationHint:
      'La teva valoració s’envia a administració, que decideix quan publicar-la a la pàgina.',
    submitBtn: 'Enviar valoració',
    submittingBtn: 'Enviant...',
    submittedOk:
      'Gràcies! La teva valoració s’ha enviat i espera aprovació d’administració.',
    submitErr: 'No s’ha pogut enviar la teva valoració ara. Torna-ho a provar.',
    needContent: 'Tria les estrelles i escriu o marca un aspecte destacat.',
    avgLabel: 'Mitjana de la comunitat',
    reviewsCountLabel: 'valoracions publicades',
    noApprovedYet:
      'Encara no hi ha experiències publicades. Sigues el primer a compartir-la!',
    pendingBadge: 'Pendent d’aprovació de l’Admin',
    closeLabel: 'Tancar',
  },
};

export const VolunteerReviewsModal: React.FC<VolunteerReviewsModalProps> = ({
  open,
  onClose,
  volunteer,
  volId,
  lang,
  reviewsRaw,
  onSubmitted,
}) => {
  const txt = MODAL_I18N[lang] || MODAL_I18N.pt;
  const [activeTab, setActiveTab] = useState<'rate' | 'wall'>('rate');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [localExtraReviews, setLocalExtraReviews] = useState<VolunteerReview[]>([]);
  const [rtTick, setRtTick] = useState(0);

  const volName = volunteer?.nome || volunteer?.name || '';
  const volRole = volunteer?.funcao || '';

  const allReviews = useMemo(() => {
    const serverList = parseVolunteerReviews(reviewsRaw);
    const seen = new Set(serverList.map((r) => r.id));
    const extras = localExtraReviews.filter((r) => !seen.has(r.id));
    return [...extras, ...serverList];
  }, [reviewsRaw, localExtraReviews]);

  const approvedReviews = useMemo(
    () => allReviews.filter((r) => r.status === 'approved'),
    [allReviews]
  );

  const myPendingReviews = useMemo(
    () =>
      allReviews.filter(
        (r) =>
          r.status === 'pending' &&
          ((volId && r.volunteerId === String(volId)) ||
            (volName && r.volunteerName.toLowerCase() === volName.toLowerCase()))
      ),
    [allReviews, volId, volName]
  );

  const visibleWallReviews = useMemo(
    () => [...myPendingReviews, ...approvedReviews],
    [myPendingReviews, approvedReviews]
  );

  const avgRating = useMemo(() => {
    if (approvedReviews.length === 0) return 0;
    const sum = approvedReviews.reduce((acc, r) => acc + r.rating, 0);
    return sum / approvedReviews.length;
  }, [approvedReviews]);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    const texts = visibleWallReviews.map((r) => r.comment).filter(Boolean);
    if (texts.length === 0) return;
    let active = true;
    void requestRealtimeTranslations(texts, lang).then((res) => {
      if (active && Object.keys(res).length > 0) {
        setRtTick((n) => n + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [open, visibleWallReviews, lang]);

  if (!open) return null;

  const displayStar = hoverRating || rating;

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!comment.trim() && selectedTagIds.length === 0 && rating === 0) {
      setFeedback({ ok: false, text: txt.needContent });
      return;
    }

    setSubmitting(true);
    try {
      const tagLabels = selectedTagIds.map((id) => TAG_LABELS.pt[id] || id);
      const updated = await submitVolunteerReview({
        volunteerId: volId,
        volunteerName: volName || 'Voluntário',
        volunteerRole: volRole || undefined,
        rating,
        tags: tagLabels,
        comment: comment.trim(),
      });
      setLocalExtraReviews(updated);
      setComment('');
      setSelectedTagIds([]);
      setRating(5);
      setFeedback({ ok: true, text: txt.submittedOk });
      if (onSubmitted) {
        await onSubmitted();
      }
    } catch {
      setFeedback({ ok: false, text: txt.submitErr });
    } finally {
      setSubmitting(false);
    }
  };

  const renderTagLabel = (rawTag: string): string => {
    const matchedId = QUICK_TAG_IDS.find(
      (id) => (TAG_LABELS.pt[id] || '').toLowerCase() === rawTag.toLowerCase() || id === rawTag
    );
    if (matchedId) {
      return TAG_LABELS[lang]?.[matchedId] || rawTag;
    }
    return rawTag;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#002F35]/45 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E6DDD6] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="kmc-command-surface relative flex items-start justify-between gap-3 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-[#FAB80E]">
              <Star className="h-5 w-5 fill-[#FAB80E]" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
                {txt.title}
              </h2>
              <p className="mt-0.5 text-xs text-white/80">{txt.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={txt.closeLabel}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Minimalist 2-Tab Switcher */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[#E6DDD6] bg-[#FAF6F0]/80 p-2">
          <button
            type="button"
            onClick={() => setActiveTab('rate')}
            className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'rate'
                ? 'bg-white text-[#006D79] shadow-xs ring-1 ring-[#9ECBD0]'
                : 'text-[#5A6E71] hover:text-[#1E2E2E]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FAB80E]" />
            <span>{txt.tabRate}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wall')}
            className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all ${
              activeTab === 'wall'
                ? 'bg-white text-[#006D79] shadow-xs ring-1 ring-[#9ECBD0]'
                : 'text-[#5A6E71] hover:text-[#1E2E2E]'
            }`}
          >
            <Star className="h-3.5 w-3.5 fill-[#FAB80E] text-[#FAB80E]" />
            <span>{txt.tabWall}</span>
            {approvedReviews.length > 0 && (
              <span className="rounded-md bg-[#E6F3F5] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#006D79] tabular-nums">
                {approvedReviews.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'rate' ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {/* Uber-style Star Selector */}
              <div className="rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0]/75 p-4 text-center">
                <p className="text-xs font-semibold text-[#5A6E71]">{txt.howWasIt}</p>
                <div
                  className="mt-3 flex items-center justify-center gap-2 sm:gap-3"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const active = starVal <= displayStar;
                    return (
                      <button
                        key={starVal}
                        type="button"
                        onMouseEnter={() => setHoverRating(starVal)}
                        onClick={() => setRating(starVal)}
                        aria-label={`${starVal} / 5`}
                        className="group cursor-pointer rounded-xl p-1 transition-transform duration-150 hover:scale-110 active:scale-95"
                      >
                        <Star
                          className={`h-9 w-9 transition-all duration-150 sm:h-10 sm:w-10 ${
                            active
                              ? 'fill-[#FAB80E] text-[#E09F00] drop-shadow-[0_2px_6px_rgba(250,184,14,0.45)]'
                              : 'text-[#D3C8BE] group-hover:text-[#E7C873]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs font-bold text-[#1E2E2E] shadow-2xs ring-1 ring-[#E6DDD6]">
                  <span className="font-mono text-[#D99B00] tabular-nums">{displayStar}.0</span>
                  <span>·</span>
                  <span>{txt.ratingLabels[displayStar] || txt.ratingLabels[5]}</span>
                </div>
              </div>

              {/* Uber-style Highlight Chips */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#1E2E2E]">{txt.tagsPrompt}</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TAG_IDS.map((tagId) => {
                    const active = selectedTagIds.includes(tagId);
                    const label = TAG_LABELS[lang]?.[tagId] || TAG_LABELS.pt[tagId];
                    return (
                      <button
                        key={tagId}
                        type="button"
                        onClick={() => toggleTag(tagId)}
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#006D79] bg-[#006D79] text-white shadow-xs'
                            : 'border-[#E6DDD6] bg-[#FAF6F0]/75 text-[#5A6E71] hover:border-[#9ECBD0] hover:bg-white hover:text-[#1E2E2E]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Short Experience Story */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1E2E2E]">
                  {txt.commentLabel}
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={txt.commentPh}
                  className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/60 px-3.5 py-2.5 text-sm text-[#1E2E2E] outline-none transition-colors focus:border-[#006D79] focus:bg-white"
                />
              </div>

              <p className="text-[11px] leading-relaxed text-[#5A6E71]">
                {txt.moderationHint}
              </p>

              {feedback && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                    feedback.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {feedback.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />}
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="kmc-btn-primary flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? txt.submittingBtn : txt.submitBtn}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Uber-style Average Score Summary */}
              {approvedReviews.length > 0 && (
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0]/80 p-4">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-extrabold text-[#1E2E2E] tabular-nums">
                        {avgRating.toFixed(1)}
                      </span>
                      <Star className="h-5 w-5 fill-[#FAB80E] text-[#E09F00]" />
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#5A6E71]">
                      {txt.avgLabel} · {approvedReviews.length} {txt.reviewsCountLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${
                          s <= Math.round(avgRating)
                            ? 'fill-[#FAB80E] text-[#E09F00]'
                            : 'text-[#D3C8BE]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {visibleWallReviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E6DDD6] bg-[#FAF6F0]/60 px-4 py-8 text-center text-sm text-[#5A6E71]">
                  {txt.noApprovedYet}
                </div>
              ) : (
                <ul className="space-y-3">
                  {visibleWallReviews.map((rev) => {
                    void rtTick;
                    const translatedComment = rev.comment
                      ? getCachedRealtimeTranslation(rev.comment, lang)
                      : '';
                    const localizedRole =
                      (rev.volunteerRole && FUNCAO_LABELS[lang]?.[rev.volunteerRole]) ||
                      rev.volunteerRole;
                    const isPendingOwn = rev.status === 'pending';

                    return (
                      <li
                        key={rev.id}
                        className={`rounded-2xl border p-4 ${
                          isPendingOwn
                            ? 'border-[#F3D17A] bg-[#FFFBF2]'
                            : 'border-[#E6DDD6] bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#1E2E2E]">
                              {rev.volunteerName}
                            </p>
                            {localizedRole && (
                              <p className="text-[11px] font-medium text-[#5A6E71]">
                                {localizedRole}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0] px-2 py-0.5">
                            <span className="font-mono text-xs font-bold text-[#1E2E2E] tabular-nums">
                              {rev.rating}.0
                            </span>
                            <Star className="h-3.5 w-3.5 fill-[#FAB80E] text-[#E09F00]" />
                          </div>
                        </div>

                        {isPendingOwn && (
                          <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#F3D17A] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#8A6200]">
                            <Clock className="h-3 w-3" />
                            <span>{txt.pendingBadge}</span>
                          </div>
                        )}

                        {rev.tags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {rev.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-lg border border-[#9ECBD0]/70 bg-[#E6F3F5]/65 px-2 py-0.5 text-[11px] font-semibold text-[#006D79]"
                              >
                                {renderTagLabel(tag)}
                              </span>
                            ))}
                          </div>
                        )}

                        {translatedComment && (
                          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#384A4D]">
                            {translatedComment}
                          </p>
                        )}

                        <p className="mt-2 font-mono text-[10.5px] text-[#8C7E73] tabular-nums">
                          {new Date(rev.createdAt).toLocaleDateString(
                            lang === 'es'
                              ? 'es-ES'
                              : lang === 'en'
                                ? 'en-GB'
                                : lang === 'ca'
                                  ? 'ca-ES'
                                  : 'pt-BR'
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
