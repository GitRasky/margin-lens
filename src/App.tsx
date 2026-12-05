import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkletModal } from './components/BookmarkletModal';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { EmptyState } from './components/EmptyState';
import { Header } from './components/Header';
import { KpiCards } from './components/KpiCards';
import { MainPriceChart } from './components/MainPriceChart';
import { MarginTable } from './components/MarginTable';
import { PasteImportModal } from './components/PasteImportModal';
import { PeriodFilter } from './components/PeriodFilter';
import { SavedStocksBar } from './components/SavedStocksBar';
import { SecondaryCharts } from './components/SecondaryCharts';
import { ToastContainer } from './components/Toast';
import { createSampleSoftBankImport } from './data/sampleData';
import type {
  AppStorage,
  ParsedImportResult,
  PeriodOption,
  ToastMessage,
} from './types/margin';
import {
  calculateKpiSummary,
  calculateMarginRecords,
  filterByPeriod,
} from './utils/calculator';
import { downloadCsv } from './utils/csvExport';
import { MarginParseError, parseHashImport } from './utils/parser';
import {
  deleteStock,
  loadActiveCode,
  loadStorage,
  saveActiveCode,
  STORAGE_KEY,
  upsertStockRecords,
} from './utils/storage';

export function App() {
  const [storage, setStorage] = useState<AppStorage>(() => loadStorage());
  const [activeCode, setActiveCode] = useState<string>(() => {
    const initial = loadStorage();
    const saved = loadActiveCode();
    if (saved && initial[saved]) {
      return saved;
    }
    const keys = Object.keys(initial).sort();
    return keys[0] ?? '';
  });
  const [period, setPeriod] = useState<PeriodOption>('30d');
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteModalMode, setPasteModalMode] = useState<'current' | 'new'>('current');
  const [isBookmarkletModalOpen, setIsBookmarkletModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // 最新の storage 参照を保持し、タブ復帰時の不要な再レンダリングを防ぐ
  const storageSnapshotRef = useRef<string>(JSON.stringify(storage));
  useEffect(() => {
    storageSnapshotRef.current = JSON.stringify(storage);
  }, [storage]);

  useEffect(() => {
    saveActiveCode(activeCode);
  }, [activeCode]);

  const handleSelectStock = useCallback((code: string) => {
    setActiveCode(code);
    saveActiveCode(code);
  }, []);

  const openPasteModal = useCallback((mode: 'current' | 'new') => {
    setPasteModalMode(mode);
    setIsPasteModalOpen(true);
  }, []);

  const addToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleImportSuccess = useCallback(
    (parsed: ParsedImportResult) => {
      setStorage((prevStorage) => {
        const { storage: nextStorage, result } = upsertStockRecords(prevStorage, parsed);
        addToast(
          'success',
          `(${result.store.code}) ${result.store.name} のデータ${result.totalImported}件を取り込みました（新規${result.addedCount}件・更新${result.updatedCount}件）`
        );
        return nextStorage;
      });
      setActiveCode(parsed.code);
    },
    [addToast]
  );

  // URLハッシュ（#import=...）からの自動取り込み処理
  const processHashImport = useCallback(() => {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#import=')) {
      return;
    }

    try {
      const parsed = parseHashImport(hash);
      if (parsed) {
        handleImportSuccess(parsed);
      }
    } catch (err) {
      const msg =
        err instanceof MarginParseError || err instanceof Error
          ? err.message
          : 'URLハッシュからのデータ取り込みに失敗しました。';
      addToast('error', msg);
    } finally {
      // リロード時の二重取り込み防止のためURLハッシュをクリア
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [addToast, handleImportSuccess]);

  useEffect(() => {
    processHashImport();
    window.addEventListener('hashchange', processHashImport);

    const syncFromLocalStorage = () => {
      const latest = loadStorage();
      const serialized = JSON.stringify(latest);
      if (serialized !== storageSnapshotRef.current) {
        storageSnapshotRef.current = serialized;
        setStorage(latest);
      }
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_KEY) {
        syncFromLocalStorage();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncFromLocalStorage();
      }
    };

    window.addEventListener('storage', handleStorageEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('hashchange', processHashImport);
      window.removeEventListener('storage', handleStorageEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [processHashImport]);

  const stockList = useMemo(
    () =>
      Object.values(storage).sort((a, b) => a.code.localeCompare(b.code)),
    [storage]
  );

  const activeStock = useMemo(() => {
    if (activeCode && storage[activeCode]) {
      return storage[activeCode];
    }
    return stockList[0] ?? null;
  }, [activeCode, storage, stockList]);

  const allCalculatedRecords = useMemo(() => {
    if (!activeStock) return [];
    return calculateMarginRecords(Object.values(activeStock.records));
  }, [activeStock]);

  const filteredRecords = useMemo(
    () => filterByPeriod(allCalculatedRecords, period),
    [allCalculatedRecords, period]
  );

  const kpiSummary = useMemo(
    () => calculateKpiSummary(filteredRecords),
    [filteredRecords]
  );

  const activeDateRange = useMemo(() => {
    if (allCalculatedRecords.length === 0) return null;
    return {
      start: allCalculatedRecords[0].date,
      end: allCalculatedRecords[allCalculatedRecords.length - 1].date,
      count: allCalculatedRecords.length,
    };
  }, [allCalculatedRecords]);

  const handleDeleteStock = (code: string) => {
    const target = storage[code];
    const nextStorage = deleteStock(storage, code);
    setStorage(nextStorage);
    const remainingKeys = Object.keys(nextStorage).sort();
    setActiveCode(remainingKeys[0] ?? '');
    if (target) {
      addToast('info', `(${target.code}) ${target.name} のデータを削除しました。`);
    }
  };

  const handleLoadSample = () => {
    const sample = createSampleSoftBankImport();
    handleImportSuccess(sample);
  };

  const handleExportCsv = () => {
    if (!activeStock || allCalculatedRecords.length === 0) return;
    downloadCsv(activeStock.code, allCalculatedRecords);
    addToast('info', `${activeStock.code} の日次信用残CSVを出力しました。`);
  };

  const latestFilteredRecord =
    filteredRecords.length > 0 ? filteredRecords[filteredRecords.length - 1] : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        stocks={stockList}
        activeStock={activeStock}
        activeDateRange={activeDateRange}
        onSelectStock={handleSelectStock}
        onDeleteStock={handleDeleteStock}
        onOpenPasteModal={() => openPasteModal('current')}
        onOpenBookmarklet={() => setIsBookmarkletModalOpen(true)}
        onExportCsv={handleExportCsv}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {!activeStock || allCalculatedRecords.length === 0 ? (
          <EmptyState
            onOpenPasteModal={() => openPasteModal('new')}
            onLoadSample={handleLoadSample}
          />
        ) : (
          <>
            <SavedStocksBar
              stocks={stockList}
              activeCode={activeStock.code}
              onSelectStock={handleSelectStock}
              onAddNewStock={() => openPasteModal('new')}
            />

            <PeriodFilter
              value={period}
              onChange={setPeriod}
              totalCount={allCalculatedRecords.length}
              visibleCount={filteredRecords.length}
            />

            {kpiSummary && <KpiCards kpi={kpiSummary} />}

            {latestFilteredRecord && (
              <DiagnosisPanel latestRecord={latestFilteredRecord} />
            )}

            <MainPriceChart records={filteredRecords} />

            <SecondaryCharts records={filteredRecords} />

            <MarginTable records={filteredRecords} />
          </>
        )}
      </main>

      <PasteImportModal
        isOpen={isPasteModalOpen}
        defaultCode={pasteModalMode === 'new' ? '' : (activeStock?.code ?? '')}
        defaultName={pasteModalMode === 'new' ? '' : (activeStock?.name ?? '')}
        onClose={() => setIsPasteModalOpen(false)}
        onImport={handleImportSuccess}
      />

      <BookmarkletModal
        isOpen={isBookmarkletModalOpen}
        onClose={() => setIsBookmarkletModalOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
