import type { ConfigRow, ReviewStatus, VolunteerReview } from '../types';
import { getTable, upsertConfigKey } from './supabase';

export const VOLUNTEER_REVIEWS_CONFIG_KEY = 'volunteer_reviews';

export function parseVolunteerReviews(raw?: string | null): VolunteerReview[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is VolunteerReview => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const numRating = Number(item.rating);
        const clampedRating = Number.isFinite(numRating)
          ? Math.min(5, Math.max(1, Math.round(numRating)))
          : 5;
        const status: ReviewStatus =
          item.status === 'approved' || item.status === 'rejected'
            ? item.status
            : 'pending';
        return {
          id: String(item.id || `rev-${Date.now()}`),
          volunteerId: String(item.volunteerId || ''),
          volunteerName: String(item.volunteerName || 'Voluntário'),
          volunteerRole: item.volunteerRole ? String(item.volunteerRole) : undefined,
          rating: clampedRating,
          tags: Array.isArray(item.tags)
            ? item.tags.map((t) => String(t)).filter(Boolean).slice(0, 6)
            : [],
          comment: String(item.comment || '').trim(),
          status,
          createdAt: String(item.createdAt || new Date().toISOString()),
          reviewedAt: item.reviewedAt ? String(item.reviewedAt) : undefined,
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  } catch {
    return [];
  }
}

async function fetchLatestReviews(): Promise<VolunteerReview[]> {
  const cfg = await getTable<ConfigRow>('configuracoes');
  const row = cfg.find((r) => r.chave === VOLUNTEER_REVIEWS_CONFIG_KEY);
  return parseVolunteerReviews(row?.valor);
}

export async function submitVolunteerReview(input: {
  volunteerId: string;
  volunteerName: string;
  volunteerRole?: string;
  rating: number;
  tags: string[];
  comment: string;
}): Promise<VolunteerReview[]> {
  const current = await fetchLatestReviews().catch(() => [] as VolunteerReview[]);
  const nextReview: VolunteerReview = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    volunteerId: String(input.volunteerId || ''),
    volunteerName: input.volunteerName.trim() || 'Voluntário',
    volunteerRole: input.volunteerRole?.trim() || undefined,
    rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    tags: input.tags.map((t) => t.trim()).filter(Boolean).slice(0, 6),
    comment: input.comment.trim().slice(0, 600),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  const nextList = [nextReview, ...current].slice(0, 200);
  await upsertConfigKey(VOLUNTEER_REVIEWS_CONFIG_KEY, JSON.stringify(nextList));
  return nextList;
}

export async function updateVolunteerReviewStatus(
  reviewId: string,
  status: ReviewStatus
): Promise<VolunteerReview[]> {
  const current = await fetchLatestReviews();
  const nextList = current.map((item) =>
    item.id === reviewId
      ? {
          ...item,
          status,
          reviewedAt: new Date().toISOString(),
        }
      : item
  );
  await upsertConfigKey(VOLUNTEER_REVIEWS_CONFIG_KEY, JSON.stringify(nextList));
  return nextList;
}

export async function deleteVolunteerReview(reviewId: string): Promise<VolunteerReview[]> {
  const current = await fetchLatestReviews();
  const nextList = current.filter((item) => item.id !== reviewId);
  await upsertConfigKey(VOLUNTEER_REVIEWS_CONFIG_KEY, JSON.stringify(nextList));
  return nextList;
}
