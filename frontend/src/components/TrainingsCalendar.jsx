import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

const TR_MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];
const TR_DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

const STATUS_DOT = {
  planlandı: "bg-[#0A2540]",
  "devam-ediyor": "bg-[#E53935]",
  tamamlandı: "bg-green-600",
  iptal: "bg-gray-400",
};

function parseDate(s) {
  if (!s) return null;
  // expect yyyy-mm-dd
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function dateInRange(d, start, end) {
  const s = parseDate(start);
  const e = parseDate(end) || s;
  if (!s) return false;
  // Normalize to midnight
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return day >= s.getTime() && day <= e.getTime();
}

export default function TrainingsCalendar({ trainings, onItemClick }) {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const { gridStart, weeks } = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    // Monday-first index: getDay()=0 (Sun), shift so Mon=0
    const dayIndex = (first.getDay() + 6) % 7;
    const start = new Date(year, month, 1 - dayIndex);

    const weeks = [];
    for (let w = 0; w < 6; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const cell = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        week.push(cell);
      }
      weeks.push(week);
    }
    return { gridStart: start, weeks };
  }, [cursor]);

  const monthIdx = cursor.getMonth();

  const itemsByDay = useMemo(() => {
    const map = {};
    weeks.flat().forEach((d) => {
      const k = d.toISOString().slice(0, 10);
      map[k] = trainings.filter((t) => dateInRange(d, t.start_date, t.end_date));
    });
    return map;
  }, [weeks, trainings]);

  return (
    <div className="enr-card p-5" data-testid="trainings-calendar">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            className="p-2 border border-[#E2E8F0] hover:border-[#0A2540]"
            data-testid="cal-prev"
          >
            <ChevronLeft size={16} />
          </button>
          <h3 className="font-heading text-xl font-semibold text-[#0A2540] min-w-[180px] text-center">
            {TR_MONTHS[monthIdx]} {cursor.getFullYear()}
          </h3>
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            className="p-2 border border-[#E2E8F0] hover:border-[#0A2540]"
            data-testid="cal-next"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <button
          onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}
          className="text-xs uppercase tracking-wider text-[#5C5C5C] hover:text-[#0A2540] border border-[#E2E8F0] px-3 py-1.5"
          data-testid="cal-today"
        >
          Bugün
        </button>
      </div>

      <div className="grid grid-cols-7 border-l border-t border-[#E2E8F0]">
        {TR_DAYS.map((d) => (
          <div
            key={d}
            className="enr-kbd p-2 text-center bg-[#F8F9FA] border-r border-b border-[#E2E8F0]"
          >
            {d}
          </div>
        ))}
        {weeks.flat().map((d, i) => {
          const key = d.toISOString().slice(0, 10);
          const items = itemsByDay[key] || [];
          const inMonth = d.getMonth() === monthIdx;
          const isToday =
            d.getDate() === today.getDate() &&
            d.getMonth() === today.getMonth() &&
            d.getFullYear() === today.getFullYear();
          return (
            <div
              key={i}
              className={`min-h-[88px] border-r border-b border-[#E2E8F0] p-1.5 text-[11px] ${
                inMonth ? "bg-white" : "bg-[#F8F9FA]/60"
              } ${isToday ? "ring-2 ring-inset ring-[#E53935]/40" : ""}`}
              data-testid={`cal-cell-${key}`}
            >
              <div
                className={`font-heading font-semibold mb-1 ${
                  inMonth ? "text-[#0A2540]" : "text-[#C0C0C0]"
                } ${isToday ? "text-[#E53935]" : ""}`}
              >
                {d.getDate()}
              </div>
              <div className="space-y-1">
                {items.slice(0, 3).map((t) => (
                  <Link
                    key={t.id}
                    to={`/trainings/${t.id}`}
                    onClick={() => onItemClick?.(t)}
                    className="flex items-center gap-1 px-1.5 py-0.5 bg-[#F8F9FA] hover:bg-[#0A2540]/5 truncate transition-colors"
                    data-testid={`cal-event-${t.id}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        STATUS_DOT[t.status] || "bg-gray-400"
                      }`}
                    />
                    <span className="truncate text-[10px] text-[#0A2540]">{t.name}</span>
                  </Link>
                ))}
                {items.length > 3 && (
                  <div className="text-[10px] text-[#5C5C5C] px-1.5">+{items.length - 3} daha</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 mt-5 pt-4 border-t border-[#E2E8F0]">
        {Object.entries(STATUS_DOT).map(([s, c]) => (
          <div key={s} className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${c}`} />
            <span className="enr-kbd">{s.toUpperCase()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
