import React, { useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  Calculator,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavPage } from '../types/rab';
import { downloadFile, formatDateTime, formatRupiah } from '../utils/format';

interface NavItem {
  id: NavPage;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Info', icon: LayoutDashboard },
  { id: 'database', label: 'Database Master', shortLabel: 'AHSP', icon: Database },
  { id: 'pdf-takeoff', label: 'PDF Takeoff', shortLabel: 'PDF', icon: FileText },
  { id: 'volume', label: 'Kalkulator Volume', shortLabel: 'Volume', icon: Calculator },
  { id: 'rab', label: 'Penyusunan RAB', shortLabel: 'RAB', icon: FileSpreadsheet },
  { id: 'materials', label: 'Rekap Bahan', shortLabel: 'Bahan', icon: Boxes },
  { id: 'scurve', label: 'Kurva-S', shortLabel: 'Kurva-S', icon: Activity },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activePage,
    setActivePage,
    activeIkk,
    rabTotals,
    outOfSyncCount,
    toast,
    exportProjectJson,
    importProjectJson,
    resetDemoData,
    showToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const json = exportProjectJson();
    const slug = state.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'proyek-rab';
    downloadFile(json, `${slug}.json`, 'application/json');
    showToast('File proyek JSON berhasil diunduh.', 'success');
  };

  const handleImportClick = () => fileInputRef.current?.click();

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importProjectJson(text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca file JSON.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  return (
    <div className="no-print flex h-screen w-full overflow-hidden bg-[#09090b] text-[#f4f4f5]">
      {/* Slim Left Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-800/80 bg-[#0d0d10]">
        <div className="flex h-14 items-center gap-2.5 border-b border-zinc-800/80 px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-700 bg-zinc-100 text-[11px] font-bold tracking-tight text-zinc-950">
            RA
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-zinc-100">
              RAB Otomatis
            </div>
            <div className="truncate text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              AHSP Cipta Karya
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const showSyncBadge = item.id === 'rab' && outOfSyncCount > 0;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-zinc-800/90 text-zinc-50'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${
                      active ? 'text-zinc-100' : 'text-zinc-500 group-hover:text-zinc-300'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {showSyncBadge && (
                  <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300">
                    {outOfSyncCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Summary & Storage Info */}
        <div className="border-t border-zinc-800/80 p-3 space-y-2.5">
          <div className="rounded-md border border-zinc-800 bg-zinc-900/60 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Grand Total RAB</span>
              <span className="tabular-nums text-zinc-400">IKK {activeIkk.ikk.toFixed(2)}</span>
            </div>
            <div className="mt-1 truncate text-sm font-semibold tabular-nums text-zinc-100">
              {formatRupiah(rabTotals.grandTotal)}
            </div>
            <div className="mt-1 text-[10px] text-zinc-500">
              Tersimpan otomatis: {formatDateTime(state.lastSavedAt)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              id="btn-export-json"
              onClick={handleExport}
              className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
            <button
              type="button"
              id="btn-import-json"
              onClick={handleImportClick}
              className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            id="btn-reset-demo"
            onClick={() => {
              if (window.confirm('Kembalikan seluruh data proyek ke template demo awal?')) {
                resetDemoData();
              }
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-900 hover:text-zinc-300"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Data Demo
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Slim Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-[#09090b]/90 px-6 backdrop-blur">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span className="truncate max-w-[260px]">{state.project.name}</span>
              <span>/</span>
              <span className="font-medium text-zinc-200">{currentNav?.label}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {outOfSyncCount > 0 && (
              <button
                type="button"
                onClick={() => setActivePage('rab')}
                className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {outOfSyncCount} volume RAB berubah
              </button>
            )}
            <div className="hidden items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/70 px-2.5 py-1 text-[11px] text-zinc-300 sm:flex">
              <span className="text-zinc-500">Wilayah:</span>
              <span className="font-medium text-zinc-100">{activeIkk.region}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-200">
                ×{activeIkk.ikk.toFixed(2)}
              </span>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto bg-[#09090b] px-6 py-5">
          {children}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-2xl ${
            toast.kind === 'success'
              ? 'border-zinc-700 bg-zinc-100 text-zinc-950'
              : toast.kind === 'error'
              ? 'border-red-500/40 bg-red-950 text-red-100'
              : toast.kind === 'warning'
              ? 'border-amber-500/40 bg-amber-950 text-amber-100'
              : 'border-zinc-700 bg-zinc-900 text-zinc-100'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
};
