import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { applyActionCode } from 'firebase/auth';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../lib/firebase';

export function VerifyEmailActionPage() {
  const [searchParams] = useSearchParams();
  const { firebaseUser, reloadUser } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('A validar confirmação de email...');

  const oobCode = searchParams.get('oobCode');

  useEffect(() => {
    let active = true;
    async function process() {
      if (oobCode) {
        try {
          await applyActionCode(auth, oobCode);
          if (auth.currentUser) {
            await reloadUser();
          }
          if (active) {
            setStatus('success');
            setMessage('O teu email foi confirmado com sucesso! Já podes solicitar acesso e ler os teus e-books na Pagefy.');
          }
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          if (!active) return;
          setStatus('error');
          if (code === 'auth/expired-action-code') {
            setMessage(
              'Este link de verificação expirou. Inicia sessão na tua conta e toca em "Reenviar email" para receber um novo link.'
            );
          } else if (code === 'auth/invalid-action-code') {
            setMessage(
              'Este link de verificação é inválido ou já foi utilizado anteriormente. Se já confirmaste, inicia sessão normalmente.'
            );
          } else {
            setMessage(
              'Não foi possível validar este link de verificação. Inicia sessão e pede um novo link.'
            );
          }
        }
        return;
      }

      // Sem oobCode (retorno após página padrão do Firebase)
      if (firebaseUser) {
        try {
          const ok = await reloadUser();
          if (!active) return;
          if (ok) {
            setStatus('success');
            setMessage('O teu email foi confirmado com sucesso! Já podes usar toda a plataforma Pagefy.');
          } else {
            setStatus('error');
            setMessage(
              'O teu email ainda aparece como não confirmado. Se o link expirou ou já foi usado, solicita um novo envio.'
            );
          }
        } catch {
          if (active) {
            setStatus('error');
            setMessage('Não foi possível actualizar o estado da conta.');
          }
        }
      } else {
        if (active) {
          setStatus('success');
          setMessage('Confirmação processada. Inicia sessão na tua conta Pagefy para continuar.');
        }
      }
    }
    void process();
    return () => {
      active = false;
    };
  }, [oobCode, firebaseUser]);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-8 text-center space-y-4">
        {status === 'loading' && (
          <>
            <RefreshCw size={28} color="#006C98" className="mx-auto animate-spin" />
            <h1 className="text-xl font-bold text-[#152635]">A confirmar email</h1>
            <p className="text-sm text-[#526575]">{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#EBF7F0] border border-[#B8DEC6] flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} color="#217346" />
            </div>
            <h1 className="text-xl font-bold text-[#152635]">
              Email confirmado!
            </h1>
            <p className="text-sm text-[#526575] leading-relaxed">{message}</p>
            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to={firebaseUser ? '/' : '/entrar'}
                className="px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
              >
                {firebaseUser ? 'Ir para o marketplace' : 'Iniciar sessão'}
              </Link>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] flex items-center justify-center mx-auto">
              <AlertCircle size={24} color="#B42318" />
            </div>
            <h1 className="text-xl font-bold text-[#152635]">
              Link expirado ou já utilizado
            </h1>
            <p className="text-sm text-[#526575] leading-relaxed">{message}</p>
            <div className="pt-2">
              <Link
                to="/entrar"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
              >
                Voltar a Entrar
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
