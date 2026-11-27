import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface VerifyEmailScreenProps {
  onVerified?: () => void;
  onUseAnotherEmail?: () => void;
  initialCooldown?: number;
}

export function VerifyEmailScreen({
  onVerified,
  onUseAnotherEmail,
  initialCooldown = 0,
}: VerifyEmailScreenProps) {
  const { firebaseUser, reloadUser, resendVerificationEmail, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'info' | 'error' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleCheckVerified() {
    setStatusMsg(null);
    setChecking(true);
    try {
      const ok = await reloadUser();
      if (ok) {
        setStatusMsg({
          type: 'success',
          text: 'Email confirmado com sucesso! A entrar na Pagefy...',
        });
        onVerified?.();
      } else {
        setStatusMsg({
          type: 'error',
          text: `O endereço ${firebaseUser?.email} ainda não foi confirmado. Abre o link enviado no email e tenta novamente.`,
        });
      }
    } catch {
      setStatusMsg({
        type: 'error',
        text: 'Não foi possível verificar o estado agora. Tenta novamente dentro de instantes.',
      });
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending) return;
    setStatusMsg(null);
    setResending(true);
    try {
      await resendVerificationEmail();
      setCooldown(60);
      setStatusMsg({
        type: 'success',
        text: `Enviámos um novo link de confirmação para ${firebaseUser?.email}.`,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setStatusMsg({
        type: 'error',
        text:
          code === 'auth/too-many-requests'
            ? 'Foram feitos muitos pedidos seguidos. Aguarda alguns minutos antes de tentar reenviar.'
            : 'Não foi possível reenviar o email agora. Tenta novamente em breve.',
      });
    } finally {
      setResending(false);
    }
  }

  async function handleOtherEmail() {
    await signOut();
    onUseAnotherEmail?.();
  }

  return (
    <div className="w-full max-w-md bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-6 sm:p-8 space-y-5">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center shrink-0">
          <Mail size={22} color="#006C98" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-[#152635]">
            Verifica o teu email
          </h1>
          <p className="text-xs text-[#526575]">
            Confirmação obrigatória para segurança da conta
          </p>
        </div>
      </div>

      <p className="text-sm text-[#152635] leading-relaxed">
        Enviámos um link para{' '}
        <strong className="text-[#006C98]">{firebaseUser?.email}</strong>. Abre o
        email e toca no link para confirmar.
      </p>

      <div className="p-3.5 rounded-xl bg-[#FEF7E6] border border-[#F2D299] text-xs text-[#8A5700] leading-relaxed">
        <strong>Atenção:</strong> Se não vires o email na caixa de entrada dentro de 1 minuto, procura também na pasta de <strong>Spam</strong> ou <strong>Lixo</strong>.
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`flex items-start gap-2 p-3.5 rounded-xl border text-xs leading-relaxed ${
            statusMsg.type === 'success'
              ? 'bg-[#EBF7F0] border-[#B8DEC6] text-[#217346]'
              : statusMsg.type === 'error'
                ? 'bg-[#FEF2F2] border-[#F7C6C2] text-[#B42318]'
                : 'bg-[#EAF7FD] border-[#25A7E0]/40 text-[#006C98]'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          disabled={checking}
          onClick={handleCheckVerified}
          className="w-full py-2.5 px-4 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
          {checking ? 'A confirmar...' : 'Já confirmei'}
        </button>

        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={handleResend}
          className="w-full py-2.5 px-4 rounded-lg border border-[#D6E1E9] bg-white hover:bg-[#F5F8FB] disabled:opacity-60 text-[#152635] font-semibold text-sm transition-colors cursor-pointer tabular-nums"
        >
          {resending
            ? 'A reenviar...'
            : cooldown > 0
              ? `Reenviar email (${cooldown}s)`
              : 'Reenviar email'}
        </button>

        <button
          type="button"
          onClick={handleOtherEmail}
          className="w-full py-2 text-xs font-semibold text-[#526575] hover:text-[#152635] transition-colors cursor-pointer"
        >
          Usar outro email
        </button>
      </div>
    </div>
  );
}
