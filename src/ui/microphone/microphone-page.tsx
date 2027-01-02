import { Mic } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { detectDefaultLocale, getMessages, resolveLocale } from '../../domain/i18n';
import type { AppLocale, TinySubSettings } from '../../domain/tinyasr.types';
import { requestMicAccess, toMicProblem, type MicProblem } from '../../engine/voice-recorder';
import { Button } from '../components/button';
import { InlineAlert } from '../components/inline-alert';

const SETTINGS_STORAGE_KEY = 'tinysub_settings';
const CLOSE_AFTER_MS = 1_200;

function useSavedLocale(): AppLocale {
  const [locale, setLocale] = useState<AppLocale>(detectDefaultLocale);
  useEffect(() => {
    void chrome.storage.local.get(SETTINGS_STORAGE_KEY).then((stored) => {
      const saved = stored[SETTINGS_STORAGE_KEY] as Partial<TinySubSettings> | undefined;
      setLocale(resolveLocale(saved?.locale));
    });
  }, []);
  return locale;
}

/** Giải thích trước, rồi Chrome mới hỏi: bảng hỏi của Chrome không nói micro dùng để làm gì. */
export function MicrophonePage(): ReactElement {
  const copy = getMessages(useSavedLocale()).practice;
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const [allowed, setAllowed] = useState(false);
  const problems: Readonly<Record<MicProblem, string>> = {
    denied: copy.micPageDenied,
    not_kept: copy.micNotKept,
    no_device: copy.micMissing,
    failed: copy.micFailed,
  };

  const ask = async (): Promise<void> => {
    setProblem(null);
    try {
      await requestMicAccess();
      setAllowed(true);
      window.setTimeout(() => window.close(), CLOSE_AFTER_MS);
    } catch (error: unknown) {
      setProblem(toMicProblem(error));
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-page p-6 text-ink-primary">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-border-subtle bg-surface-card p-6">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <Mic className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="m-0 text-xl font-semibold">{copy.micPageTitle}</h1>
        <p className="m-0 text-sm leading-relaxed text-ink-secondary">{copy.micPageWhy}</p>
        <p className="m-0 text-sm leading-relaxed text-ink-secondary">{copy.micPageKept}</p>
        {!allowed && !problem && <InlineAlert tone="info">{copy.micPageChoose}</InlineAlert>}
        {problem && <InlineAlert tone="warning">{problems[problem]}</InlineAlert>}
        {allowed && <InlineAlert tone="info">{copy.micPageDone}</InlineAlert>}
        {!allowed && <Button onClick={() => void ask()}>{copy.micPageAllow}</Button>}
      </div>
    </main>
  );
}
