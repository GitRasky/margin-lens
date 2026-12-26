import {
  BarChart3,
  Minimize2,
  Maximize2,
  PanelLeftOpen,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiAnalysisModal } from './components/AiAnalysisModal';
import { AutoUpdateModal } from './components/AutoUpdateModal';
import { BookmarkletModal } from './components/BookmarkletModal';
import { CloudSyncModal } from './components/CloudSyncModal';
import { CompactSummaryStrip } from './components/CompactSummaryStrip';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { EmptyState } from './components/EmptyState';
import { FloatingStockBar } from './components/FloatingStockBar';
import { Header } from './components/Header';
import { KpiCards } from './components/KpiCards';
import { MainPriceChart } from './components/MainPriceChart';
import { MarginTable } from './components/MarginTable';
import { PasteImportModal } from './components/PasteImportModal';
import { PeriodFilter } from './components/PeriodFilter';
import { SavedStocksBar } from './components/SavedStocksBar';
import { ScreenerView } from './components/ScreenerView';
import { SecondaryCharts } from './components/SecondaryCharts';
import { StockManagerModal } from './components/StockManagerModal';
import { StockSidebar } from './components/StockSidebar';
import { ToastContainer } from './components/Toast';
import { createSampleSoftBankImport } from './data/sampleData';
import type {
  AppStorage,
  CloudSyncConfig,
  ParsedImportResult,
  PeriodOption,
  ScheduledUpdateSummary,
  ScreenerFilter,
  ScreenerSortKey,
  StockSortOption,
  SyncStatus,
  ToastMessage,
} from './types/margin';
import {
  calculateKpiSummary,
  calculateMarginRecords,
  filterByPeriod,
} from './utils/calculator';
import { deleteRemoteStocks, syncWithRemoteDetailed } from './utils/cloudSync';
import { downloadCsv } from './utils/csvExport';
import { generateDiagnosis } from './utils/diagnosis';
import {
  getAdjacentStockCode,
  resolveNavigationStocks,
  type ScreenerPatrolContext,
} from './utils/navigation';
import {
  MarginParseError,
  parseHashImport,
  parseHashSyncConfig,
} from './utils/parser';
import {
  buildScreenerRows,
  createDefaultScreenerFilter,
} from './utils/screener';
import { sortStocks } from './utils/stockList';
import {
  clearSyncConfig,
  deleteStocks,
  loadActiveCode,
  loadChartFocusMode,
  loadPcSidebarOpen,
  loadSortOption,
  loadStorage,
  loadSyncConfig,
  mergeAppStorages,
  saveActiveCode,
  saveChartFocusMode,
  savePcSidebarOpen,
  saveSortOption,
  saveStorage,
  saveSyncConfig,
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
  const [viewMode, setViewMode] = useState<'detail' | 'screener'>('detail');
  const [sortBy, setSortBy] = useState<StockSortOption>(() => loadSortOption());
  const [chartFocusMode, setChartFocusMode] = useState<boolean>(() =>
    loadChartFocusMode()
  );
  const [isPcSidebarOpen, setIsPcSidebarOpen] = useState<boolean>(() =>
    loadPcSidebarOpen()
  );
  const [screenerPatrol, setScreenerPatrol] =
    useState<ScreenerPatrolContext | null>(null);
  const [screenerFilter, setScreenerFilter] = useState<ScreenerFilter>(() =>
    createDefaultScreenerFilter()
  );
  const [activeScreenerPresetId, setActiveScreenerPresetId] = useState<
    string | null
  >(null);
  const [screenerSortKey, setScreenerSortKey] =
    useState<ScreenerSortKey>('ratio');
  const [screenerSortDir, setScreenerSortDir] = useState<'asc' | 'desc'>('asc');
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteModalMode, setPasteModalMode] = useState<'current' | 'new'>('current');
  const [isBookmarkletModalOpen, setIsBookmarkletModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isStockManagerOpen, setIsStockManagerOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isAutoUpdateOpen, setIsAutoUpdateOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [syncConfig, setSyncConfig] = useState<CloudSyncConfig | null>(() =>
    loadSyncConfig()
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastScheduledUpdate, setLastScheduledUpdate] =
    useState<ScheduledUpdateSummary | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // 最新状態と排他フラグの Ref（イベントリスナーや非同期同期での参照用）
  const storageRef = useRef<AppStorage>(storage);
  const storageSnapshotRef = useRef<string>(JSON.stringify(storage));
  const syncConfigRef = useRef<CloudSyncConfig | null>(syncConfig);
  const isSyncingRef = useRef<boolean>(false);

  useEffect(() => {
    storageRef.current = storage;
    storageSnapshotRef.current = JSON.stringify(storage);
  }, [storage]);

  useEffect(() => {
    syncConfigRef.current = syncConfig;
  }, [syncConfig]);

  useEffect(() => {
    saveActiveCode(activeCode);
  }, [activeCode]);

  const handleSelectStock = useCallback((code: string) => {
    setActiveCode(code);
    saveActiveCode(code);
    setViewMode('detail');
  }, []);

  /**
   * 巡回バー・PCサイドバーからの銘柄切替（グラフのスクロール位置を保持）
   */
  const handlePatrolSelectStock = useCallback((code: string) => {
    setActiveCode(code);
    saveActiveCode(code);
  }, []);

  const handleSelectStockFromScreener = useCallback(
    (code: string, patrolContext?: ScreenerPatrolContext | null) => {
      setScreenerPatrol(patrolContext ?? null);
      setActiveCode(code);
      saveActiveCode(code);
      setViewMode('detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleToggleChartFocusMode = useCallback(() => {
    setChartFocusMode((prev) => {
      const next = !prev;
      saveChartFocusMode(next);
      return next;
    });
  }, []);

  const handleSetChartFocusMode = useCallback((enabled: boolean) => {
    setChartFocusMode(enabled);
    saveChartFocusMode(enabled);
  }, []);

  const handleTogglePcSidebar = useCallback(() => {
    setIsPcSidebarOpen((prev) => {
      const next = !prev;
      savePcSidebarOpen(next);
      return next;
    });
  }, []);

  const handleClearScreenerPatrol = useCallback(() => {
    setScreenerPatrol(null);
  }, []);

  const handleChangeSort = useCallback((nextSort: StockSortOption) => {
    setSortBy(nextSort);
    saveSortOption(nextSort);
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

  /**
   * Google ドライブ（GAS）と双方向マージ同期を行う
   */
  const performCloudSync = useCallback(
    async (
      config: CloudSyncConfig,
      baseStorage?: AppStorage,
      options: { showSuccessToast?: boolean; showErrorToast?: boolean } = {}
    ) => {
      if (isSyncingRef.current) {
        return;
      }
      isSyncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const targetLocal = baseStorage ?? storageRef.current;
        const { storage: remoteMerged, lastScheduledUpdate: remoteScheduleInfo } =
          await syncWithRemoteDetailed(config, targetLocal);
        // 通信中にローカル側へ取り込まれたデータも取りこぼさないよう再マージ
        const finalMerged = mergeAppStorages(storageRef.current, remoteMerged);
        saveStorage(finalMerged);
        storageRef.current = finalMerged;
        storageSnapshotRef.current = JSON.stringify(finalMerged);
        setStorage(finalMerged);
        if (remoteScheduleInfo) {
          setLastScheduledUpdate(remoteScheduleInfo);
        }
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());

        if (options.showSuccessToast) {
          addToast(
            'success',
            `Google ドライブと同期しました（全${Object.keys(finalMerged).length}銘柄）`
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Google ドライブとの同期に失敗しました。';
        setSyncStatus('error');
        setSyncError(msg);
        if (options.showErrorToast) {
          addToast('error', `同期エラー: ${msg}`);
        }
      } finally {
        isSyncingRef.current = false;
      }
    },
    [addToast]
  );

  const handleImportSuccess = useCallback(
    (parsed: ParsedImportResult) => {
      const { storage: nextStorage, result } = upsertStockRecords(
        storageRef.current,
        parsed
      );
      storageRef.current = nextStorage;
      storageSnapshotRef.current = JSON.stringify(nextStorage);
      setStorage(nextStorage);
      setActiveCode(parsed.code);
      setViewMode('detail');

      addToast(
        'success',
        `(${result.store.code}) ${result.store.name} のデータ${result.totalImported}件を取り込みました（新規${result.addedCount}件・更新${result.updatedCount}件）`
      );

      const cfg = syncConfigRef.current;
      if (cfg?.autoSync) {
        void performCloudSync(cfg, nextStorage);
      }
    },
    [addToast, performCloudSync]
  );

  // URLハッシュ（#import=... / #sync=...）からの自動取り込み・同期設定処理
  const processHash = useCallback(() => {
    const hash = window.location.hash;
    if (!hash) {
      return false;
    }

    if (hash.startsWith('#sync=')) {
      try {
        const parsedSync = parseHashSyncConfig(hash);
        if (parsedSync) {
          const nextConfig: CloudSyncConfig = {
            gasUrl: parsedSync.gasUrl,
            token: parsedSync.token,
            autoSync: true,
          };
          saveSyncConfig(nextConfig);
          syncConfigRef.current = nextConfig;
          setSyncConfig(nextConfig);
          void performCloudSync(nextConfig, storageRef.current, {
            showSuccessToast: true,
            showErrorToast: true,
          });
        }
      } catch (err) {
        const msg =
          err instanceof MarginParseError || err instanceof Error
            ? err.message
            : '同期設定リンクの読み込みに失敗しました。';
        addToast('error', msg);
      } finally {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      }
      return true;
    }

    if (hash.startsWith('#import=')) {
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
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      }
      return true;
    }

    return false;
  }, [addToast, handleImportSuccess, performCloudSync]);

  useEffect(() => {
    const handledSyncHash = processHash();

    // 初回起動時に #sync= 処理をしておらず、自動同期が有効なら同期を実行
    if (!handledSyncHash && syncConfigRef.current?.autoSync) {
      void performCloudSync(syncConfigRef.current, storageRef.current);
    }

    const handleHashChange = () => {
      processHash();
    };

    const syncFromLocalStorage = () => {
      const latest = loadStorage();
      const serialized = JSON.stringify(latest);
      if (serialized !== storageSnapshotRef.current) {
        storageRef.current = latest;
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
        const cfg = syncConfigRef.current;
        if (cfg?.autoSync) {
          void performCloudSync(cfg);
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('storage', handleStorageEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('storage', handleStorageEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [processHash, performCloudSync]);

  const stockList = useMemo(
    () => sortStocks(Object.values(storage), sortBy),
    [storage, sortBy]
  );

  const screenerRows = useMemo(() => buildScreenerRows(storage), [storage]);

  const screenerRowMap = useMemo(
    () => new Map(screenerRows.map((row) => [row.code, row])),
    [screenerRows]
  );

  const navList = useMemo(
    () => resolveNavigationStocks(stockList, screenerPatrol),
    [stockList, screenerPatrol]
  );

  const activeStock = useMemo(() => {
    if (activeCode && storage[activeCode]) {
      return storage[activeCode];
    }
    return stockList[0] ?? null;
  }, [activeCode, storage, stockList]);

  const handleSelectAdjacent = useCallback(
    (direction: 'prev' | 'next') => {
      const nextCode = getAdjacentStockCode(
        navList.stocks,
        activeStock?.code ?? '',
        direction
      );
      if (nextCode) {
        handlePatrolSelectStock(nextCode);
      }
    },
    [navList.stocks, activeStock?.code, handlePatrolSelectStock]
  );

  const isAnyModalOpen =
    isPasteModalOpen ||
    isBookmarkletModalOpen ||
    isSyncModalOpen ||
    isStockManagerOpen ||
    isAiModalOpen ||
    isAutoUpdateOpen;

  // PC向けキーボードショートカット（← / → で銘柄巡回）
  useEffect(() => {
    if (viewMode !== 'detail' || isAnyModalOpen || navList.stocks.length <= 1) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSelectAdjacent('prev');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSelectAdjacent('next');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, isAnyModalOpen, navList.stocks.length, handleSelectAdjacent]);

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

  const handleDeleteStocks = (codes: string[]) => {
    const uniqueCodes = Array.from(new Set(codes)).filter(
      (c) => Boolean(storageRef.current[c])
    );
    if (uniqueCodes.length === 0) return;

    const deletedLabels = uniqueCodes.map((c) => {
      const s = storageRef.current[c];
      return `(${s.code}) ${s.name}`;
    });

    const nextStorage = deleteStocks(storageRef.current, uniqueCodes);
    storageRef.current = nextStorage;
    storageSnapshotRef.current = JSON.stringify(nextStorage);
    setStorage(nextStorage);

    if (!nextStorage[activeCode]) {
      const nextSorted = sortStocks(Object.values(nextStorage), sortBy);
      setActiveCode(nextSorted[0]?.code ?? '');
    }

    if (uniqueCodes.length === 1) {
      addToast('info', `${deletedLabels[0]} のデータを削除しました。`);
    } else {
      addToast('info', `${uniqueCodes.length}銘柄のデータを削除しました。`);
    }

    const cfg = syncConfigRef.current;
    if (cfg?.autoSync) {
      setSyncStatus('syncing');
      void deleteRemoteStocks(cfg, uniqueCodes)
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        })
        .catch((err) => {
          const msg =
            err instanceof Error
              ? err.message
              : 'Google ドライブ側の削除同期に失敗しました。';
          setSyncStatus('error');
          setSyncError(msg);
          addToast('error', `ドライブ削除同期エラー: ${msg}`);
        });
    }
  };

  const handleDeleteStock = (code: string) => {
    handleDeleteStocks([code]);
  };

  const handleSaveAndSyncConfig = async (nextConfig: CloudSyncConfig) => {
    saveSyncConfig(nextConfig);
    syncConfigRef.current = nextConfig;
    setSyncConfig(nextConfig);
    await performCloudSync(nextConfig, storageRef.current, {
      showSuccessToast: true,
      showErrorToast: true,
    });
  };

  const handleDisconnectSync = () => {
    clearSyncConfig();
    syncConfigRef.current = null;
    setSyncConfig(null);
    setSyncStatus('idle');
    setSyncError(null);
    addToast('info', 'Google ドライブとの自動同期を解除しました（ローカルデータは保持されます）。');
  };

  const handleManualSync = () => {
    if (!syncConfigRef.current) {
      setIsSyncModalOpen(true);
      return;
    }
    void performCloudSync(syncConfigRef.current, storageRef.current, {
      showSuccessToast: true,
      showErrorToast: true,
    });
  };

  const handleLoadSample = () => {
    const sample = createSampleSoftBankImport();
    handleImportSuccess(sample);
  };

  const handleStockAutoUpdated = useCallback((updatedStore: typeof storage[string]) => {
    const nextStorage: AppStorage = {
      ...storageRef.current,
      [updatedStore.code]: updatedStore,
    };
    saveStorage(nextStorage);
    storageRef.current = nextStorage;
    storageSnapshotRef.current = JSON.stringify(nextStorage);
    setStorage(nextStorage);
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const handleExportCsv = () => {
    if (!activeStock || allCalculatedRecords.length === 0) return;
    downloadCsv(activeStock.code, allCalculatedRecords);
    addToast('info', `${activeStock.code} の日次信用残CSVを出力しました。`);
  };

  const latestFilteredRecord =
    filteredRecords.length > 0 ? filteredRecords[filteredRecords.length - 1] : null;

  const latestDiagnosis = useMemo(
    () => (latestFilteredRecord ? generateDiagnosis(latestFilteredRecord) : null),
    [latestFilteredRecord]
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-950 text-slate-100">
      <Header
        stocks={stockList}
        activeStock={activeStock}
        activeDateRange={activeDateRange}
        syncConfig={syncConfig}
        syncStatus={syncStatus}
        onSelectStock={handleSelectStock}
        onDeleteStock={handleDeleteStock}
        onOpenPasteModal={() => openPasteModal('current')}
        onOpenAiAnalysis={() => setIsAiModalOpen(true)}
        onOpenBookmarklet={() => setIsBookmarkletModalOpen(true)}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onManualSync={handleManualSync}
        onExportCsv={handleExportCsv}
      />

      <main
        className={`mx-auto space-y-6 px-4 py-6 sm:px-6 ${
          viewMode === 'detail' && activeStock && allCalculatedRecords.length > 0
            ? isPcSidebarOpen
              ? 'max-w-[1440px] pb-28'
              : 'max-w-7xl pb-28'
            : 'max-w-7xl'
        }`}
      >
        {!activeStock || allCalculatedRecords.length === 0 ? (
          <EmptyState
            onOpenPasteModal={() => openPasteModal('new')}
            onLoadSample={handleLoadSample}
          />
        ) : (
          <>
            {/* モード切替セグメントタブ（個別分析 / 全銘柄スクリーナー）＋表示オプション */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="tablist"
                aria-label="表示モード切替"
                className="inline-flex w-full rounded-xl border border-slate-800 bg-slate-900 p-1 shadow-sm sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'detail'}
                  onClick={() => setViewMode('detail')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-initial ${
                    viewMode === 'detail'
                      ? 'bg-sky-500/20 text-sky-300 shadow-inner ring-1 ring-sky-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  個別分析
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'screener'}
                  onClick={() => setViewMode('screener')}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition sm:flex-initial ${
                    viewMode === 'screener'
                      ? 'bg-sky-500/20 text-sky-300 shadow-inner ring-1 ring-sky-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  全銘柄スクリーナー（{screenerRows.length}銘柄）
                </button>
              </div>

              {viewMode === 'detail' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleChartFocusMode}
                    aria-pressed={chartFocusMode}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                      chartFocusMode
                        ? 'border-sky-500/60 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    {chartFocusMode ? (
                      <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
                    ) : (
                      <Minimize2 className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    グラフ優先モード：{chartFocusMode ? 'ON' : 'OFF'}
                  </button>

                  {!isPcSidebarOpen && (
                    <button
                      type="button"
                      onClick={handleTogglePcSidebar}
                      className="hidden h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-slate-100 lg:inline-flex"
                    >
                      <PanelLeftOpen className="h-3.5 w-3.5 text-sky-400" />
                      銘柄サイドバーを開く
                    </button>
                  )}
                </div>
              )}
            </div>

            {viewMode === 'screener' ? (
              <ScreenerView
                allRows={screenerRows}
                filter={screenerFilter}
                onChangeFilter={setScreenerFilter}
                activePresetId={activeScreenerPresetId}
                onChangeActivePresetId={setActiveScreenerPresetId}
                sortKey={screenerSortKey}
                onChangeSortKey={setScreenerSortKey}
                sortDir={screenerSortDir}
                onChangeSortDir={setScreenerSortDir}
                onSelectStock={handleSelectStockFromScreener}
                onOpenAutoUpdate={() => setIsAutoUpdateOpen(true)}
              />
            ) : (
              <div className="flex items-start gap-5">
                {isPcSidebarOpen && (
                  <StockSidebar
                    stocks={navList.stocks}
                    activeCode={activeStock.code}
                    screenerRowMap={screenerRowMap}
                    sortBy={sortBy}
                    isScreenerMode={navList.isScreenerMode}
                    patrolLabel={navList.label}
                    onChangeSort={handleChangeSort}
                    onSelectStock={handlePatrolSelectStock}
                    onClearScreenerPatrol={handleClearScreenerPatrol}
                    onOpenManager={() => setIsStockManagerOpen(true)}
                    onOpenAutoUpdate={() => setIsAutoUpdateOpen(true)}
                    onCollapse={handleTogglePcSidebar}
                  />
                )}

                <div className="min-w-0 flex-1 space-y-6">
                  {chartFocusMode ? (
                    <CompactSummaryStrip
                      stock={activeStock}
                      kpi={kpiSummary}
                      diagnosis={latestDiagnosis}
                      onExpandDetails={() => handleSetChartFocusMode(false)}
                      onOpenAiAnalysis={() => setIsAiModalOpen(true)}
                      onOpenAutoUpdate={() => setIsAutoUpdateOpen(true)}
                    />
                  ) : (
                    <SavedStocksBar
                      stocks={stockList}
                      activeCode={activeStock.code}
                      sortBy={sortBy}
                      onChangeSort={handleChangeSort}
                      onSelectStock={handleSelectStock}
                      onOpenManager={() => setIsStockManagerOpen(true)}
                      onOpenAutoUpdate={() => setIsAutoUpdateOpen(true)}
                      onAddNewStock={() => openPasteModal('new')}
                    />
                  )}

                  <PeriodFilter
                    value={period}
                    onChange={setPeriod}
                    totalCount={allCalculatedRecords.length}
                    visibleCount={filteredRecords.length}
                  />

                  {!chartFocusMode && (
                    <>
                      {kpiSummary && <KpiCards kpi={kpiSummary} />}

                      {latestFilteredRecord && (
                        <DiagnosisPanel
                          latestRecord={latestFilteredRecord}
                          onOpenAiAnalysis={() => setIsAiModalOpen(true)}
                        />
                      )}
                    </>
                  )}

                  <MainPriceChart records={filteredRecords} />

                  <SecondaryCharts records={filteredRecords} />

                  <MarginTable records={filteredRecords} />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {viewMode === 'detail' && activeStock && allCalculatedRecords.length > 0 && (
        <FloatingStockBar
          stocks={navList.stocks}
          activeStock={activeStock}
          screenerRowMap={screenerRowMap}
          isScreenerMode={navList.isScreenerMode}
          patrolLabel={navList.label}
          onSelectStock={handlePatrolSelectStock}
          onPrev={() => handleSelectAdjacent('prev')}
          onNext={() => handleSelectAdjacent('next')}
          onClearScreenerPatrol={handleClearScreenerPatrol}
          onReturnToScreener={() => setViewMode('screener')}
        />
      )}

      <PasteImportModal
        isOpen={isPasteModalOpen}
        defaultCode={pasteModalMode === 'new' ? '' : (activeStock?.code ?? '')}
        defaultName={pasteModalMode === 'new' ? '' : (activeStock?.name ?? '')}
        onClose={() => setIsPasteModalOpen(false)}
        onImport={handleImportSuccess}
      />

      <BookmarkletModal
        isOpen={isBookmarkletModalOpen}
        syncConfig={syncConfig}
        onClose={() => setIsBookmarkletModalOpen(false)}
      />

      <CloudSyncModal
        isOpen={isSyncModalOpen}
        config={syncConfig}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onClose={() => setIsSyncModalOpen(false)}
        onSaveAndSync={handleSaveAndSyncConfig}
        onDisconnect={handleDisconnectSync}
      />

      <StockManagerModal
        isOpen={isStockManagerOpen}
        stocks={stockList}
        activeCode={activeStock?.code ?? ''}
        sortBy={sortBy}
        syncConfig={syncConfig}
        onChangeSort={handleChangeSort}
        onSelectStock={handleSelectStock}
        onDeleteStocks={handleDeleteStocks}
        onClose={() => setIsStockManagerOpen(false)}
      />

      <AiAnalysisModal
        isOpen={isAiModalOpen}
        stock={activeStock}
        records={filteredRecords}
        kpi={kpiSummary}
        diagnosis={latestDiagnosis}
        syncConfig={syncConfig}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onClose={() => setIsAiModalOpen(false)}
      />

      <AutoUpdateModal
        isOpen={isAutoUpdateOpen}
        stocks={stockList}
        syncConfig={syncConfig}
        lastScheduledUpdate={lastScheduledUpdate}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onStockUpdated={handleStockAutoUpdated}
        onClose={() => setIsAutoUpdateOpen(false)}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        offsetBottom={
          viewMode === 'detail' && Boolean(activeStock) && allCalculatedRecords.length > 0
        }
      />
    </div>
  );
}

export default App;
