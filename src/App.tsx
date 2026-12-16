import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChangeTicket, DashboardView } from './types/change';
import { SAMPLE_CHANGE_TICKETS } from './data/sampleChanges';
import { mapSysAidRecords } from './data/sysAidMapper';
import { Header } from './components/Header';
import { MetricCards } from './components/MetricCards';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ChangeCalendar } from './components/ChangeCalendar';
import { UpcomingChangesView } from './components/UpcomingChangesView';
import { OverdueChangesView } from './components/OverdueChangesView';
import { ChangeTableView } from './components/ChangeTableView';
import { ClosedChangesView } from './components/ClosedChangesView';
import { ChangeDetailModal } from './components/ChangeDetailModal';
import { ImportModal } from './components/ImportModal';
import { SourceOfTruthBanner } from './components/SourceOfTruthBanner';
import {
  analyzeOverdue,
  isChangeInProgress,
  isHighImpactChange,
  isHistoricalChangeStatus,
  isAuthorizedForUpcomingSchedule,
  isTerminalChangeStatus,
  parseDate,
} from './utils/dateUtils';
import { exportTicketsToCSV, downloadFile } from './utils/csvHelper';
import { RotateCcw, Download } from 'lucide-react';

const STORAGE_KEY = 'changeops_tickets_v1';
const LAST_SYNC_KEY = 'changeops_last_sync_v1';
const LAST_SYSAID_SYNC_KEY = 'changeops_sysaid_last_sync_v1';
const SYSAID_REFRESH_INTERVAL = 6 * 60 * 60 * 1000;

export default function App() {
  const [referenceDate, setReferenceDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const intervalId = window.setInterval(() => setReferenceDate(new Date()), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Tickets state with localStorage persistence
  const [tickets, setTickets] = useState<ChangeTicket[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed to load tickets from local storage', e);
    }
    return SAMPLE_CHANGE_TICKETS;
  });

  const [lastSyncTime, setLastSyncTime] = useState<string>(() => {
    return localStorage.getItem(LAST_SYNC_KEY) || 'Sep 28, 2026 06:24 AM (Initial Export)';
  });
  const [isFetchingSysAid, setIsFetchingSysAid] = useState(false);
  const [sysAidError, setSysAidError] = useState<string | null>(null);
  const [lastFetchedCount, setLastFetchedCount] = useState<number | null>(null);
  const fetchInProgress = useRef(false);

  const fetchSysAidRecords = useCallback(async () => {
    if (fetchInProgress.current) return;
    fetchInProgress.current = true;
    setIsFetchingSysAid(true);
    setSysAidError(null);

    try {
      const response = await fetch('/api/sysaid/service-records', {
        headers: { Accept: 'application/json' },
      });
      const responseText = await response.text();
      if (!responseText.trim()) {
        throw new Error(
          `SysAid API returned an empty response (HTTP ${response.status}). Use the Azure Static Web Apps frontend or configure its API proxy.`
        );
      }

      let body: unknown;
      try {
        body = JSON.parse(responseText);
      } catch {
        throw new Error(
          `SysAid API returned a non-JSON response (HTTP ${response.status}). Use the Azure Static Web Apps frontend or configure its API proxy.`
        );
      }

      if (!response.ok) {
        const message =
          body !== null &&
          typeof body === 'object' &&
          'error' in body &&
          typeof body.error === 'string'
            ? body.error
            : `SysAid request failed (HTTP ${response.status}).`;
        throw new Error(message);
      }

      const records =
        body !== null && typeof body === 'object' && 'records' in body
          ? body.records
          : undefined;
      const mappedTickets = mapSysAidRecords(records);
      const syncedAt = new Date();
      const formattedSyncTime = syncedAt.toLocaleString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      try {
        localStorage.setItem(LAST_SYSAID_SYNC_KEY, syncedAt.toISOString());
        localStorage.setItem(LAST_SYNC_KEY, formattedSyncTime);
      } catch (storageError) {
        console.error('Failed to persist SysAid sync metadata', storageError);
      }

      setTickets(mappedTickets);
      setLastSyncTime(formattedSyncTime);
      setLastFetchedCount(mappedTickets.length);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'An unexpected SysAid retrieval error occurred.';
      console.error('Failed to fetch change records from SysAid', error);
      setSysAidError(message);
    } finally {
      fetchInProgress.current = false;
      setIsFetchingSysAid(false);
    }
  }, []);

  useEffect(() => {
    const refreshIfStale = () => {
      const lastSyncValue = localStorage.getItem(LAST_SYSAID_SYNC_KEY);
      const lastSync = lastSyncValue ? Date.parse(lastSyncValue) : Number.NaN;
      if (
        !Number.isFinite(lastSync) ||
        Date.now() - lastSync >= SYSAID_REFRESH_INTERVAL
      ) {
        void fetchSysAidRecords();
      }
    };

    refreshIfStale();
    const intervalId = window.setInterval(refreshIfStale, SYSAID_REFRESH_INTERVAL);
    return () => window.clearInterval(intervalId);
  }, [fetchSysAidRecords]);

  // Sync with localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
    } catch (e) {
      console.error('Failed to persist tickets', e);
    }
  }, [tickets]);

  // Current view state
  const [currentView, setCurrentView] = useState<DashboardView>('overview');

  // Modals state
  const [selectedTicket, setSelectedTicket] = useState<ChangeTicket | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [initialImportMode, setInitialImportMode] = useState<'replace' | 'append'>('replace');

  // Overdue count
  const overdueCount = tickets
    .map((t) => analyzeOverdue(t, referenceDate))
    .filter((a): a is NonNullable<typeof a> => a !== null).length;

  // Upcoming count matches the authorized changes shown in the Coming Up card.
  const now = referenceDate.getTime();
  const upcomingCount = tickets.filter((t) => {
    if (!isAuthorizedForUpcomingSchedule(t.status)) return false;
    const start = parseDate(t.startTime);
    if (!start) return false;
    return start.getTime() >= now;
  }).length;
  const historicalTickets = tickets.filter((ticket) => isHistoricalChangeStatus(ticket.status));

  const openImportModal = (mode: 'replace' | 'append' = 'replace') => {
    setInitialImportMode(mode);
    setIsImportModalOpen(true);
  };

  const handleImportTickets = (
    imported: ChangeTicket[],
    mode: 'replace' | 'append'
  ) => {
    if (mode === 'replace') {
      setTickets(imported);
    } else {
      // deduplicate by ticketNumber if appending
      setTickets((prev) => {
        const existingNumbers = new Set(prev.map((t) => t.ticketNumber.toLowerCase()));
        const newItems = imported.filter((t) => !existingNumbers.has(t.ticketNumber.toLowerCase()));
        return [...newItems, ...prev];
      });
    }
    const nowStr = new Date().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    setLastSyncTime(nowStr);
    localStorage.setItem(LAST_SYNC_KEY, nowStr);
  };

  const handleResetSampleData = () => {
    if (confirm('Reset dashboard to default ITIL sample data? This will restore sample changes.')) {
      setTickets(SAMPLE_CHANGE_TICKETS);
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const handleExportAll = () => {
    const csv = exportTicketsToCSV(tickets);
    downloadFile(csv, `all-changes-export-${referenceDate.toISOString().split('T')[0]}.csv`);
  };

  const handleExportSharedData = () => {
    const source = [
      "import { ChangeTicket } from '../types/change';",
      '',
      `export const SAMPLE_CHANGE_TICKETS: ChangeTicket[] = ${JSON.stringify(tickets, null, 2)};`,
      '',
    ].join('\n');
    downloadFile(source, 'sampleChanges.ts', 'text/typescript;charset=utf-8');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Top 3-Zone Header Contract */}
      <Header
        currentView={currentView}
        onViewChange={setCurrentView}
        overdueCount={overdueCount}
        upcomingCount={upcomingCount}
        onOpenImport={() => openImportModal()}
        onResetSampleData={handleResetSampleData}
        onExportData={handleExportAll}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Source of Truth Banner */}
        <SourceOfTruthBanner
          lastImportTime={lastSyncTime}
          onOpenImport={() => openImportModal()}
          onFetchSysAid={fetchSysAidRecords}
          isFetchingSysAid={isFetchingSysAid}
          sysAidError={sysAidError}
          lastFetchedCount={lastFetchedCount}
        />

        {/* System Status Bar */}
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 bg-white/70 border border-slate-200/70 px-3.5 py-2 rounded-lg">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-700">Operational Reference:</span>
            <span className="font-mono text-slate-900">
              {referenceDate.toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}{' '}
              {referenceDate.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            <span className="hidden sm:inline text-slate-300">·</span>
            <span className="hidden sm:inline font-mono text-emerald-700 font-medium">
              Ticketing System Mirror
            </span>
            <span>{tickets.length} total change requests loaded</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleResetSampleData}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline"
              title="Discard browser-local data and reload the latest shared sample data"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Sample Data</span>
            </button>

            <button
              onClick={handleExportSharedData}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline"
              title="Download the current tickets as the shared sampleChanges.ts dataset"
            >
              <Download className="w-3 h-3" />
              <span>Export Shared Data</span>
            </button>

            <button
              onClick={handleExportAll}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline"
              title="Download CSV export of all tickets"
            >
              <Download className="w-3 h-3" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {currentView !== 'history' && (
          <div className="mb-6">
            <MetricCards
              tickets={tickets}
              referenceDate={referenceDate}
              onSelectView={setCurrentView}
            />
          </div>
        )}

        {/* View Routing */}
        {currentView === 'overview' && (
          <OverviewDashboard
            tickets={tickets}
            referenceDate={referenceDate}
            onSelectView={setCurrentView}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'calendar' && (
          <ChangeCalendar
            tickets={tickets}
            referenceDate={referenceDate}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'upcoming' && (
          <UpcomingChangesView
            tickets={tickets}
            referenceDate={referenceDate}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'overdue' && (
          <OverdueChangesView
            tickets={tickets}
            referenceDate={referenceDate}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'table' && (
          <ChangeTableView
            tickets={tickets}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'inProgress' && (
          <ChangeTableView
            tickets={tickets.filter((ticket) => isChangeInProgress(ticket, referenceDate))}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'highImpact' && (
          <ChangeTableView
            tickets={tickets.filter(isHighImpactChange)}
            onSelectTicket={setSelectedTicket}
          />
        )}

        {currentView === 'history' && (
          <ClosedChangesView
            tickets={historicalTickets}
            onSelectTicket={setSelectedTicket}
            onImportClosedTickets={() => openImportModal('append')}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-teal-800">Children's Aid</span>
            <span>·</span>
            <span className="font-semibold text-slate-800">ChangeOps</span>
            <span>·</span>
            <span>SysAid ITSM · Read-Only Change Management</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Fields mapped: Ticket#, Status, Title, Requested work start/end, Downtime, Classification, Process manager, Description, Admin group, Categories, Request & Submit users. Action-item assignees are not included by the current SysAid API response.
          </div>
        </div>
      </footer>

      {/* Ticket Details Drawer / Modal */}
      <ChangeDetailModal
        ticket={selectedTicket}
        referenceDate={referenceDate}
        onClose={() => setSelectedTicket(null)}
      />

      {/* Import Modal */}
      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportTickets={handleImportTickets}
        initialImportMode={initialImportMode}
      />
    </div>
  );
}
