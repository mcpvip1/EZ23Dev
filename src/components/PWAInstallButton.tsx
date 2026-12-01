import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useLang } from '../i18n';
import { usePWAInstall } from '../lib/pwa';

export default function PWAInstallButton() {
  const { lang } = useLang();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        data-testid="pwa-install-btn"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-600/30 transition-colors whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{lang === 'my' ? 'App ထည့်သွင်းမည်' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-install-ios-btn"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{lang === 'my' ? 'App ထည့်သွင်းရန်' : 'Install App'}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#111b2e] p-5 text-slate-100 shadow-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-title" className="text-sm font-extrabold text-white">
                  {lang === 'my' ? 'iPhone / iPad တွင် App ထည့်သွင်းနည်း' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li>
                  {lang === 'my'
                    ? 'Safari အောက်ခြေရှိ Share ခလုတ်ကို နှိပ်ပါ။'
                    : 'Tap the Share button in the Safari toolbar.'}
                </li>
                <li>
                  {lang === 'my'
                    ? 'Add to Home Screen ကို ရွေးချယ်ပြီး Add နှိပ်ပါ။'
                    : 'Scroll down and tap Add to Home Screen.'}
                </li>
                <li>
                  {lang === 'my'
                    ? 'ထည့်သွင်းပြီးပါက Offline မှာလည်း App အဖြစ် တိုက်ရိုက်ဖွင့်သုံးနိုင်ပါမည်။'
                    : 'Once added, you can open EZ2D3D Pro directly even when offline.'}
                </li>
              </ol>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  {lang === 'my' ? 'နားလည်ပါပြီ' : 'Got It'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
