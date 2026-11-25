import { useEffect, useState } from 'react';
import { regexMask } from '@airlock/core';

export default function SidePanelApp() {
  const [selectedText, setSelectedText] = useState<string>('');
  const [task, setTask] = useState<string>('Summarize this securely');

  useEffect(() => {
    // Listen for storage changes from background context menu click
    chrome.storage?.local?.get(['airlockSelectedText'], (result) => {
      if (result?.airlockSelectedText) {
        setSelectedText(result.airlockSelectedText);
      }
    });

    const listener = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.airlockSelectedText) {
        setSelectedText(changes.airlockSelectedText.newValue || '');
      }
    };
    chrome.storage?.onChanged?.addListener(listener);
    return () => chrome.storage?.onChanged?.removeListener(listener);
  }, []);

  const masked = regexMask(selectedText || 'No text selected yet.');

  return (
    <div className="p-4 flex flex-col space-y-4 text-sm min-h-screen bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center space-x-2">
          <span className="font-bold text-base bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Airlock
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
            Side Panel
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Selected sensitive text
        </label>
        <textarea
          value={selectedText}
          onChange={(e) => setSelectedText(e.target.value)}
          placeholder="Right click selected text on any page -> 'Protect with Airlock' or paste here..."
          className="w-full h-24 p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-mono resize-none"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Masking View
        </label>
        <div className="p-2 bg-slate-900/50 border border-slate-800 rounded text-xs font-mono text-slate-300 min-h-[60px]">
          {masked.maskedText}
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Task for AI
        </label>
        <input
          type="text"
          value={task}
          onChange={(e) => setTask(e.target.value)}
          className="w-full p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
        />
      </div>

      <button
        type="button"
        className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-medium rounded text-xs transition"
      >
        Send to Airlock
      </button>

      <div className="p-3 bg-slate-900 border border-slate-800 rounded space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">Result</span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
            🔒 On-device (Mock)
          </span>
        </div>
        <p className="text-xs text-slate-300">
          Masked payload ready. Waiting for user action.
        </p>
      </div>
    </div>
  );
}
