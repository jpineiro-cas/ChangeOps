import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import { ChangeTicket, ConflictNotice } from '../types/change';
import { formatDateTime, parseDate } from '../utils/dateUtils';

interface ConflictAlertBannerProps {
  conflicts: ConflictNotice[];
  onSelectTicket: (ticket: ChangeTicket) => void;
}

interface OverlapSegment {
  start: Date;
  end: Date;
  withTicketNumber: string;
}

interface TimelineTicket {
  ticket: ChangeTicket;
  overlaps: OverlapSegment[];
}

interface MonthlyTimeline {
  months: Date[];
  tickets: TimelineTicket[];
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonthsInRange(months: Map<string, Date>, start: Date, end: Date): void {
  for (
    let currentMonth = monthStart(start);
    currentMonth < end;
    currentMonth = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + 1,
      1
    )
  ) {
    months.set(monthKey(currentMonth), currentMonth);
  }
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function parseMonthKey(key: string): Date | null {
  const match = key.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return new Date(year, month - 1, 1);
}

function buildMonthlyTimeline(conflicts: ConflictNotice[]): MonthlyTimeline {
  const collisionMonths = new Map<string, Date>();
  const tickets = new Map<string, TimelineTicket>();

  conflicts.forEach((conflict) => {
    if (!conflict.hasDowntime) return;

    const overlapStart = parseDate(conflict.overlapStart);
    const overlapEnd = parseDate(conflict.overlapEnd);
    if (!overlapStart || !overlapEnd || overlapStart >= overlapEnd) return;

    const ticketPairs: [ChangeTicket, ChangeTicket][] = [
      [conflict.ticketA, conflict.ticketB],
      [conflict.ticketB, conflict.ticketA],
    ];
    ticketPairs.forEach(([ticket, otherTicket]) => {
      const ticketStart = parseDate(ticket.startTime);
      const ticketEnd = parseDate(ticket.endTime);
      if (ticketStart && ticketEnd && ticketStart < ticketEnd) {
        addMonthsInRange(collisionMonths, ticketStart, ticketEnd);
      } else {
        addMonthsInRange(collisionMonths, overlapStart, overlapEnd);
      }

      let timelineTicket = tickets.get(ticket.id);
      if (!timelineTicket) {
        timelineTicket = { ticket, overlaps: [] };
        tickets.set(ticket.id, timelineTicket);
      }
      timelineTicket.overlaps.push({
        start: overlapStart,
        end: overlapEnd,
        withTicketNumber: otherTicket.ticketNumber,
      });
    });
  });

  return {
    months: Array.from(collisionMonths.entries())
      .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
      .map(([, month]) => month),
    tickets: Array.from(tickets.values()).sort((a, b) => {
      const startA = parseDate(a.ticket.startTime)?.getTime() ?? 0;
      const startB = parseDate(b.ticket.startTime)?.getTime() ?? 0;
      return startA - startB;
    }),
  };
}

function getPosition(date: Date, start: Date, end: Date): number {
  return ((date.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100;
}

function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function getMonthDayCount(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export const ConflictAlertBanner: React.FC<ConflictAlertBannerProps> = ({
  conflicts,
  onSelectTicket,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
  const months = useMemo(() => buildMonthlyTimeline(conflicts), [conflicts]);
  const defaultMonth =
    months.months.find(
      (month) =>
        new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime() >
        Date.now()
    ) ?? months.months[months.months.length - 1];
  const selectedMonthStart =
    parseMonthKey(selectedMonthKey) ?? defaultMonth ?? null;
  const selectedMonthEnd = selectedMonthStart
    ? new Date(
        selectedMonthStart.getFullYear(),
        selectedMonthStart.getMonth() + 1,
        1
      )
    : null;
  const monthTickets =
    selectedMonthStart && selectedMonthEnd
      ? months.tickets.filter(({ ticket }) => {
          const start = parseDate(ticket.startTime);
          const end = parseDate(ticket.endTime);
          return (
            start !== null &&
            end !== null &&
            start < selectedMonthEnd &&
            end > selectedMonthStart
          );
        })
      : [];

  if (conflicts.length === 0) return null;

  return (
    <div className="border border-amber-200 bg-amber-50/70 rounded-lg p-4 mb-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <h4 className="text-sm font-semibold text-amber-900">
              {conflicts.length} Potential Change Window Collision{conflicts.length > 1 ? 's' : ''} Detected
            </h4>
            <p className="text-xs text-amber-700">
              Overlapping scheduled windows where both changes have expected downtime.
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-950 px-2 py-1 rounded bg-amber-100 hover:bg-amber-200/80 transition-colors shrink-0"
          aria-expanded={isExpanded}
        >
          <span>{isExpanded ? 'Hide Timeline' : 'View Timeline'}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-amber-200/60">
          {selectedMonthStart && selectedMonthEnd ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="collision-timeline-month"
                    className="text-xs font-semibold text-slate-800"
                  >
                    Month
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMonthKey(
                        monthKey(
                          new Date(
                            selectedMonthStart.getFullYear(),
                            selectedMonthStart.getMonth() - 1,
                            1
                          )
                        )
                      )
                    }
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id="collision-timeline-month"
                    type="month"
                    value={monthKey(selectedMonthStart)}
                    onChange={(event) => setSelectedMonthKey(event.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                    aria-label="Select timeline month"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMonthKey(
                        monthKey(
                          new Date(
                            selectedMonthStart.getFullYear(),
                            selectedMonthStart.getMonth() + 1,
                            1
                          )
                        )
                      )
                    }
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="text-[10px] text-slate-500">
                  {monthTickets.length} scheduled changes
                </span>
              </div>

              <div className="rounded border border-slate-200 bg-white p-3">
                <div className="grid grid-cols-2 gap-3 items-end mb-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Change
                  </div>
                  <div className="overflow-x-auto">
                    <div className="relative h-6 min-w-[420px]">
                      {Array.from(
                        { length: getMonthDayCount(selectedMonthStart) },
                        (_, index) => {
                          const day = index + 1;
                          const date = new Date(
                            selectedMonthStart.getFullYear(),
                            selectedMonthStart.getMonth(),
                            day
                          );
                          const isLabelDay =
                            day === 1 ||
                            day % 5 === 0 ||
                            day === getMonthDayCount(selectedMonthStart);
                          const position = getPosition(
                            date,
                            selectedMonthStart,
                            selectedMonthEnd
                          );

                          return (
                            <React.Fragment key={day}>
                              <span
                                aria-hidden="true"
                                className="absolute inset-y-0 border-l border-slate-200"
                                style={{ left: `${position}%` }}
                              />
                              {isLabelDay && (
                                <span
                                  className={`absolute bottom-0 whitespace-nowrap text-[10px] text-slate-600 ${
                                    day === 1
                                      ? ''
                                      : day === getMonthDayCount(selectedMonthStart)
                                      ? '-translate-x-full'
                                      : '-translate-x-1/2'
                                  }`}
                                  style={{ left: `${position}%` }}
                                >
                                  {day}
                                </span>
                              )}
                            </React.Fragment>
                          );
                        }
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 right-0 border-l border-slate-300"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {monthTickets.map(({ ticket, overlaps }) => {
                    const start = parseDate(ticket.startTime);
                    const end = parseDate(ticket.endTime);
                    if (!start || !end || start >= end) return null;

                    const visibleStart = new Date(
                      Math.max(start.getTime(), selectedMonthStart.getTime())
                    );
                    const visibleEnd = new Date(
                      Math.min(end.getTime(), selectedMonthEnd.getTime())
                    );
                    if (visibleStart >= visibleEnd) return null;

                    const barLeft = getPosition(
                      visibleStart,
                      selectedMonthStart,
                      selectedMonthEnd
                    );
                    const barWidth = getPosition(
                      visibleEnd,
                      selectedMonthStart,
                      selectedMonthEnd
                    ) - barLeft;
                    const monthDays = getMonthDayCount(selectedMonthStart);

                    return (
                      <div
                        key={ticket.id}
                        className="grid grid-cols-2 gap-3 items-center"
                      >
                        <div className="min-w-0 whitespace-normal break-words">
                          <div className="text-[11px] font-semibold leading-4 text-slate-800">
                            {ticket.ticketNumber}
                            <span className="ml-1 font-normal text-slate-600">
                              {ticket.title}
                            </span>
                          </div>
                          <div className="text-[10px] leading-4 text-slate-500 break-words">
                            {ticket.processManager}
                          </div>
                        </div>
                        <div className="overflow-x-auto">
                          <div className="relative h-7 min-w-[420px] bg-slate-50">
                            {Array.from({ length: monthDays }, (_, index) => {
                              const date = new Date(
                                selectedMonthStart.getFullYear(),
                                selectedMonthStart.getMonth(),
                                index + 1
                              );
                              return (
                                <span
                                  key={index + 1}
                                  aria-hidden="true"
                                  className="absolute inset-y-0 border-l border-slate-200/70"
                                  style={{
                                    left: `${getPosition(
                                      date,
                                      selectedMonthStart,
                                      selectedMonthEnd
                                    )}%`,
                                  }}
                                />
                              );
                            })}
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 right-0 border-l border-slate-300"
                            />
                            <button
                              type="button"
                              onClick={() => onSelectTicket(ticket)}
                              className="absolute inset-y-0 bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-800 focus-visible:ring-offset-1"
                              style={{
                                left: `${barLeft}%`,
                                width: `${barWidth}%`,
                                minWidth: '8px',
                              }}
                              title={`${ticket.ticketNumber} scheduled ${formatDateTime(ticket.startTime)} to ${formatDateTime(ticket.endTime)}. Select to review details.`}
                              aria-label={`Open ${ticket.ticketNumber}: ${ticket.title}, scheduled ${formatDateTime(ticket.startTime)} to ${formatDateTime(ticket.endTime)}`}
                            >
                              <span className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-sky-600" />
                              {overlaps.map((overlap, index) => {
                                const overlapStart = new Date(
                                  Math.max(overlap.start.getTime(), visibleStart.getTime())
                                );
                                const overlapEnd = new Date(
                                  Math.min(overlap.end.getTime(), visibleEnd.getTime())
                                );
                                if (overlapStart >= overlapEnd) return null;

                                const windowDuration =
                                  visibleEnd.getTime() - visibleStart.getTime();
                                const relativeLeft =
                                  ((overlapStart.getTime() - visibleStart.getTime()) /
                                    windowDuration) *
                                  100;
                                const relativeWidth =
                                  ((overlapEnd.getTime() - overlapStart.getTime()) /
                                    windowDuration) *
                                  100;

                                return (
                                  <span
                                    key={`${overlap.withTicketNumber}-${index}`}
                                    className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-rose-600"
                                    style={{
                                      left: `${relativeLeft}%`,
                                      width: `${relativeWidth}%`,
                                      minWidth: '3px',
                                    }}
                                    title={`Concurrent downtime with ${overlap.withTicketNumber}`}
                                  />
                                );
                              })}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {monthTickets.length === 0 && (
                    <p className="py-4 text-center text-xs text-slate-500">
                      No affected changes are scheduled this month.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-5 rounded-full bg-sky-600" />
                  Scheduled window
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1 w-5 rounded-full bg-rose-600" />
                  Concurrent downtime
                </span>
                <span className="text-slate-500">Select a line to review the change.</span>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-600">
              No timeline is available for these collisions.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
