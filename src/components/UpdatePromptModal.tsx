import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { CURRENT_RELEASE, formatVersionBadge } from '../lib/appVersion';
import type { AppReleaseInfo } from '../lib/appVersion';
import { useLang } from '../i18n';

interface UpdatePromptModalProps {
  remoteRelease: AppReleaseInfo | null;
  onUpdateNow: () => Promise<void>;
  onDismiss: () => void;
}

export default function UpdatePromptModal({
  remoteRelease,
  onUpdateNow,
  onDismiss,
}: UpdatePromptModalProps) {
  const { lang } = useLang();
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!remoteRelease) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updating) onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [remoteRelease, updating, onDismiss]);

  if (!remoteRelease) return null;

  const myLogs = remoteRelease.changelogMy.length > 0 ? remoteRelease.changelogMy : remoteRelease.changelogEn;
  const showEnSubtitle = lang === 'en' && remoteRelease.changelogEn.length > 0;

  const handleApply = async () => {
    setUpdating(true);
    try {
      await onUpdateNow();
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
      data-testid="app-update-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-indigo-500/40 bg-[#111b2e] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0f172a] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/20 text-indigo-300">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="app-update-modal-title" className="text-base font-extrabold tracking-tight text-white">
                ဗားရှင်းအသစ် ထွက်ရှိပါပြီ
              </h2>
              <p className="text-xs font-semibold text-indigo-300">
                {lang === 'my' ? 'Software Update Available' : 'New Software Update Ready'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={updating}
            onClick={onDismiss}
            aria-label="Close update prompt"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Version Comparison Strip */}
        <div className="space-y-4 px-5 py-4">
          <div className="rounded-xl border border-slate-800 bg-[#0c1425] p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 text-xs">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold text-slate-400">လက်ရှိ ဗားရှင်း (Current)</p>
                <p
                  className="font-mono text-[12px] font-bold text-slate-300 sm:whitespace-nowrap"
                  data-testid="update-current-version"
                >
                  {formatVersionBadge(CURRENT_RELEASE)}
                </p>
              </div>
              <div className="hidden sm:flex items-center justify-center px-1">
                <ArrowRight className="h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5 border-t border-slate-800/70 pt-2 sm:border-t-0 sm:pt-0 sm:text-right">
                <p className="text-[11px] font-semibold text-emerald-400">ဗားရှင်းအသစ် (New)</p>
                <p
                  className="font-mono text-[12px] font-extrabold text-emerald-300 sm:whitespace-nowrap"
                  data-testid="update-new-version"
                >
                  {formatVersionBadge(remoteRelease)}
                </p>
              </div>
            </div>
            {remoteRelease.releaseDate && (
              <p className="mt-2.5 border-t border-slate-800/80 pt-2 text-[11px] font-mono text-slate-400">
                ထွက်ရှိသည့်ရက်စွဲ (Release Date): {remoteRelease.releaseDate}
              </p>
            )}
          </div>

          {/* Myanmar Changelog */}
          <div className="space-y-2.5">
            <p className="text-xs font-extrabold text-slate-200">
              ပြောင်းလဲပြင်ဆင်ထားသော အချက်များ (Change Log)
            </p>
            <ul
              data-testid="update-changelog-list"
              className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs leading-relaxed text-slate-200"
            >
              {myLogs.length > 0 ? (
                myLogs.map((entry, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{entry}</span>
                  </li>
                ))
              ) : (
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>စနစ်တည်ငြိမ်မှုနှင့် လုပ်ဆောင်ချက်များ ပိုမိုကောင်းမွန်အောင် အဆင့်မြှင့်တင်ထားပါသည်။</span>
                </li>
              )}
            </ul>

            {showEnSubtitle && remoteRelease.changelogMy.length > 0 && (
              <p className="text-[11px] text-slate-400">
                {remoteRelease.changelogEn.join(' · ')}
              </p>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            Update လုပ်ဆောင်သည့်အခါ သင်၏စာရင်းဒေတာများ (2D / 3D) ပျောက်ဆုံးမည်မဟုတ်ဘဲ ဗားရှင်းအသစ်သို့ အလိုအလျောက် ပြန်လည်ဖွင့်ပေးပါမည်။
          </p>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-800 bg-[#0f172a]/80 px-5 py-3.5">
          <button
            type="button"
            disabled={updating}
            onClick={onDismiss}
            data-testid="update-later-btn"
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            {lang === 'my' ? 'နောက်မှ' : 'Later'}
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={() => void handleApply()}
            data-testid="update-now-btn"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
          >
            {updating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{updating ? 'Update လုပ်နေသည်...' : 'ယခု Update လုပ်မည်'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
