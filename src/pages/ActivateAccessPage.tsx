import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { GUARANTEE_DAYS } from '../config';
import { VerifyEmailScreen } from '../components/VerifyEmailScreen';
import { useAuth } from '../contexts/AuthContext';
import { claimActivationToken, fetchActivationToken } from '../lib/admin';
import { ActivationTokenDoc, formatDateMZ, normalizePhoneMZ } from '../types';

export function ActivateAccessPage() {
  const { token } = useParams<{ token: string }>();
  const { firebaseUser, profile, isEmailVerified, loading: authLoading } = useAuth();

  const [tokenDoc, setTokenDoc] = useState<ActivationTokenDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [phoneInput, setPhoneInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!token) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const found = await fetchActivationToken(token);
        if (active) setTokenDoc(found);
      } catch {
        if (active) setTokenDoc(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (profile?.phone && !phoneInput) {
      setPhoneInput(profile.phone);
    }
  }, [profile, phoneInput]);

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenDoc || !firebaseUser) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await claimActivationToken({
        tokenDoc,
        userId: firebaseUser.uid,
        confirmedPhone: phoneInput,
      });
      setActivated(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível activar o acesso. Tenta novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || authLoading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] p-8 animate-pulse space-y-4">
          <div className="h-6 bg-[#D6E1E9] rounded w-2/3" />
          <div className="h-4 bg-[#D6E1E9] rounded w-1/2" />
          <div className="h-12 bg-[#EAF7FD] rounded-xl w-full" />
        </div>
      </div>
    );
  }

  if (!tokenDoc) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] p-8 text-center">
          <h1 className="text-xl font-bold text-[#152635]">
            Link de activação inválido
          </h1>
          <p className="mt-2 text-sm text-[#526575]">
            Este link não existe ou foi removido. Pede ao administrador um novo link de activação pelo WhatsApp.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            Ir para o marketplace
          </Link>
        </div>
      </div>
    );
  }

  const isExpired = new Date(tokenDoc.expiresAt).getTime() <= Date.now();
  const isUsed = Boolean(tokenDoc.usedAt);
  const isRevoked = tokenDoc.revoked;

  if (activated) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#EBF7F0] border border-[#B8DEC6] flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={24} color="#217346" />
          </div>
          <h1 className="text-2xl font-bold text-[#152635]">Acesso activado!</h1>
          <p className="mt-2 text-sm text-[#526575] leading-relaxed">
            O e-book <strong className="text-[#152635]">{tokenDoc.ebookTitle}</strong> foi associado à tua conta ({firebaseUser?.email}). A tua garantia de {GUARANTEE_DAYS} dias começou agora.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to={`/ler/${tokenDoc.ebookId}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
            >
              <BookOpen size={16} />
              Ler agora
            </Link>
            <Link
              to="/biblioteca"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-[#D6E1E9] text-[#152635] hover:bg-[#F5F8FB] text-sm font-semibold"
            >
              Ir para biblioteca
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F8FB] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#D6E1E9] shadow-sm p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-10 h-10 rounded-xl bg-[#EAF7FD] border border-[#D6E1E9] flex items-center justify-center shrink-0">
            <KeyRound size={20} color="#006C98" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[#152635]">
              Activar e-book Pagefy
            </h1>
            <p className="text-xs text-[#526575]">
              Link único válido até {formatDateMZ(tokenDoc.expiresAt)}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F5F8FB] border border-[#D6E1E9] mb-5">
          <p className="text-xs text-[#526575]">E-book adquirido</p>
          <p className="text-base font-bold text-[#152635] mt-0.5">
            {tokenDoc.ebookTitle}
          </p>
        </div>

        {isRevoked ? (
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] text-sm text-[#B42318]">
            Este link foi invalidado pelo administrador. Pede um novo link pelo WhatsApp.
          </div>
        ) : isUsed ? (
          <div className="p-4 rounded-xl bg-[#FEF7E6] border border-[#F2D299] text-sm text-[#8A5700]">
            Este link de activação já foi utilizado. Se já o activaste na tua conta, acede à secção <strong>Minha biblioteca</strong>.
          </div>
        ) : isExpired ? (
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] text-sm text-[#B42318]">
            Este link expirou (validade de 48 horas). A tua compra continua válida: solicita ao administrador um novo link de activação.
          </div>
        ) : !firebaseUser ? (
          <div className="space-y-4">
            <p className="text-sm text-[#526575] leading-relaxed">
              Para associar este e-book à tua conta e ler em qualquer dispositivo, entra numa conta existente ou cria uma nova conta Pagefy.
            </p>
            <Link
              to={`/entrar?next=${encodeURIComponent(`/activar/${tokenDoc.id}`)}`}
              className="w-full inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
            >
              Entrar ou criar conta para activar
            </Link>
          </div>
        ) : !isEmailVerified ? (
          <div className="pt-2">
            <VerifyEmailScreen />
          </div>
        ) : (
          <form onSubmit={handleActivate} className="space-y-4">
            <p className="text-sm text-[#526575]">
              Sessão iniciada como <strong className="text-[#152635]">{firebaseUser.email}</strong>. Confirma abaixo o número de WhatsApp/telemóvel usado na compra:
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#F7C6C2] text-sm text-[#B42318]"
              >
                <AlertCircle size={17} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="confirm-phone"
                className="block text-sm font-medium text-[#152635] mb-1.5"
              >
                Número de telemóvel / WhatsApp registado
              </label>
              <div className="relative">
                <Phone
                  size={16}
                  color="#798B99"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id="confirm-phone"
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Ex.: 258841234567"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#798B99] text-sm text-[#152635] focus:outline-none focus:border-[#006C98] focus:ring-2 focus:ring-[#25A7E0]/20"
                />
              </div>
              <p className="mt-1 text-xs text-[#526575]">
                Contacto do pedido termina em ****{normalizePhoneMZ(tokenDoc.buyerPhone).slice(-4)}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {submitting ? 'A activar acesso...' : 'Confirmar e activar na minha conta'}
            </button>

            <p className="text-xs text-[#526575] inline-flex items-center gap-1.5">
              <ShieldCheck size={14} color="#217346" />
              A garantia de {GUARANTEE_DAYS} dias inicia após a activação.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
