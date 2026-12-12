import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { LangCode } from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import {
  getAdminAuthStatus,
  loginAdminPassword,
  setupAdminPassword,
  type AdminAuthMode,
} from '../services/adminAuth';

interface AdminAuthGateProps {
  lang: LangCode;
  onAuthenticated: (mode: AdminAuthMode) => void;
  onGoVolunteer: () => void;
  onGoPortal: () => void;
}

const GATE_LABELS: Record<
  LangCode,
  {
    badge: string;
    loginTitle: string;
    loginSubtitle: string;
    setupTitle: string;
    setupSubtitle: string;
    passwordLabel: string;
    passwordPh: string;
    confirmLabel: string;
    confirmPh: string;
    loginBtn: string;
    setupBtn: string;
    verifying: string;
    minLenErr: string;
    mismatchErr: string;
    connErr: string;
    goVolunteer: string;
    goPortal: string;
    showPass: string;
    hidePass: string;
  }
> = {
  pt: {
    badge: 'Área Administrativa Protegida',
    loginTitle: 'Entrar no Painel Admin',
    loginSubtitle: 'Digite a senha de coordenação para acessar a gestão do centro.',
    setupTitle: 'Definir Senha do Admin',
    setupSubtitle:
      'Primeiro acesso detectado. Crie uma senha segura (mínimo 6 caracteres) para proteger o Painel Admin.',
    passwordLabel: 'Senha de acesso',
    passwordPh: 'Digite a senha',
    confirmLabel: 'Confirmar senha',
    confirmPh: 'Repita a senha',
    loginBtn: 'Desbloquear Painel Admin',
    setupBtn: 'Salvar Senha e Entrar',
    verifying: 'Verificando acesso...',
    minLenErr: 'A senha deve ter pelo menos 6 caracteres.',
    mismatchErr: 'As senhas não coincidem.',
    connErr: 'Não foi possível validar a senha com o servidor.',
    goVolunteer: 'Ir para Área do Voluntário',
    goPortal: 'Voltar ao Portal',
    showPass: 'Mostrar senha',
    hidePass: 'Ocultar senha',
  },
  es: {
    badge: 'Área Administrativa Protegida',
    loginTitle: 'Entrar al Panel Admin',
    loginSubtitle: 'Introduce la contraseña de coordinación para acceder a la gestión.',
    setupTitle: 'Definir Contraseña de Admin',
    setupSubtitle:
      'Primer acceso detectado. Crea una contraseña segura (mínimo 6 caracteres) para proteger el Panel Admin.',
    passwordLabel: 'Contraseña de acceso',
    passwordPh: 'Introduce la contraseña',
    confirmLabel: 'Confirmar contraseña',
    confirmPh: 'Repite la contraseña',
    loginBtn: 'Desbloquear Panel Admin',
    setupBtn: 'Guardar Contraseña y Entrar',
    verifying: 'Verificando acceso...',
    minLenErr: 'La contraseña debe tener al menos 6 caracteres.',
    mismatchErr: 'Las contraseñas no coinciden.',
    connErr: 'No se pudo validar la contraseña con el servidor.',
    goVolunteer: 'Ir al Área del Voluntario',
    goPortal: 'Volver al Portal',
    showPass: 'Mostrar contraseña',
    hidePass: 'Ocultar contraseña',
  },
  en: {
    badge: 'Protected Admin Area',
    loginTitle: 'Sign in to Admin Panel',
    loginSubtitle: 'Enter the coordinator passcode to access center management.',
    setupTitle: 'Set Admin Password',
    setupSubtitle:
      'First-time setup detected. Choose a password (at least 6 characters) to lock the Admin Panel.',
    passwordLabel: 'Admin password',
    passwordPh: 'Enter password',
    confirmLabel: 'Confirm password',
    confirmPh: 'Repeat password',
    loginBtn: 'Unlock Admin Panel',
    setupBtn: 'Save Password & Enter',
    verifying: 'Checking access...',
    minLenErr: 'Password must be at least 6 characters.',
    mismatchErr: 'Passwords do not match.',
    connErr: 'Could not verify password with the server.',
    goVolunteer: 'Go to Volunteer Area',
    goPortal: 'Back to Portal',
    showPass: 'Show password',
    hidePass: 'Hide password',
  },
  ca: {
    badge: 'Àrea Administrativa Protegida',
    loginTitle: 'Entrar al Panell Admin',
    loginSubtitle: 'Introdueix la contrasenya de coordinació per accedir a la gestió.',
    setupTitle: 'Definir Contrasenya d’Admin',
    setupSubtitle:
      'Primer accés detectat. Crea una contrasenya segura (mínim 6 caràcters) per protegir el Panell Admin.',
    passwordLabel: 'Contrasenya d’accés',
    passwordPh: 'Introdueix la contrasenya',
    confirmLabel: 'Confirmar contrasenya',
    confirmPh: 'Repeteix la contrasenya',
    loginBtn: 'Desbloquejar Panell Admin',
    setupBtn: 'Desar Contrasenya i Entrar',
    verifying: 'Verificant accés...',
    minLenErr: 'La contrasenya ha de tenir com a mínim 6 caràcters.',
    mismatchErr: 'Les contrasenyes no coincideixen.',
    connErr: 'No s’ha pogut validar la contrasenya amb el servidor.',
    goVolunteer: 'Anar a l’Àrea del Voluntari',
    goPortal: 'Tornar al Portal',
    showPass: 'Mostra la contrasenya',
    hidePass: 'Amaga la contrasenya',
  },
};

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  lang,
  onAuthenticated,
  onGoVolunteer,
  onGoPortal,
}) => {
  const txt = GATE_LABELS[lang] || GATE_LABELS.pt;
  const [phase, setPhase] = useState<'loading' | 'login' | 'setup'>('loading');
  const [minLength, setMinLength] = useState<number>(6);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let active = true;
    void getAdminAuthStatus()
      .then((status) => {
        if (!active) return;
        setMinLength(status.minLength || 6);
        if (status.authenticated) {
          onAuthenticated(status.mode);
          return;
        }
        setPhase(status.configured ? 'login' : 'setup');
      })
      .catch(() => {
        if (!active) return;
        setPhase('login');
        setErrorMsg(txt.connErr);
      });
    return () => {
      active = false;
    };
  }, [onAuthenticated, txt.connErr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const clean = password.trim();
    if (clean.length < minLength) {
      setErrorMsg(txt.minLenErr);
      return;
    }

    if (phase === 'setup' && clean !== confirmPassword.trim()) {
      setErrorMsg(txt.mismatchErr);
      return;
    }

    setSubmitting(true);
    try {
      const res =
        phase === 'setup'
          ? await setupAdminPassword(clean)
          : await loginAdminPassword(clean);

      if (!res.ok) {
        if (phase === 'setup' && res.configured) {
          setPhase('login');
        }
        setErrorMsg(res.error || txt.connErr);
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(res.mode);
    } catch {
      setErrorMsg(txt.connErr);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-[#1E2E2E]">
      <div className="w-full max-w-md rounded-2xl border border-[#E6DDD6] bg-white/95 p-6 shadow-xl backdrop-blur-xl sm:p-7">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E6DDD6] bg-[#FAF6F0] p-1.5 shadow-xs">
            <img
              src={KMC_LOGO_PATH}
              alt="KMC Barcelona"
              className="h-full w-full rounded-xl object-contain"
            />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 py-1 text-[11px] font-semibold text-[#006D79]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{txt.badge}</span>
          </span>

          {phase === 'loading' ? (
            <div className="mt-6 flex items-center gap-2 py-6 text-sm text-[#5A6E71]">
              <Loader2 className="h-4 w-4 animate-spin text-[#006D79]" />
              <span>{txt.verifying}</span>
            </div>
          ) : (
            <>
              <h1 className="mt-3 text-xl font-bold tracking-tight text-[#1E2E2E]">
                {phase === 'setup' ? txt.setupTitle : txt.loginTitle}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#5A6E71]">
                {phase === 'setup' ? txt.setupSubtitle : txt.loginSubtitle}
              </p>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 w-full space-y-3.5 text-left">
                <div>
                  <label
                    htmlFor="adminPassInput"
                    className="mb-1 block text-xs font-semibold text-[#1E2E2E]"
                  >
                    {txt.passwordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6E71]" />
                    <input
                      id="adminPassInput"
                      type={showPass ? 'text' : 'password'}
                      autoFocus
                      autoComplete={phase === 'setup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={txt.passwordPh}
                      className="h-11 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 pl-9 pr-10 text-sm text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? txt.hidePass : txt.showPass}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-[#5A6E71] hover:text-[#1E2E2E]"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {phase === 'setup' && (
                  <div>
                    <label
                      htmlFor="adminPassConfirmInput"
                      className="mb-1 block text-xs font-semibold text-[#1E2E2E]"
                    >
                      {txt.confirmLabel}
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6E71]" />
                      <input
                        id="adminPassConfirmInput"
                        type={showPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={txt.confirmPh}
                        className="h-11 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 pl-9 pr-3 text-sm text-[#1E2E2E] placeholder:text-[#5A6E71]/70 focus:border-[#006D79] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#F2B8B5] bg-[#FDECEC] px-3 py-2.5 text-xs font-medium text-[#9E2A2B]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="kmc-btn-primary flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  <span>{phase === 'setup' ? txt.setupBtn : txt.loginBtn}</span>
                </button>
              </form>
            </>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2 border-t border-[#E6DDD6] pt-4 sm:flex-row">
          <button
            type="button"
            onClick={onGoVolunteer}
            className="flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] px-3 text-xs font-semibold text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-white"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#006D79]" />
            <span>{txt.goVolunteer}</span>
          </button>
          <button
            type="button"
            onClick={onGoPortal}
            className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 text-xs font-medium text-[#5A6E71] transition-colors hover:text-[#1E2E2E]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{txt.goPortal}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
