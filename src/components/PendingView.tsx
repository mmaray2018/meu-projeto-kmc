import React, { useState } from 'react';
import { Clock, RefreshCw, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import type { TranslationKeys } from '../i18n/translations';

interface PendingViewProps {
  pendingName: string;
  t: (key: TranslationKeys) => string;
  onCheckApproval: () => Promise<'approved' | 'pending' | 'error'>;
  onBack: () => void;
}

export const PendingView: React.FC<PendingViewProps> = ({
  pendingName,
  t,
  onCheckApproval,
  onBack,
}) => {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setStatus(null);
    const result = await onCheckApproval();
    if (result === 'approved') {
      setStatus({ type: 'ok', text: t('agoraAprovado') });
    } else if (result === 'pending') {
      setStatus({ type: 'info', text: t('aindaPendente') });
    } else {
      setStatus({ type: 'err', text: t('cadastroErro') });
    }
    setChecking(false);
  };

  return (
    <div className="mx-auto w-full max-w-lg">
      <section className="rounded-2xl border-2 border-[#FAB80E] bg-[#FFFBF2] p-6 sm:p-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAB80E]/20 text-[#8A6200]">
          <Clock className="h-6 w-6" />
        </div>

        <h1 className="text-xl font-bold text-[#1E2E2E]">{t('pendenteTitle')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5A6E71]">{t('pendenteDesc')}</p>

        {pendingName && (
          <div className="mt-4 border-t border-[#E6DDD6] pt-3 text-base font-bold text-[#1E2E2E]">
            {pendingName}
          </div>
        )}

        {status && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-sm ${
              status.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : status.type === 'err'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {status.type === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            ) : status.type === 'err' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            )}
            <span>{status.text}</span>
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={handleCheck}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3E7480] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#34636e] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? t('marking') : t('verificarBtn')}</span>
          </button>

          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E6DDD6] bg-white px-5 py-2.5 text-sm font-semibold text-[#1E2E2E] transition-colors hover:bg-[#F6F5F3]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>{t('voltarBtn')}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
