import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Lock, X } from 'lucide-react';
import type { LangCode } from '../types';
import { changeAdminPassword, type AdminAuthMode } from '../services/adminAuth';

interface AdminPasswordModalProps {
  open: boolean;
  lang: LangCode;
  mode: AdminAuthMode;
  onClose: () => void;
}

const MODAL_TEXT: Record<
  LangCode,
  {
    title: string;
    envNotice: string;
    currentLabel: string;
    newLabel: string;
    confirmLabel: string;
    saveBtn: string;
    closeBtn: string;
    minErr: string;
    mismatchErr: string;
    successMsg: string;
    errFallback: string;
  }
> = {
  pt: {
    title: 'Alterar Senha do Admin',
    envNotice:
      'A senha atual é gerida pela variável de ambiente ADMIN_PASSCODE no servidor (Vercel / Secrets). Altere por lá para atualizar.',
    currentLabel: 'Senha atual',
    newLabel: 'Nova senha (mín. 6 caracteres)',
    confirmLabel: 'Confirmar nova senha',
    saveBtn: 'Salvar Nova Senha',
    closeBtn: 'Fechar',
    minErr: 'A nova senha deve ter pelo menos 6 caracteres.',
    mismatchErr: 'A confirmação da senha não coincide.',
    successMsg: 'Senha do Painel Admin atualizada com sucesso!',
    errFallback: 'Não foi possível alterar a senha.',
  },
  es: {
    title: 'Cambiar Contraseña de Admin',
    envNotice:
      'La contraseña actual está configurada mediante la variable ADMIN_PASSCODE en el servidor. Cámbiala allí para actualizarla.',
    currentLabel: 'Contraseña actual',
    newLabel: 'Nueva contraseña (mín. 6 caracteres)',
    confirmLabel: 'Confirmar nueva contraseña',
    saveBtn: 'Guardar Nueva Contraseña',
    closeBtn: 'Cerrar',
    minErr: 'La nueva contraseña debe tener al menos 6 caracteres.',
    mismatchErr: 'La confirmación no coincide.',
    successMsg: '¡Contraseña del Panel Admin actualizada!',
    errFallback: 'No se pudo cambiar la contraseña.',
  },
  en: {
    title: 'Change Admin Password',
    envNotice:
      'The passcode is currently managed by the server environment variable ADMIN_PASSCODE. Update it in your hosting settings.',
    currentLabel: 'Current password',
    newLabel: 'New password (min. 6 chars)',
    confirmLabel: 'Confirm new password',
    saveBtn: 'Save New Password',
    closeBtn: 'Close',
    minErr: 'New password must be at least 6 characters.',
    mismatchErr: 'Passwords do not match.',
    successMsg: 'Admin Panel password updated successfully!',
    errFallback: 'Could not update password.',
  },
  ca: {
    title: 'Canviar Contrasenya d’Admin',
    envNotice:
      'La contrasenya actual es gestiona mitjançant la variable ADMIN_PASSCODE al servidor.',
    currentLabel: 'Contrasenya actual',
    newLabel: 'Nova contrasenya (mín. 6 caràcters)',
    confirmLabel: 'Confirmar nova contrasenya',
    saveBtn: 'Desar Nova Contrasenya',
    closeBtn: 'Tancar',
    minErr: 'La nova contrasenya ha de tenir com a mínim 6 caràcters.',
    mismatchErr: 'Les contrasenyes no coincideixen.',
    successMsg: 'Contrasenya del Panell Admin actualitzada!',
    errFallback: 'No s’ha pogut canviar la contrasenya.',
  },
};

export const AdminPasswordModal: React.FC<AdminPasswordModalProps> = ({
  open,
  lang,
  mode,
  onClose,
}) => {
  const txt = MODAL_TEXT[lang] || MODAL_TEXT.pt;
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (newPass.trim().length < 6) {
      setStatus({ ok: false, msg: txt.minErr });
      return;
    }
    if (newPass.trim() !== confirmPass.trim()) {
      setStatus({ ok: false, msg: txt.mismatchErr });
      return;
    }
    setSaving(true);
    try {
      const res = await changeAdminPassword(currentPass.trim(), newPass.trim());
      if (!res.ok) {
        setStatus({ ok: false, msg: res.error || txt.errFallback });
        return;
      }
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setStatus({ ok: true, msg: txt.successMsg });
    } catch {
      setStatus({ ok: false, msg: txt.errFallback });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2E2E]/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[#E6DDD6] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#9ECBD0] bg-[#E6F3F5] text-[#006D79]">
              <KeyRound className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-bold text-[#1E2E2E]">{txt.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={txt.closeBtn}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] text-[#5A6E71] hover:bg-[#FAF6F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'env' ? (
          <div className="mt-4 rounded-xl border border-[#F3D17A] bg-[#FFF8E1] p-3 text-xs leading-relaxed text-[#6B4B00]">
            {txt.envNotice}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1E2E2E]">
                {txt.currentLabel}
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPass}
                onChange={(e) => setCurrentPass(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1E2E2E]">
                {txt.newLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#1E2E2E]">
                {txt.confirmLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 px-3 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />
            </div>

            {status && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  status.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-[#F2B8B5] bg-[#FDECEC] text-[#9E2A2B]'
                }`}
              >
                {status.ok ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{status.msg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="kmc-btn-primary flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
              <span>{txt.saveBtn}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
