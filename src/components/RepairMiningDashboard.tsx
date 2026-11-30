import React, { useMemo, useState } from 'react';
import { Activity, Archive, CheckCircle2, FileCode2, FileImage, FileText, HardDrive, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';

type IntakeRecord = {
  name: string; size: number; type: string; sha256: string;
  route: 'SOURCE' | 'VISUAL' | 'DOCUMENT' | 'ARCHIVE' | 'OTHER';
  status: 'HASHED' | 'AWAITING_EXTRACTOR' | 'OVERSIZE' | 'ERROR';
};
interface RepairMiningDashboardProps { isOpen: boolean; onClose: () => void; }
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const classify = (name: string): IntakeRecord['route'] => {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (['py','pyi','js','mjs','cjs','ts','tsx','jsx','rs','go','java','kt','swift','c','h','cpp','cs','rb','php','sql','sh','bash','ps1','css','scss'].includes(ext)) return 'SOURCE';
  if (['png','jpg','jpeg','webp','gif','bmp','tif','tiff'].includes(ext)) return 'VISUAL';
  if (['pdf','md','txt','doc','docx','rtf','odt','html','xml','epub'].includes(ext)) return 'DOCUMENT';
  if (['zip','7z','tar','gz','tgz'].includes(ext)) return 'ARCHIVE';
  return 'OTHER';
};
async function hashFile(file: File): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto unavailable; use HTTPS or localhost.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
export const RepairMiningDashboard: React.FC<RepairMiningDashboardProps> = ({ isOpen, onClose }) => {
  const [records, setRecords] = useState<IntakeRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Local intake ready. No files leave this browser.');
  const counts = useMemo(() => ({
    total: records.length,
    source: records.filter(r => r.route === 'SOURCE').length,
    visual: records.filter(r => r.route === 'VISUAL').length,
    documents: records.filter(r => r.route === 'DOCUMENT').length,
    duplicates: records.length - new Set(records.filter(r => r.sha256).map(r => r.sha256)).size,
  }), [records]);
  const addFiles = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    setBusy(true); setMessage('Hashing exact file bytes locally…');
    const next: IntakeRecord[] = [];
    for (const file of Array.from(files)) {
      const route = classify(file.name);
      if (file.size > MAX_FILE_BYTES) {
        next.push({ name: file.name, size: file.size, type: file.type, sha256: '', route, status: 'OVERSIZE' });
        continue;
      }
      try {
        const digest = await hashFile(file);
        next.push({ name: file.name, size: file.size, type: file.type || 'application/octet-stream', sha256: digest, route,
          status: route === 'VISUAL' || route === 'DOCUMENT' || route === 'ARCHIVE' ? 'AWAITING_EXTRACTOR' : 'HASHED' });
      } catch {
        next.push({ name: file.name, size: file.size, type: file.type, sha256: '', route, status: 'ERROR' });
      }
    }
    setRecords(current => [...current, ...next]);
    setMessage(next.length + ' file(s) inspected locally. Source bytes were not uploaded or modified.');
    setBusy(false);
  };
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
      <section role="dialog" aria-modal="true" aria-labelledby="repair-mining-title" className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-400/40 bg-[#07111d] text-slate-100 shadow-[0_0_55px_rgba(0,242,255,0.15)]">
        <header className="flex items-center justify-between border-b border-cyan-400/20 bg-slate-950/80 px-4 py-3">
          <div><p className="text-[10px] tracking-[0.24em] text-cyan-300">GAIA · GOLDEN ATLAS ORACLE</p>
            <h2 id="repair-mining-title" className="text-lg font-bold">Repair & Mining Control</h2>
            <p className="text-xs text-slate-400">Local archive intake · integrity check stub · governed repair queue</p></div>
          <button onClick={onClose} aria-label="Close repair and mining dashboard" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><X size={20} /></button>
        </header>
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 p-3 md:grid-cols-5">
          {([['FILES', counts.total], ['SOURCE', counts.source], ['VISUAL', counts.visual], ['DOCUMENTS', counts.documents], ['DUPLICATE HASHES', counts.duplicates]] as [string, number][]).map(([label, value]) => (
            <div key={label} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><div className="text-[10px] tracking-wider text-slate-500">{label}</div><div className="mt-1 text-xl font-semibold text-cyan-200">{value}</div></div>
          ))}
        </div>
        <div className="grid gap-3 overflow-y-auto p-3 lg:grid-cols-[1.25fr_0.75fr]">
          <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
            <div className="mb-3 flex items-center gap-2"><HardDrive size={16} className="text-cyan-300" /><h3 className="text-sm font-semibold">01 · Archive intake & integrity</h3></div>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-cyan-500/40 bg-cyan-950/20 px-4 py-7 text-center hover:bg-cyan-950/40">
              <Archive size={24} className="mb-2 text-cyan-300" /><span className="text-sm font-semibold">Select archive files</span>
              <span className="mt-1 text-xs text-slate-400">Files are hashed locally · 20 MiB per-file intake cap</span>
              <input className="sr-only" type="file" multiple onChange={event => { void addFiles(event.target.files); event.currentTarget.value = ''; }} />
            </label>
            <div role="status" className="mt-3 text-xs text-slate-300">{busy ? 'PROCESSING · ' : 'STATUS · '}{message}</div>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {records.map((record, index) => <div key={index} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                <div className="flex items-center gap-2"><FileCode2 size={15} className="text-emerald-300" /><span className="min-w-0 flex-1 truncate text-xs">{record.name}</span><span className="text-[10px] text-slate-500">{(record.size / 1024).toFixed(1)} KiB</span><span className="text-[9px] text-cyan-300">{record.status}</span></div>
                {record.sha256 && <div className="mt-1 break-all font-mono text-[9px] text-slate-500">SHA-256 · {record.sha256}</div>}
              </div>)}
              {!records.length && <p className="py-4 text-center text-xs text-slate-500">No files selected yet.</p>}
            </div>
          </section>
          <div className="space-y-3">
            <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3"><div className="mb-3 flex items-center gap-2"><Activity size={16} className="text-cyan-300" /><h3 className="text-sm font-semibold">02 · Mining & parser handoff</h3></div>
              <StatusRow label="Tree-sitter snapshot adapter" value="INTEGRATED · SUPERVISED WORKER REQUIRED" />
              <StatusRow label="Snapshot / receipt commitments" value="READY FOR VALIDATION" />
              <StatusRow label="Native Tree-sitter runtime" value="NOT CONNECTED" />
              <StatusRow label="OCR / PDF / WebP extraction" value="EXTRACTOR REQUIRED" />
              <StatusRow label="Static analysis / dependency audit" value="NOT CONNECTED" />
            </section>
            <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3"><div className="mb-3 flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-300" /><h3 className="text-sm font-semibold">03 · Repair governance</h3></div>
              <StatusRow label="Integrity check stub" value="LOCAL SHA-256 AVAILABLE" />
              <StatusRow label="Repair proposals" value="PENDING REVIEW" />
              <StatusRow label="Original archive mutation" value="DISABLED" />
              <StatusRow label="Apply patch" value="APPROVAL + PASSING TESTS REQUIRED" />
              <StatusRow label="Append-only receipt ledger" value="BACKEND CONNECTION REQUIRED" />
            </section>
            <section className="rounded-xl border border-amber-500/20 bg-amber-950/10 p-3"><div className="flex items-center gap-2 text-amber-200"><Lock size={15} /><h3 className="text-xs font-semibold">SAFE / HALF-CHOKE</h3></div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">This dashboard currently performs local file classification and exact-byte SHA-256 intake only. It does not claim OCR, parsing, code repair, remote mining, or ledger writes until those services are connected.</p>
              <button disabled={busy || !records.length} onClick={() => setMessage('Re-select files to re-hash them. Backend ledger verification is not connected in this UI build.')} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"><RefreshCw size={14} /> INTAKE STATUS</button>
            </section>
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-slate-800 px-4 py-2 text-[10px] text-slate-500"><span>Originals preserved · No code execution · No credentials collected</span><span className="flex items-center gap-1"><CheckCircle2 size={12} /> SAFE INTAKE</span></footer>
      </section>
    </div>
  );
};
const StatusRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex flex-col gap-1 border-b border-slate-800/70 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between"><span className="text-xs text-slate-400">{label}</span><span className="text-[9px] font-semibold tracking-wide text-cyan-200">{value}</span></div>
);
export default RepairMiningDashboard;
