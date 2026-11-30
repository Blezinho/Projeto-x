import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, BookOpen, Lock, Mail, Phone, User } from 'lucide-react';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

export function AuthPage() {
  const { t } = useLanguage();
  const {
    firebaseUser,
    isEmailVerified,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
  } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextUrl = searchParams.get('next') || '/';
  const requestedMode = searchParams.get('modo');

  useEffect(() => {
    if (requestedMode === 'criar') {
      setMode('signup');
    } else if (requestedMode === 'entrar') {
      setMode('login');
    }
  }, [requestedMode]);

  useEffect(() => {
    if (firebaseUser && isEmailVerified) {
      navigate(nextUrl, { replace: true });
    }
  }, [firebaseUser, isEmailVerified, navigate, nextUrl]);

  function mapAuthError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email ou palavra-passe incorrectos. Verifica os teus dados e tenta novamente.';
      case 'auth/email-already-in-use':
        return 'Este endereço de email já está registado. Tenta iniciar sessão.';
      case 'auth/weak-password':
        return 'A palavra-passe deve ter pelo menos 6 caracteres.';
      case 'auth/invalid-email':
        return 'O endereço de email introduzido não é válido.';
      case 'auth/operation-not-allowed':
        return 'O login por email e palavra-passe ainda não está activado na Consola Firebase. Podes continuar com Google.';
      case 'auth/popup-closed-by-user':
        return 'A janela de entrada com Google foi fechada antes de concluir.';
      default:
        return err instanceof Error ? err.message : 'Não foi possível concluir a autenticação.';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        if (!name.trim()) {
          setErrorMsg('Indica o teu nome completo para criar a conta.');
          setSubmitting(false);
          return;
        }
        await signUpWithEmail({ name, email, phone, password });
        setJustSignedUp(true);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      navigate(nextUrl, { replace: true });
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  // Se o utilizador está autenticado mas ainda não verificou o email
  if (firebaseUser && !isEmailVerified) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-10">
        <VerifyEmailScreen
          initialCooldown={justSignedUp ? 60 : 0}
          onVerified={() => navigate(nextUrl, { replace: true })}
          onUseAnotherEmail={() => {
            setJustSignedUp(false);
            setEmail('');
            setPassword('');
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="w-9 h-9 rounded-lg bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center">
            <BookOpen size={18} color="#25A7E0" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[#152635]">
              {mode === 'login' ? t('authSignInTitle') : t('authSignUpTitle')}
            </h1>
            <p className="text-sm text-[#526575]">
              {mode === 'login' ? t('authSignInSubtitle') : t('authSignUpSubtitle')}
            </p>
          </div>
        </div>

        {/* Separador Entrar / Criar conta */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F8FB] border border-[#D6E1E9] rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-[#006C98] shadow-xs'
                : 'text-[#526575] hover:text-[#152635]'
            }`}
          >
            {t('authTabLogin')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'signup'
                ? 'bg-white text-[#006C98] shadow-xs'
                : 'text-[#526575] hover:text-[#152635]'
            }`}
          >
            {t('authTabSignup')}
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] text-sm text-[#B42318]"
          >
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <>
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-[#152635] mb-1.5"
                >
                  {t('profileFullNameLabel')}
                </label>
                <div className="relative">
                  <User
                    size={16}
                    color="#798B99"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('profileFullNamePlaceholder')}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#798B99] text-[#152635] text-sm focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-phone"
                  className="block text-sm font-medium text-[#152635] mb-1.5"
                >
                  {t('profilePhoneLabel')} <span className="text-[#526575] font-normal">{t('authOptional')}</span>
                </label>
                <div className="relative">
                  <Phone
                    size={16}
                    color="#798B99"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="auth-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex.: 258841234567"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#798B99] text-[#152635] text-sm focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-[#152635] mb-1.5"
            >
              {t('authEmailLabel')}
            </label>
            <div className="relative">
              <Mail
                size={16}
                color="#798B99"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.co.mz"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#798B99] text-[#152635] text-sm focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-[#152635] mb-1.5"
            >
              {t('authPasswordLabel')}
            </label>
            <div className="relative">
              <Lock
                size={16}
                color="#798B99"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('authPasswordPlaceholder')}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#798B99] text-[#152635] text-sm focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {submitting
              ? t('authProcessing')
              : mode === 'login'
                ? t('authTabLogin')
                : t('authSubmitSignup')}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#D6E1E9]" />
          <span className="text-xs font-medium text-[#526575]">{t('authOr')}</span>
          <div className="h-px flex-1 bg-[#D6E1E9]" />
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogle}
          className="w-full py-2.5 px-4 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] text-[#152635] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {t('authContinueGoogle')}
        </button>
      </div>
    </div>
  );
}
