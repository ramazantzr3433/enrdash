import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

const TR_MONTHS = [
  "Oca", "Şub", "Mar", "Nis", "May", "Haz",
  "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
];

const STATUS_COLOR = {
  planlandı: "#0A2540",
  "devam-ediyor": "#E53935",
  tamamlandı: "#16A34A",
  iptal: "#9CA3AF",
};

function parseDate(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function diffDays(a, b) {
  const ms = 24 * 60 * 60 * 1000;
  const A = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const B = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((B - A) / ms);
}

export default function TrainingsGantt({ trainings }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const { rangeStart, totalDays, monthLabels } = useMemo(() => {
    // Show 90 day window starting from cursor month start
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const totalDays = 90;
    // Compute month labels by walking through the window
    const labels = [];
    let lastMonth = -1;
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (d.getMonth() !== lastMonth) {
        labels.push({ index: i, label: `${TR_MONTHS[d.getMonth()]} ${d.getFullYear()}` });
        lastMonth = d.getMonth();
      }
    }
    return { rangeStart: start, totalDays, monthLabels: labels };
  }, [cursor]);

  // Only show trainings that intersect the window AND have a start_date
  const visible = useMemo(() => {
    const rangeEnd = new Date(
      rangeStart.getFullYear(),
      rangeStart.getMonth(),
      rangeStart.getDate() + totalDays - 1
    );
    return trainings
      .filter((t) => parseDate(t.start_date))
      .map((t) => {
        const s = parseDate(t.start_date);
        const e = parseDate(t.end_date) || s;
        const startOffset = diffDays(rangeStart, s);
        const endOffset = diffDays(rangeStart, e);
        // clip to range
        const cs = Math.max(0, startOffset);
        const ce = Math.min(totalDays - 1, endOffset);
        if (ce < 0 || cs > totalDays - 1) return null;
        return {
          ...t,
          _cs: cs,
          _ce: ce,
          _len: ce - cs + 1,
          _clippedStart: startOffset < 0,
          _clippedEnd: endOffset > totalDays - 1,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a._cs - b._cs);
  }, [trainings, rangeStart, totalDays]);

  const todayOffset = diffDays(rangeStart, today);
  const dayWidth = `${100 / totalDays}%`;

  return (
    <div className="enr-card p-5" data-testid="trainings-gantt">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            className="p-2 border border-[#E2E8F0] hover:border-[#0A2540]"
            data-testid="gantt-prev"
          >
            <ChevronLeft size={16} />
          </button>
          <h3 className="font-heading text-xl font-semibold text-[#0A2540] min-w-[180px] text-center">
            90 Günlük Görünüm
          </h3>
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            className="p-2 border border-[#E2E8F0] hover:border-[#0A2540]"
            data-testid="gantt-next"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <button
          onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}
          className="text-xs uppercase tracking-wider text-[#5C5C5C] hover:text-[#0A2540] border border-[#E2E8F0] px-3 py-1.5"
          data-testid="gantt-today"
        >
          Bugüne Dön
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state p-12 text-center text-sm text-[#5C5C5C]" data-testid="gantt-empty">
          Bu zaman aralığında planlanmış (tarihli) eğitim yok.
        </div>
      ) : (
        <div className="overflow-x-auto" data-testid="gantt-container">
          <div className="min-w-[700px]">
            {/* Month header */}
            <div className="flex border-b border-[#E2E8F0] mb-2 relative h-7">
              {monthLabels.map((m, i) => {
                const next = monthLabels[i + 1]?.index ?? totalDays;
                const w = ((next - m.index) / totalDays) * 100;
                return (
                  <div
                    key={i}
                    className="enr-kbd flex items-center pl-2 border-r border-[#E2E8F0]"
                    style={{ width: `${w}%` }}
                  >
                    {m.label}
                  </div>
                );
              })}
            </div>

            {/* Today line */}
            <div className="relative">
              {todayOffset >= 0 && todayOffset < totalDays && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-[#E53935] z-10 pointer-events-none"
                  style={{ left: `calc(${(todayOffset / totalDays) * 100}% + 0px)` }}
                >
                  <div className="absolute -top-5 -translate-x-1/2 left-0 enr-kbd text-[#E53935] bg-white px-1">
                    BUGÜN
                  </div>
                </div>
              )}

              {/* Rows */}
              <ul className="space-y-2">
                {visible.map((t) => (
                  <li key={t.id} className="flex items-center gap-3" data-testid={`gantt-row-${t.id}`}>
                    <div className="w-48 flex-shrink-0 truncate">
                      <Link
                        to={`/trainings/${t.id}`}
                        className="text-sm font-medium text-[#0A2540] hover:text-[#E53935] block truncate"
                      >
                        {t.name}
                      </Link>
                      <p className="text-[10px] text-[#5C5C5C] truncate">
                        {t.customer_name || "—"}
                      </p>
                    </div>
                    <div className="flex-1 relative h-7 bg-[#F8F9FA] border border-[#E2E8F0]">
                      <Link
                        to={`/trainings/${t.id}`}
                        className="absolute top-1 bottom-1 flex items-center px-2 text-[10px] font-medium text-white truncate hover:opacity-90 transition-opacity"
                        style={{
                          left: `${(t._cs / totalDays) * 100}%`,
                          width: `${(t._len / totalDays) * 100}%`,
                          backgroundColor: STATUS_COLOR[t.status] || "#9CA3AF",
                          minWidth: dayWidth,
                        }}
                        title={`${t.name} · ${t.start_date}${t.end_date ? ` → ${t.end_date}` : ""}`}
                      >
                        <span className="truncate">{t.start_date}</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 mt-5 pt-4 border-t border-[#E2E8F0]">
        {Object.entries(STATUS_COLOR).map(([s, c]) => (
          <div key={s} className="flex items-center gap-2">
            <span className="w-3 h-3 inline-block" style={{ backgroundColor: c }} />
            <span className="enr-kbd">{s.toUpperCase()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
