// Per-site Airlock switch for the side panel, wired to the same chrome.storage.local
// keys the content script reads (stage 2: airlock.siteEnabled.<site>, default on).
// Only an explicit false disables a site; the list stays in sync through storage events.
import { useEffect, useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import { FOCUS_RING, Icon } from '@airlock/ui';
import { ADAPTERS, type SiteId } from '../sites';
import { chromeToggleStore, isSiteEnabled, setSiteEnabled, watchSiteEnabled, type ToggleStore } from '../lib/siteToggle';

export function SiteToggles() {
  const store: ToggleStore | undefined = useMemo(() => chromeToggleStore(), []);
  const [states, setStates] = useState<Record<SiteId, boolean>>({ chatgpt: true, claude: true, gemini: true });

  useEffect(() => {
    let alive = true;
    for (const adapter of ADAPTERS) {
      void isSiteEnabled(adapter.id, store).then((on) => {
        if (alive) setStates((prev) => (prev[adapter.id] === on ? prev : { ...prev, [adapter.id]: on }));
      });
    }
    const off = ADAPTERS.map((adapter) =>
      watchSiteEnabled(adapter.id, (on) => setStates((prev) => ({ ...prev, [adapter.id]: on })))
    );
    return () => {
      alive = false;
      for (const unsub of off) unsub();
    };
  }, [store]);

  const toggle = (siteId: SiteId) => {
    const next = !states[siteId];
    setStates((prev) => ({ ...prev, [siteId]: next }));
    void setSiteEnabled(siteId, next, store).catch(() => {
      setStates((prev) => ({ ...prev, [siteId]: !next }));
    });
  };

  return (
    <section aria-labelledby="sites-title" className="rounded-card border border-inkwell/10 bg-paper-elev p-4 shadow-card">
      <div className="flex items-center gap-2">
        <Icon icon={Globe} size="sm" className="text-inkwell-soft" />
        <h2 id="sites-title" className="text-sm font-semibold text-inkwell">
          Protect on these sites
        </h2>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-inkwell-soft">
        Airlock seals prompts and restores answers inside the chat page. Turn a site off and the page is left alone.
      </p>
      <ul className="mt-3 divide-y divide-inkwell/10">
        {ADAPTERS.map((adapter) => {
          const on = states[adapter.id];
          return (
            <li key={adapter.id} className="flex min-h-touch items-center gap-3 py-1.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-inkwell">{adapter.label}</div>
                <div className="truncate font-mono text-[11px] text-inkwell-faint">{adapter.hosts.join(', ')}</div>
              </div>
              <span className={`text-xs font-medium ${on ? 'text-local' : 'text-inkwell-faint'}`}>{on ? 'On' : 'Off'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Airlock on ${adapter.label}`}
                onClick={() => toggle(adapter.id)}
                className={`relative h-6 w-11 shrink-0 rounded-chip transition duration-fast ease-airlock ${
                  on ? 'bg-local' : 'bg-inkwell/20'
                } ${FOCUS_RING}`}
              >
                <span
                  aria-hidden
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-fast ease-airlock ${
                    on ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
