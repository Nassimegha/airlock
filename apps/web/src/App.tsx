import { Routes, Route, Link } from 'react-router-dom';
import { regexMask } from '@airlock/core';
import DebugPage from './pages/DebugPage';

export default function App() {
  const sample = regexMask('Airlock ready');

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <Link to="/" className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            Airlock
          </Link>
          <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
            Hybrid AI
          </span>
        </div>
        <nav className="flex space-x-6 text-sm text-slate-400">
          <Link to="/" className="hover:text-slate-200 transition">Landing</Link>
          <Link to="/app" className="hover:text-slate-200 transition">Workspace</Link>
          <Link to="/team" className="hover:text-slate-200 transition">Team</Link>
          <Link to="/audit" className="hover:text-slate-200 transition">Audit</Link>
          <Link to="/debug" className="hover:text-cyan-400 font-medium transition text-slate-300">/debug</Link>
        </nav>
      </header>

      <main className="flex-1 p-6">
        <Routes>
          <Route path="/" element={<div className="p-8 text-center text-slate-300">Airlock Landing Shell ({sample.originalText})</div>} />
          <Route path="/app" element={<div className="p-8 text-center text-slate-300">Workspace Shell</div>} />
          <Route path="/team" element={<div className="p-8 text-center text-slate-300">Team Policy Shell</div>} />
          <Route path="/audit" element={<div className="p-8 text-center text-slate-300">Audit Shell</div>} />
          <Route path="/debug" element={<DebugPage />} />
        </Routes>
      </main>
    </div>
  );
}
