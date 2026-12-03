import { ChevronRight, Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ appName = 'AG BATTLE' }: { appName?: string }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full h-14 rounded-2xl bg-white px-4 flex items-center justify-between shadow-sm hover:bg-sky-50 transition-colors"
      >
        <span className="flex items-center gap-3 text-sm font-bold text-slate-800">
          <Download className="w-4 h-4 text-[#1a6eff]" />
          <span>Install {appName} App</span>
        </span>
        <ChevronRight className="w-4 h-4 text-[#1a6eff]" />
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full h-14 rounded-2xl bg-white px-4 flex items-center justify-between shadow-sm hover:bg-sky-50 transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-bold text-slate-800">
            <Smartphone className="w-4 h-4 text-[#1a6eff]" />
            <span>Install {appName} on iPhone / iPad</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#1a6eff]" />
        </button>

        {showIOSGuide ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#22396e] bg-[#0b142b] p-5 text-white space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">Install {appName}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-lg bg-[#111f42] text-slate-300 flex items-center justify-center"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                1. Tap the <strong>Share</strong> button in your Safari toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-[#2563eb] text-xs font-extrabold text-white"
              >
                Got it
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>Offline Mode — Reconnect to sync live matches</span>
    </div>
  );
}
