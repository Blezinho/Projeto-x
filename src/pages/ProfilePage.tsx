import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  Mail,
  Phone,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { CountryFlag } from '../components/CountryFlag';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../lib/i18n';
import {
  COVER_PRESETS,
  compressAvatarImage,
  compressCoverImage,
  resolveCoverPreset,
} from '../lib/profileMedia';
import { SupportedLanguage } from '../types';

export function ProfilePage() {
  const { firebaseUser, profile, loading: authLoading, updateUserProfile } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [name, setName] = useState('');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(language);
  const [coverPhotoUrl, setCoverPhotoUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  const [processingMedia, setProcessingMedia] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    setName(profile?.name || firebaseUser.displayName || '');
    setFullName(profile?.fullName || '');
    setBirthDate(profile?.birthDate || '');
    setPhone(profile?.phone || '');
    setSelectedLang(profile?.language || language);
    setCoverPhotoUrl(profile?.coverPhotoUrl || 'preset:ocean');
    setAvatarUrl(profile?.avatarUrl || '');
  }, [firebaseUser, profile]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-5 animate-pulse">
        <div className="h-52 rounded-2xl bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444]" />
        <div className="h-64 rounded-2xl bg-white dark:bg-[#16222E] border border-[#D6E1E9] dark:border-[#243444]" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9] dark:border-[#243444] p-8">
          <div className="w-12 h-12 rounded-xl bg-[#EAF7FD] dark:bg-[#1C2C3B] border border-[#D6E1E9] dark:border-[#243444] flex items-center justify-center mx-auto mb-4">
            <UserIcon size={22} color="#006C98" />
          </div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9]">
            {t('profileSignInPromptTitle')}
          </h1>
          <p className="mt-2 text-sm text-[#526575] dark:text-[#94A3B8]">
            {t('profileSignInPromptDesc')}
          </p>
          <Link
            to="/entrar?next=/perfil"
            className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#006C98] hover:bg-[#005676] text-white text-sm font-semibold"
          >
            {t('profileSignInBtn')}
          </Link>
        </div>
      </div>
    );
  }

  const displayAvatar = avatarUrl || firebaseUser.photoURL || '';
  const displayTitle = name.trim() || profile?.name || firebaseUser.displayName || t('readerDefaultName');
  const initials =
    displayTitle
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'PF';

  const activePreset = resolveCoverPreset(coverPhotoUrl);
  const hasCustomCoverImage = Boolean(coverPhotoUrl && !activePreset);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setProcessingMedia(true);
    try {
      const compressed = await compressCoverImage(file);
      setCoverPhotoUrl(compressed);
    } catch {
      setFeedback({ type: 'error', text: t('profileImageTooLarge') });
    } finally {
      setProcessingMedia(false);
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setProcessingMedia(true);
    try {
      const compressed = await compressAvatarImage(file);
      setAvatarUrl(compressed);
    } catch {
      setFeedback({ type: 'error', text: t('profileImageTooLarge') });
    } finally {
      setProcessingMedia(false);
    }
  }

  function handleLanguageSelect(nextLang: SupportedLanguage) {
    setSelectedLang(nextLang);
    setLanguage(nextLang, { persistRemote: false });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!name.trim()) {
      setFeedback({ type: 'error', text: t('profileNameRequired') });
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        name: name.trim(),
        fullName: fullName.trim(),
        birthDate: birthDate.trim(),
        phone: phone.trim(),
        language: selectedLang,
        coverPhotoUrl,
        avatarUrl,
      });
      setLanguage(selectedLang, { persistRemote: false });
      setFeedback({ type: 'success', text: t('profileSavedSuccess') });
    } catch {
      setFeedback({ type: 'error', text: t('profileSaveError') });
    } finally {
      setSaving(false);
    }
  }

  const presetLabels: Record<string, string> = {
    ocean: t('profilePresetOcean'),
    slate: t('profilePresetSlate'),
    forest: t('profilePresetForest'),
    terracotta: t('profilePresetSand'),
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#152635] dark:text-[#F1F5F9] tracking-tight">
            {t('profileHeading')}
          </h1>
          <p className="text-sm text-[#526575] dark:text-[#94A3B8] mt-1">
            {t('profileSubheading')}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#16222E] rounded-2xl border border-[#D6E1E9] dark:border-[#243444] overflow-hidden"
      >
        {/* Capa do perfil */}
        <div className="relative h-36 sm:h-48 bg-[#0B4F6C] overflow-hidden">
          {hasCustomCoverImage ? (
            <img
              src={coverPhotoUrl}
              alt={t('profileCoverLabel')}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background:
                  activePreset?.previewStyle ||
                  COVER_PRESETS[0].previewStyle,
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent pointer-events-none" />

          <div className="absolute top-3 right-3 flex items-center gap-2">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={processingMedia}
              onClick={() => coverInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-[#152635] text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImagePlus size={14} />
              {hasCustomCoverImage ? t('profileChangeCover') : t('profileUploadCover')}
            </button>
            {hasCustomCoverImage && (
              <button
                type="button"
                onClick={() => setCoverPhotoUrl('preset:ocean')}
                aria-label={t('profileRemoveCover')}
                title={t('profileRemoveCover')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/95 hover:bg-white text-[#B42318] shadow-xs transition-colors cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Cabeçalho com avatar e fundos editoriais */}
        <div className="px-5 sm:px-7 pb-6 border-b border-[#D6E1E9] dark:border-[#243444]">
          <div className="-mt-11 sm:-mt-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="relative shrink-0">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    className="w-22 h-22 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-white dark:border-[#16222E] bg-white dark:bg-[#0D1720] shadow-xs"
                  />
                ) : (
                  <div className="w-22 h-22 sm:w-24 sm:h-24 rounded-full border-4 border-white dark:border-[#16222E] bg-[#006C98] text-white text-xl font-bold flex items-center justify-center shadow-xs">
                    {initials}
                  </div>
                )}

                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingMedia}
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label={t('profileChangeAvatar')}
                  title={t('profileChangeAvatar')}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-white dark:bg-[#1C2C3B] border border-[#D6E1E9] dark:border-[#34485B] text-[#152635] dark:text-[#F1F5F9] flex items-center justify-center shadow-xs hover:bg-[#F5F8FB] cursor-pointer"
                >
                  <Camera size={14} />
                </button>
              </div>

              <div className="pb-1 min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-[#152635] dark:text-[#F1F5F9] truncate">
                  {displayTitle}
                </h2>
                <p className="text-xs text-[#526575] dark:text-[#94A3B8] truncate">
                  {fullName.trim() || firebaseUser.email}
                </p>
              </div>
            </div>

            {avatarUrl && (
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                className="self-start sm:self-end text-xs font-semibold text-[#526575] dark:text-[#94A3B8] hover:text-[#B42318] transition-colors cursor-pointer"
              >
                {t('profileRemoveAvatar')}
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#526575] dark:text-[#94A3B8]">
              {t('profileCoverPresets')}
            </span>
            {COVER_PRESETS.map((preset) => {
              const active = coverPhotoUrl === preset.token;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setCoverPhotoUrl(preset.token)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#006C98] bg-[#EAF7FD] dark:bg-[#006C98]/25 text-[#006C98] dark:text-[#66C7F0]'
                      : 'border-[#D6E1E9] dark:border-[#243444] text-[#526575] dark:text-[#94A3B8] hover:text-[#152635] dark:hover:text-white'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ background: preset.previewStyle }}
                    aria-hidden="true"
                  />
                  {presetLabels[preset.id] || preset.id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Secção 1: Dados pessoais */}
        <div className="p-5 sm:p-7 space-y-5 border-b border-[#D6E1E9] dark:border-[#243444]">
          <div>
            <h3 className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
              {t('profilePersonalTitle')}
            </h3>
            <p className="text-xs text-[#526575] dark:text-[#94A3B8] mt-0.5">
              {t('profilePersonalHint')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-semibold text-[#152635] dark:text-[#E2EAF0] mb-1.5"
              >
                {t('profileNameLabel')}
              </label>
              <div className="relative">
                <UserIcon
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
                />
                <input
                  id="profile-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('profileNamePlaceholder')}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-xs font-semibold text-[#152635] dark:text-[#E2EAF0] mb-1.5"
              >
                {t('profileFullNameLabel')}
              </label>
              <input
                id="profile-fullname"
                type="text"
                maxLength={160}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t('profileFullNamePlaceholder')}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-birthdate"
                className="block text-xs font-semibold text-[#152635] dark:text-[#E2EAF0] mb-1.5"
              >
                {t('profileBirthDateLabel')}
              </label>
              <div className="relative">
                <Calendar
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
                />
                <input
                  id="profile-birthdate"
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-semibold text-[#152635] dark:text-[#E2EAF0] mb-1.5"
              >
                {t('profilePhoneLabel')}
              </label>
              <div className="relative">
                <Phone
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
                />
                <input
                  id="profile-phone"
                  type="tel"
                  maxLength={32}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t('profilePhonePlaceholder')}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] text-sm text-[#152635] dark:text-[#F1F5F9] focus:outline-none focus:border-[#006C98]"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-[#152635] dark:text-[#E2EAF0] mb-1.5"
            >
              {t('profileEmailLabel')}
            </label>
            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#798B99] pointer-events-none"
              />
              <input
                id="profile-email"
                type="email"
                readOnly
                disabled
                value={firebaseUser.email || ''}
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D6E1E9] dark:border-[#243444] bg-[#F1F5F9] dark:bg-[#0B131B] text-sm text-[#526575] dark:text-[#94A3B8] cursor-not-allowed"
              />
            </div>
            <p className="mt-1 text-[11px] text-[#526575] dark:text-[#94A3B8]">
              {t('profileEmailNote')}
            </p>
          </div>
        </div>

        {/* Secção 2: Idioma com bandeiras */}
        <div className="p-5 sm:p-7 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#152635] dark:text-[#F1F5F9]">
              {t('profileLanguageTitle')}
            </h3>
            <p className="text-xs text-[#526575] dark:text-[#94A3B8] mt-0.5">
              {t('profileLanguageHint')}
            </p>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            role="radiogroup"
            aria-label={t('profileLanguageTitle')}
          >
            {SUPPORTED_LANGUAGES.map((opt) => {
              const active = selectedLang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleLanguageSelect(opt.code)}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#006C98] bg-[#EAF7FD] dark:bg-[#006C98]/25'
                      : 'border-[#D6E1E9] dark:border-[#243444] bg-[#F5F8FB] dark:bg-[#0D1720] hover:border-[#798B99] dark:hover:border-[#3A4F63]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CountryFlag language={opt.code} size="lg" />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold leading-tight truncate ${
                          active
                            ? 'text-[#006C98] dark:text-[#66C7F0]'
                            : 'text-[#152635] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {opt.label}
                      </p>
                      <p className="text-xs text-[#526575] dark:text-[#94A3B8] truncate mt-0.5">
                        {opt.country[language]}
                      </p>
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#006C98] text-white flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs leading-relaxed ${
                feedback.type === 'success'
                  ? 'bg-[#EBF7F0] dark:bg-[#132C1E] border-[#B8DEC6] dark:border-[#235337] text-[#217346] dark:text-[#4ADE80]'
                  : 'bg-[#FEF2F2] dark:bg-[#3A1B1D] border-[#F7C6C2] dark:border-[#7B2B2E] text-[#B42318] dark:text-[#FCA5A5]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end">
            <button
              type="submit"
              disabled={saving || processingMedia}
              className="px-6 py-2.5 rounded-xl bg-[#006C98] hover:bg-[#005676] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? t('profileSavingBtn') : t('profileSaveBtn')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
