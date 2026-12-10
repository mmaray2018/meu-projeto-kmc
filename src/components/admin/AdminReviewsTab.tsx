import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { LangCode, ReviewStatus } from '../../types';
import {
  deleteVolunteerReview,
  parseVolunteerReviews,
  updateVolunteerReviewStatus,
} from '../../services/reviews';
import { FUNCAO_LABELS } from '../../i18n/adminTranslations';
import { normalizeText } from '../../utils/volunteerScope';

interface AdminReviewsTabProps {
  lang: LangCode;
  reviewsRaw?: string | null;
  onReload: () => Promise<void>;
}

const ADMIN_REV_I18N: Record<
  LangCode,
  {
    title: string;
    subtitle: string;
    statTotal: string;
    statPending: string;
    statApproved: string;
    statAvg: string;
    filterPending: string;
    filterApproved: string;
    filterRejected: string;
    filterAll: string;
    searchPh: string;
    emptyMsg: string;
    statusPending: string;
    statusApproved: string;
    statusRejected: string;
    approveBtn: string;
    hideBtn: string;
    deleteBtn: string;
    confirmDeleteBtn: string;
    cancelBtn: string;
    updatedOk: string;
    updateErr: string;
  }
> = {
  pt: {
    title: 'Avaliações & Experiências dos Voluntários',
    subtitle:
      'Veja todas as avaliações enviadas com estrelas e decida quais ficam visíveis na aba Experiência dos voluntários.',
    statTotal: 'Total recebidas',
    statPending: 'Aguardando liberação',
    statApproved: 'Liberadas na página',
    statAvg: 'Média geral',
    filterPending: 'Pendentes',
    filterApproved: 'Liberadas',
    filterRejected: 'Ocultas',
    filterAll: 'Todas',
    searchPh: 'Buscar por voluntário, função ou comentário...',
    emptyMsg: 'Nenhuma avaliação encontrada neste filtro.',
    statusPending: 'Aguardando liberação',
    statusApproved: 'Publicada na página',
    statusRejected: 'Oculta',
    approveBtn: 'Liberar na página',
    hideBtn: 'Ocultar',
    deleteBtn: 'Excluir',
    confirmDeleteBtn: 'Confirmar exclusão',
    cancelBtn: 'Cancelar',
    updatedOk: 'Status da avaliação atualizado!',
    updateErr: 'Não foi possível atualizar esta avaliação agora.',
  },
  es: {
    title: 'Valoraciones y Experiencias de Voluntarios',
    subtitle:
      'Revisa las valoraciones con estrellas enviadas por los voluntarios y decide cuáles se muestran en su página.',
    statTotal: 'Total recibidas',
    statPending: 'Pendientes',
    statApproved: 'Publicadas',
    statAvg: 'Media general',
    filterPending: 'Pendientes',
    filterApproved: 'Publicadas',
    filterRejected: 'Ocultas',
    filterAll: 'Todas',
    searchPh: 'Buscar por voluntario, función o comentario...',
    emptyMsg: 'No hay valoraciones en este filtro.',
    statusPending: 'Pendiente de aprobación',
    statusApproved: 'Publicada en la página',
    statusRejected: 'Oculta',
    approveBtn: 'Publicar en la página',
    hideBtn: 'Ocultar',
    deleteBtn: 'Eliminar',
    confirmDeleteBtn: 'Confirmar',
    cancelBtn: 'Cancelar',
    updatedOk: '¡Estado de valoración actualizado!',
    updateErr: 'No se pudo actualizar esta valoración ahora.',
  },
  en: {
    title: 'Volunteer Reviews & Experiences',
    subtitle:
      'Inspect submitted star ratings and choose which experiences appear on the Volunteer page.',
    statTotal: 'Total received',
    statPending: 'Awaiting approval',
    statApproved: 'Published',
    statAvg: 'Average rating',
    filterPending: 'Pending',
    filterApproved: 'Published',
    filterRejected: 'Hidden',
    filterAll: 'All',
    searchPh: 'Search by volunteer, role, or comment...',
    emptyMsg: 'No reviews match this filter.',
    statusPending: 'Awaiting approval',
    statusApproved: 'Published on page',
    statusRejected: 'Hidden',
    approveBtn: 'Publish on page',
    hideBtn: 'Hide',
    deleteBtn: 'Delete',
    confirmDeleteBtn: 'Confirm delete',
    cancelBtn: 'Cancel',
    updatedOk: 'Review status updated!',
    updateErr: 'Could not update this review right now.',
  },
  ca: {
    title: 'Valoracions i Experiències dels Voluntaris',
    subtitle:
      'Revisa les valoracions amb estrelles i decideix quines es mostren a la pàgina dels voluntaris.',
    statTotal: 'Total rebudes',
    statPending: 'Pendents',
    statApproved: 'Publicades',
    statAvg: 'Mitjana general',
    filterPending: 'Pendents',
    filterApproved: 'Publicades',
    filterRejected: 'Ocultes',
    filterAll: 'Totes',
    searchPh: 'Cercar per voluntari, funció o comentari...',
    emptyMsg: 'No s’han trobat valoracions en aquest filtre.',
    statusPending: 'Pendent d’aprovació',
    statusApproved: 'Publicada a la pàgina',
    statusRejected: 'Oculta',
    approveBtn: 'Publicar a la pàgina',
    hideBtn: 'Ocultar',
    deleteBtn: 'Eliminar',
    confirmDeleteBtn: 'Confirmar',
    cancelBtn: 'Cancel·lar',
    updatedOk: 'Estat de la valoració actualitzat!',
    updateErr: 'No s’ha pogut actualitzar aquesta valoració ara.',
  },
};

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({
  lang,
  reviewsRaw,
  onReload,
}) => {
  const txt = ADMIN_REV_I18N[lang] || ADMIN_REV_I18N.pt;
  const [filterStatus, setFilterStatus] = useState<'all' | ReviewStatus>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const reviews = useMemo(() => parseVolunteerReviews(reviewsRaw), [reviewsRaw]);
  const pendingCount = useMemo(
    () => reviews.filter((r) => r.status === 'pending').length,
    [reviews]
  );
  const approvedCount = useMemo(
    () => reviews.filter((r) => r.status === 'approved').length,
    [reviews]
  );
  const rejectedCount = useMemo(
    () => reviews.filter((r) => r.status === 'rejected').length,
    [reviews]
  );
  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return reviews.filter((r) => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (!q) return true;
      return normalizeText(
        `${r.volunteerName} ${r.volunteerRole || ''} ${r.comment} ${r.tags.join(' ')}`
      ).includes(q);
    });
  }, [reviews, filterStatus, search]);

  const handleSetStatus = async (id: string, status: ReviewStatus) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await updateVolunteerReviewStatus(id, status);
      await onReload();
      setFeedback({ ok: true, text: txt.updatedOk });
    } catch {
      setFeedback({ ok: false, text: txt.updateErr });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await deleteVolunteerReview(id);
      setConfirmDeleteId(null);
      await onReload();
      setFeedback({ ok: true, text: txt.updatedOk });
    } catch {
      setFeedback({ ok: false, text: txt.updateErr });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="kmc-glass rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FAB80E]/45 bg-[#FFF8E1] text-[#B47800]">
              <Star className="h-5 w-5 fill-[#FAB80E]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1E2E2E]">{txt.title}</h2>
              <p className="mt-0.5 text-xs text-[#5A6E71]">{txt.subtitle}</p>
            </div>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E6DDD6] bg-white/80 p-3">
            <p className="text-[11px] font-semibold text-[#5A6E71]">{txt.statTotal}</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#1E2E2E] tabular-nums">
              {reviews.length}
            </p>
          </div>
          <div className="rounded-xl border border-[#F3D17A] bg-[#FFFBF2] p-3">
            <p className="text-[11px] font-semibold text-[#8A6200]">{txt.statPending}</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#B47800] tabular-nums">
              {pendingCount}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-3">
            <p className="text-[11px] font-semibold text-emerald-800">{txt.statApproved}</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
              {approvedCount}
            </p>
          </div>
          <div className="rounded-xl border border-[#9ECBD0] bg-[#E6F3F5]/65 p-3">
            <p className="text-[11px] font-semibold text-[#006D79]">{txt.statAvg}</p>
            <p className="mt-1 flex items-center gap-1 font-mono text-xl font-bold text-[#006D79] tabular-nums">
              <span>{reviews.length > 0 ? avgRating.toFixed(1) : '—'}</span>
              <Star className="h-4 w-4 fill-[#FAB80E] text-[#E09F00]" />
            </p>
          </div>
        </div>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'all', label: `${txt.filterAll} (${reviews.length})` },
              { key: 'pending', label: `${txt.filterPending} (${pendingCount})` },
              { key: 'approved', label: `${txt.filterApproved} (${approvedCount})` },
              { key: 'rejected', label: `${txt.filterRejected} (${rejectedCount})` },
            ] as const
          ).map((f) => {
            const active = filterStatus === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilterStatus(f.key)}
                className={`h-9 cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#006D79] bg-[#006D79] text-white shadow-xs'
                    : 'border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-[#9ECBD0] hover:text-[#1E2E2E]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6E71]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={txt.searchPh}
            className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-white pl-8 pr-3 text-xs text-[#1E2E2E] outline-none focus:border-[#006D79]"
          />
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Review List */}
      {filtered.length === 0 ? (
        <div className="kmc-glass rounded-2xl border border-dashed border-[#E6DDD6] p-8 text-center text-sm text-[#5A6E71]">
          {txt.emptyMsg}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((rev) => {
            const isBusy = busyId === rev.id;
            const roleLabel =
              (rev.volunteerRole && FUNCAO_LABELS[lang]?.[rev.volunteerRole]) ||
              rev.volunteerRole;
            const statusMeta =
              rev.status === 'approved'
                ? {
                    label: txt.statusApproved,
                    cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                    Icon: CheckCircle2,
                  }
                : rev.status === 'rejected'
                  ? {
                      label: txt.statusRejected,
                      cls: 'border-[#E6DDD6] bg-[#FAF6F0] text-[#5A6E71]',
                      Icon: EyeOff,
                    }
                  : {
                      label: txt.statusPending,
                      cls: 'border-[#F3D17A] bg-[#FFF8E1] text-[#8A6200]',
                      Icon: Clock,
                    };
            const StatusIcon = statusMeta.Icon;

            return (
              <article
                key={rev.id}
                className="kmc-glass flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-[#1E2E2E]">
                        {rev.volunteerName}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#5A6E71]">
                        {roleLabel ? `${roleLabel} · ` : ''}
                        {new Date(rev.createdAt).toLocaleString(
                          lang === 'es'
                            ? 'es-ES'
                            : lang === 'en'
                              ? 'en-GB'
                              : lang === 'ca'
                                ? 'ca-ES'
                                : 'pt-BR',
                          { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1">
                      <span className="font-mono text-xs font-extrabold text-[#1E2E2E] tabular-nums">
                        {rev.rating}.0
                      </span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`h-3 w-3 ${
                              s <= rev.rating
                                ? 'fill-[#FAB80E] text-[#E09F00]'
                                : 'text-[#D3C8BE]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      <span>{statusMeta.label}</span>
                    </span>
                    {rev.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[#9ECBD0]/70 bg-[#E6F3F5]/70 px-2 py-0.5 text-[11px] font-medium text-[#006D79]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {rev.comment && (
                    <p className="mt-2.5 whitespace-pre-wrap rounded-xl border border-[#E6DDD6]/75 bg-white/80 p-3 text-xs leading-relaxed text-[#1E2E2E]">
                      {rev.comment}
                    </p>
                  )}
                </div>

                {/* Admin Decision Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DDD6]/80 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetStatus(rev.id, 'approved')}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{txt.approveBtn}</span>
                      </button>
                    )}

                    {rev.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetStatus(rev.id, 'rejected')}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-semibold text-[#5A6E71] transition-colors hover:border-[#9ECBD0] hover:text-[#1E2E2E] disabled:opacity-50"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>{txt.hideBtn}</span>
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === rev.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(rev.id)}
                        className="h-8 cursor-pointer rounded-xl bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {txt.confirmDeleteBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#5A6E71]"
                      >
                        {txt.cancelBtn}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(rev.id)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50/70 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{txt.deleteBtn}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
