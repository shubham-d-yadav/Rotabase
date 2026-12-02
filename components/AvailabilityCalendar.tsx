"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import "./availability-calendar.css";

export interface CalendarLeave {
  id: string;
  employeeId: string;
  dateFrom: string;
  dateTo: string;
  type: string;
  status: string;
  reason: string | null;
}

export interface CalendarHoliday {
  id: string;
  date: string;
  name: string;
  scopeBrandId: string | null;
}

export interface CalendarCompOff {
  id: string;
  employeeId: string;
  earnedOn: string;
  redeemOn: string | null;
  status: string;
}

export interface CalendarEmployee {
  id: string;
  code: string;
  name: string;
}

export interface CalendarBrand {
  id: string;
  code: string;
  name: string;
}

type EventKind = "hol" | "app" | "pen" | "com";
type AnimDir = "next" | "prev" | "fade" | "";

interface CalendarEvent {
  id: string;
  kind: EventKind;
  title: string;
  from: string;
  to: string;
  sub: string;
  leaveId?: string;
}

interface WeekSegment {
  event: CalendarEvent;
  a: number;
  b: number;
  cl: boolean;
  cr: boolean;
  lane: number;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const KIND_LABELS: Record<EventKind, string> = {
  hol: "Holiday",
  app: "Approved",
  pen: "Pending",
  com: "Comp-off",
};

const CHIP_LABELS: Record<EventKind, string> = {
  hol: "Holidays",
  app: "Approved leave",
  pen: "Pending requests",
  com: "Comp-offs",
};

const ALL_KINDS: EventKind[] = ["hol", "app", "pen", "com"];

function getLocalToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isoUtc(year: number, monthIndex: number, day: number): string {
  return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
}

function formatShortUtc(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatFullUtc(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatRange(from: string, to: string): string {
  return from === to ? formatShortUtc(from) : `${formatShortUtc(from)} - ${formatShortUtc(to)}`;
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function capitalize(word: string): string {
  if (!word) return "";
  return word[0].toUpperCase() + word.slice(1);
}

export function AvailabilityCalendar({
  leaves,
  holidays,
  compOffs,
  employees,
  brands,
  role,
  busy,
  loading = false,
  onApprove,
  onReject,
}: {
  leaves: CalendarLeave[];
  holidays: CalendarHoliday[];
  compOffs: CalendarCompOff[];
  employees: CalendarEmployee[];
  brands: CalendarBrand[];
  role: "manager" | "viewer";
  busy: boolean;
  loading?: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const [today] = useState<string>(() => getLocalToday());
  const [year, setYear] = useState<number>(() => Number(getLocalToday().slice(0, 4)));
  const [month, setMonth] = useState<number>(() => Number(getLocalToday().slice(5, 7)) - 1);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalToday());
  const [activeKinds, setActiveKinds] = useState<Set<EventKind>>(() => new Set(ALL_KINDS));
  const [anim, setAnim] = useState<AnimDir>("fade");
  const [animTick, setAnimTick] = useState<number>(0);
  const [confirmRejectId, setConfirmRejectId] = useState<string | null>(null);

  const weeksRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const events = useMemo<CalendarEvent[]>(() => {
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const brandMap = new Map(brands.map((b) => [b.id, b]));
    const list: CalendarEvent[] = [];

    for (const h of holidays) {
      const brand = h.scopeBrandId ? brandMap.get(h.scopeBrandId) : undefined;
      list.push({
        id: `hol-${h.id}`,
        kind: "hol",
        title: h.name,
        from: h.date,
        to: h.date,
        sub: h.scopeBrandId
          ? `Applies to ${brand ? `${brand.name} (${brand.code})` : "scoped brand"} only`
          : "All brands",
      });
    }

    for (const l of leaves) {
      if (l.status === "rejected") continue;
      const kind: EventKind = l.status === "approved" ? "app" : "pen";
      const emp = empMap.get(l.employeeId);
      const empName = emp?.name || emp?.code || "Employee";
      const typeLabel = `${capitalize(l.type)} leave`;
      list.push({
        id: `leave-${l.id}`,
        kind,
        title: empName,
        from: l.dateFrom,
        to: l.dateTo,
        sub: l.reason ? `${typeLabel} - ${l.reason}` : typeLabel,
        leaveId: l.id,
      });
    }

    for (const c of compOffs) {
      if (c.redeemOn === null) continue;
      const emp = empMap.get(c.employeeId);
      const empName = emp?.name || emp?.code || "Employee";
      list.push({
        id: `comp-${c.id}`,
        kind: "com",
        title: empName,
        from: c.redeemOn,
        to: c.redeemOn,
        sub: `Comp-off redeemed, earned ${formatFullUtc(c.earnedOn)}`,
      });
    }

    return list;
  }, [holidays, leaves, compOffs, employees, brands]);

  const monthStart = useMemo(() => isoUtc(year, month, 1), [year, month]);
  const monthEnd = useMemo(() => isoUtc(year, month + 1, 0), [year, month]);

  const monthEvents = useMemo(
    () => events.filter((e) => e.from <= monthEnd && e.to >= monthStart),
    [events, monthStart, monthEnd]
  );

  const visibleMonthEvents = useMemo(
    () =>
      monthEvents
        .filter((e) => activeKinds.has(e.kind))
        .sort((a, b) => a.from.localeCompare(b.from)),
    [monthEvents, activeKinds]
  );

  const weekRows = useMemo(() => {
    const first = new Date(Date.UTC(year, month, 1));
    const start = new Date(Date.UTC(year, month, 1 - first.getUTCDay()));
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const rowCount = Math.ceil((first.getUTCDay() + daysInMonth) / 7);

    const rows: Array<{
      dates: string[];
      segments: WeekSegment[];
      hiddenCounts: number[];
    }> = [];

    for (let w = 0; w < rowCount; w++) {
      const dates = Array.from({ length: 7 }, (_, i) =>
        isoUtc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + w * 7 + i)
      );
      const segs: WeekSegment[] = events
        .filter((e) => activeKinds.has(e.kind) && e.to >= dates[0] && e.from <= dates[6])
        .map((e) => {
          const fromIdx = dates.indexOf(e.from);
          const a = Math.max(0, fromIdx < 0 ? (e.from < dates[0] ? 0 : 7) : fromIdx);
          const b = e.to > dates[6] ? 6 : dates.indexOf(e.to);
          return {
            event: e,
            a,
            b,
            cl: e.from < dates[0],
            cr: e.to > dates[6],
            lane: 0,
          };
        })
        .sort((p, q) => p.a - q.a || q.b - q.a - (p.b - p.a));

      const laneEnds: number[] = [];
      for (const s of segs) {
        let l = 0;
        while (laneEnds[l] !== undefined && laneEnds[l] >= s.a) l++;
        laneEnds[l] = s.b;
        s.lane = l;
      }

      const hiddenCounts = Array<number>(7).fill(0);
      for (const s of segs) {
        if (s.lane >= 2) {
          for (let c = s.a; c <= s.b; c++) hiddenCounts[c]++;
        }
      }

      rows.push({ dates, segments: segs, hiddenCounts });
    }
    return rows;
  }, [year, month, events, activeKinds]);

  // Update selected day classes in place without re-rendering the week grid
  useEffect(() => {
    const container = weeksRef.current;
    if (!container) return;
    const buttons = container.querySelectorAll<HTMLButtonElement>(".rbcal-day");
    buttons.forEach((btn) => {
      const isSelected = btn.dataset.date === selectedDate;
      btn.classList.toggle("rbcal-sel", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
  }, [selectedDate, weekRows]);

  // Trigger subtle fade-in on the side panel when selected date changes
  useEffect(() => {
    const el = detailRef.current;
    if (!el) return;
    el.classList.remove("rbcal-fx");
    void el.offsetWidth;
    el.classList.add("rbcal-fx");
  }, [selectedDate]);

  function triggerAnim(dir: AnimDir) {
    setAnim(dir);
    setAnimTick((t) => t + 1);
  }

  function selectDayInPlace(dateStr: string) {
    setConfirmRejectId(null);
    setSelectedDate(dateStr);
  }

  function handleDateClick(dateStr: string) {
    const ny = Number(dateStr.slice(0, 4));
    const nm = Number(dateStr.slice(5, 7)) - 1;
    setConfirmRejectId(null);
    if (ny !== year || nm !== month) {
      const dir: AnimDir = ny * 12 + nm > year * 12 + month ? "next" : "prev";
      setSelectedDate(dateStr);
      setYear(ny);
      setMonth(nm);
      triggerAnim(dir);
    } else {
      selectDayInPlace(dateStr);
    }
  }

  function shiftMonth(delta: number) {
    setConfirmRejectId(null);
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear--;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear++;
    }
    setYear(nextYear);
    setMonth(nextMonth);
    triggerAnim(delta > 0 ? "next" : "prev");
  }

  function jumpToToday() {
    setConfirmRejectId(null);
    const ty = Number(today.slice(0, 4));
    const tm = Number(today.slice(5, 7)) - 1;
    const dir: AnimDir = ty * 12 + tm > year * 12 + month ? "next" : "prev";
    const same = ty === year && tm === month;
    setYear(ty);
    setMonth(tm);
    setSelectedDate(today);
    if (!same) {
      triggerAnim(dir);
    }
  }

  function toggleKind(kind: EventKind) {
    setActiveKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
    triggerAnim("fade");
  }

  const eventsOnDay = (dateStr: string) =>
    events.filter((e) => activeKinds.has(e.kind) && e.from <= dateStr && dateStr <= e.to);

  const selectedDayEvents = eventsOnDay(selectedDate);
  const selectedUtc = new Date(`${selectedDate}T00:00:00Z`);
  const selectedWeekday = selectedUtc.toLocaleDateString("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  });
  const selectedFormatted = selectedUtc.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const animClass =
    anim === "next"
      ? "rbcal-a-next"
      : anim === "prev"
      ? "rbcal-a-prev"
      : anim === "fade"
      ? "rbcal-a-fade"
      : "";

  return (
    <div className={`rbcal-app ${animClass}`}>
      <div className="rbcal-head">
        <div>
          <div className="rbcal-eyebrow">Team calendar</div>
          <h1>
            {MONTH_NAMES[month]} <span>{year}</span>
          </h1>
        </div>
        <span className="rbcal-sp" />
        <div className="rbcal-seg" role="group" aria-label="Calendar navigation">
          <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            ‹
          </button>
          <button type="button" onClick={jumpToToday}>
            Today
          </button>
          <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month">
            ›
          </button>
        </div>
      </div>

      <div className="rbcal-chips" key={`chips-${year}-${month}`}>
        {ALL_KINDS.map((k) => {
          const count = monthEvents.filter((e) => e.kind === k).length;
          const pressed = activeKinds.has(k);
          return (
            <button
              key={k}
              type="button"
              className={`rbcal-chip rbcal-k-${k}`}
              aria-pressed={pressed}
              onClick={() => toggleKind(k)}
            >
              <i />
              {CHIP_LABELS[k]}
              <b>{count}</b>
            </button>
          );
        })}
      </div>

      <div className="rbcal-layout">
        <section className="rbcal-card rbcal-cal" aria-label="Monthly availability grid">
          <div className="rbcal-wds">
            {WEEKDAYS.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          {loading ? (
            <div className="rbcal-skel-grid" aria-busy="true" aria-label="Loading calendar">
              {Array.from({ length: 35 }, (_, idx) => (
                <div key={idx} className="rbcal-skel-cell">
                  <div className="rbcal-skel-bar" style={{ width: "28px" }} />
                  <div className="rbcal-skel-bar" style={{ width: "85%" }} />
                  <div className="rbcal-skel-bar" style={{ width: "60%" }} />
                </div>
              ))}
            </div>
          ) : (
            <div key={animTick} ref={weeksRef} className="rbcal-weeks">
              {weekRows.map((row, wIdx) => (
                <div key={row.dates[0]} className="rbcal-wk">
                  <div className="rbcal-days">
                    {row.dates.map((d, dIdx) => {
                      const dayList = eventsOnDay(d);
                      const isOut = Number(d.slice(5, 7)) - 1 !== month;
                      const isHoliday = dayList.some((e) => e.kind === "hol");
                      const isToday = d === today;
                      const isSel = d === selectedDate;
                      const dayNum = Number(d.slice(8));
                      const monthLabel = MONTH_NAMES[Number(d.slice(5, 7)) - 1];
                      const ariaSummary = dayList.length
                        ? `: ${dayList.map((e) => `${KIND_LABELS[e.kind]} ${e.title}`).join(", ")}`
                        : "";

                      return (
                        <button
                          key={d}
                          type="button"
                          data-date={d}
                          onClick={() => handleDateClick(d)}
                          aria-pressed={isSel}
                          aria-label={`${dayNum} ${monthLabel}${ariaSummary}`}
                          className={`rbcal-day${dIdx === 0 ? " rbcal-sun" : ""}${
                            isOut ? " rbcal-out" : ""
                          }${isHoliday ? " rbcal-hday" : ""}${
                            isToday ? " rbcal-today" : ""
                          }${isSel ? " rbcal-sel" : ""}`}
                        >
                          <span className="rbcal-n">{dayNum}</span>
                          <span className="rbcal-mi">
                            {dayList.slice(0, 2).map((evItem) => (
                              <b key={evItem.id} className={`rbcal-k-${evItem.kind}`}>
                                {evItem.kind === "hol" ? "★" : getInitials(evItem.title)}
                              </b>
                            ))}
                            {dayList.length > 2 && <em>+{dayList.length - 2}</em>}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rbcal-ev">
                    {row.segments
                      .filter((s) => s.lane < 2)
                      .map((s) => (
                        <button
                          key={`${s.event.id}-${row.dates[0]}`}
                          type="button"
                          onClick={() => handleDateClick(row.dates[Math.max(s.a, 0)])}
                          title={`${s.event.title} · ${KIND_LABELS[s.event.kind]}`}
                          className={`rbcal-bar rbcal-k-${s.event.kind}${
                            s.cl ? " rbcal-cl" : ""
                          }${s.cr ? " rbcal-cr" : ""}`}
                          style={
                            {
                              gridColumn: `${s.a + 1} / ${s.b + 2}`,
                              gridRow: `${s.lane + 1}`,
                              "--i": wIdx * 2 + s.lane,
                            } as React.CSSProperties
                          }
                        >
                          <span className="rbcal-bar-txt">
                            {s.event.kind === "hol" ? `★ ${s.event.title}` : s.event.title}
                          </span>
                        </button>
                      ))}

                    {row.hiddenCounts.map(
                      (count, colIdx) =>
                        count > 0 && (
                          <button
                            key={`more-${row.dates[colIdx]}`}
                            type="button"
                            className="rbcal-more"
                            style={{ gridColumn: `${colIdx + 1}`, gridRow: "3" }}
                            onClick={() => handleDateClick(row.dates[colIdx])}
                          >
                            +{count} more
                          </button>
                        )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="rbcal-side">
          <div ref={detailRef} className="rbcal-card rbcal-panel" aria-live="polite">
            <h2>{selectedFormatted}</h2>
            <div className="rbcal-sub">
              {selectedWeekday}
              {selectedDate === today ? " · Today" : ""}
              {selectedUtc.getUTCDay() === 0 ? " · Sunday" : ""}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="rbcal-empty">No entries on this day.</div>
            ) : (
              selectedDayEvents.map((evItem) => (
                <div key={evItem.id} className={`rbcal-it rbcal-k-${evItem.kind}`}>
                  <div className="rbcal-av">
                    {evItem.kind === "hol" ? "★" : getInitials(evItem.title)}
                  </div>
                  <div className="rbcal-it-body">
                    <strong>{evItem.title}</strong>
                    <span className="rbcal-tag">{KIND_LABELS[evItem.kind]}</span>
                    <p>
                      {evItem.sub}
                      {evItem.from !== evItem.to && (
                        <>
                          <br />
                          {formatRange(evItem.from, evItem.to)}
                        </>
                      )}
                    </p>
                    {evItem.kind === "pen" && evItem.leaveId && (
                      role === "manager" ? (
                        confirmRejectId === evItem.leaveId ? (
                          <div className="rbcal-act">
                            <button
                              type="button"
                              className="rbcal-dn"
                              disabled={busy}
                              onClick={() => {
                                setConfirmRejectId(null);
                                onReject(evItem.leaveId!);
                              }}
                            >
                              Yes, reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRejectId(null)}
                            >
                              Cancel
                            </button>
                            <small>This request will be marked rejected.</small>
                          </div>
                        ) : (
                          <div className="rbcal-act">
                            <button
                              type="button"
                              className="rbcal-ok"
                              disabled={busy}
                              onClick={() => onApprove(evItem.leaveId!)}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="rbcal-no"
                              disabled={busy}
                              onClick={() => setConfirmRejectId(evItem.leaveId!)}
                            >
                              Reject
                            </button>
                            <small>Approving re-validates this month&apos;s roster.</small>
                          </div>
                        )
                      ) : (
                        <p>Only managers can approve or reject.</p>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rbcal-card rbcal-panel">
            <h2 style={{ fontSize: "19px", marginBottom: "12px" }}>All entries this month</h2>
            <div className="rbcal-ag">
              {visibleMonthEvents.length === 0 ? (
                <div className="rbcal-empty">
                  {monthEvents.length > 0
                    ? "No entries match the filters."
                    : "No entries this month."}
                </div>
              ) : (
                visibleMonthEvents.map((evItem, idx) => {
                  const sDate = evItem.from < monthStart ? monthStart : evItem.from;
                  const wd = new Date(`${sDate}T00:00:00Z`).toLocaleDateString("en-GB", {
                    weekday: "short",
                    timeZone: "UTC",
                  });
                  return (
                    <button
                      key={`ag-${evItem.id}`}
                      type="button"
                      className={`rbcal-k-${evItem.kind}`}
                      style={{ "--j": idx } as React.CSSProperties}
                      onClick={() => handleDateClick(sDate)}
                    >
                      <span className="rbcal-d">
                        {Number(sDate.slice(8))}
                        <small>{wd}</small>
                      </span>
                      <span className="rbcal-t">
                        <b>{evItem.title}</b>
                        <small>
                          {KIND_LABELS[evItem.kind]}
                          {evItem.from !== evItem.to
                            ? ` · ${formatRange(evItem.from, evItem.to)}`
                            : ""}
                        </small>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
