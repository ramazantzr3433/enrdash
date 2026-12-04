import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  GraduationCap,
  FileText,
  Calendar,
  TrendingUp,
  Clock,
  ArrowUpRight,
  CheckCircle2,
  BellRing,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth";

import usePageTitle from "@/hooks/use-page-title";
const StatCard = ({ icon: Icon, label, value, accent, testId, to }) => {
  const content = (
    <div
      className="enr-card p-6 group cursor-pointer h-full"
      data-testid={testId}
    >
      <div className="flex items-start justify-between mb-6">
        <div
          className={`w-10 h-10 flex items-center justify-center ${
            accent === "red" ? "bg-[#E53935]/10 text-[#E53935]" : "bg-[#0A2540]/8 text-[#0A2540]"
          }`}
        >
          <Icon size={18} strokeWidth={1.75} />
        </div>
        <ArrowUpRight
          size={16}
          className="text-[#5C5C5C] opacity-0 group-hover:opacity-100 transition-opacity"
        />
      </div>
      <p className="enr-kbd mb-2">{label}</p>
      <p className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">{value}</p>
    </div>
  );
  return to ? <Link to={to}>{content}</Link> : content;
};

export default function Dashboard() {
  usePageTitle("Genel Bakış");
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reminders, setReminders] = useState(null);

  useEffect(() => {
    api
      .get("/dashboard/stats")
      .then((res) => setStats(res.data))
      .finally(() => setLoading(false));
    api
      .get("/reminders")
      .then((res) => setReminders(res.data))
      .catch(() => {});
  }, []);

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="mb-10">
        <p className="enr-kbd mb-3">GENEL BAKIŞ</p>
        <h1 className="font-heading text-4xl md:text-5xl font-bold text-[#0A2540] tracking-tight">
          Merhaba, {user?.name?.split(" ")[0] || "Ekip"}.
        </h1>
        <p className="text-[#5C5C5C] mt-3 max-w-2xl">
          E&amp;R iç yönetim panelinizden tüm müşteri, eğitim ve rapor süreçlerinizi izleyin.
        </p>
      </div>

      {loading ? (
        <div className="text-[#5C5C5C] text-sm">Yükleniyor...</div>
      ) : (
        <>
          {reminders?.count > 0 && (
            <div
              className="border-l-4 border-[#E53935] bg-white border border-[#E2E8F0] p-6 mb-8"
              data-testid="reminder-dashboard-card"
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-[#E53935]/10 text-[#E53935] flex items-center justify-center flex-shrink-0">
                    <BellRing size={18} strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="enr-kbd mb-1">TEMAS HATIRLATMASI</p>
                    <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
                      {reminders.count} müşteriyle temas zamanı geldi
                    </h2>
                    <p className="text-xs text-[#5C5C5C] mt-1">
                      Sıcak 2 ay · Ilık 4 ay · Soğuk 6 ay · Pasif 8 ay temas aralığına göre.
                    </p>
                  </div>
                </div>
              </div>
              <ul className="space-y-2">
                {reminders.items.slice(0, 5).map((r) => (
                  <li
                    key={r.customer_id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[#E2E8F0] last:border-0"
                  >
                    <Link
                      to={`/customers/${r.customer_id}`}
                      className="font-medium text-sm text-[#0A2540] hover:text-[#E53935] truncate"
                    >
                      {r.company_name}
                    </Link>
                    <span className="text-xs text-[#5C5C5C] whitespace-nowrap">
                      {r.never_contacted ? "hiç temas yok" : "son temas gecikti"} ·{" "}
                      <span className="text-[#E53935] font-semibold">{r.days_overdue} gün</span>
                    </span>
                  </li>
                ))}
              </ul>
              {reminders.count > 5 && (
                <p className="text-xs text-[#5C5C5C] mt-3">
                  + {reminders.count - 5} müşteri daha — tam liste için üstteki zil ikonuna
                  tıklayın.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
            <StatCard
              icon={Users}
              label="MÜŞTERİLER"
              value={stats?.customers || 0}
              to="/customers"
              testId="stat-customers"
            />
            <StatCard
              icon={GraduationCap}
              label="EĞİTİMLER"
              value={stats?.trainings || 0}
              to="/trainings"
              testId="stat-trainings"
            />
            <StatCard
              icon={Calendar}
              label="PLANLANAN"
              value={stats?.planned || 0}
              accent="red"
              to="/trainings"
              testId="stat-planned"
            />
            <StatCard
              icon={FileText}
              label="RAPORLAR"
              value={stats?.reports || 0}
              to="/reports"
              testId="stat-reports"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="enr-card p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="enr-kbd mb-1">YAKLAŞAN</p>
                  <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
                    Eğitim Programı
                  </h2>
                </div>
                <Clock size={18} className="text-[#5C5C5C]" />
              </div>

              {!stats?.upcoming_trainings?.length ? (
                <div className="empty-state p-6 text-center text-[#5C5C5C] text-sm" data-testid="empty-upcoming">
                  Yaklaşan eğitim bulunmuyor.
                  <div className="mt-3">
                    <Link
                      to="/trainings"
                      className="text-[#E53935] font-medium hover:underline text-sm"
                    >
                      Eğitim Oluştur →
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="space-y-3" data-testid="upcoming-list">
                  {stats.upcoming_trainings.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-start justify-between gap-4 py-3 border-b border-[#E2E8F0] last:border-0"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/trainings/${t.id}`}
                          className="font-medium text-[#0A2540] hover:text-[#E53935] transition-colors block truncate"
                        >
                          {t.name}
                        </Link>
                        <p className="text-xs text-[#5C5C5C] mt-1">
                          {t.customer_name || "Müşteri belirtilmedi"} ·{" "}
                          {t.start_date || "Tarih belirtilmedi"}
                        </p>
                      </div>
                      <span className="enr-kbd whitespace-nowrap">{t.status?.toUpperCase()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="enr-card p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="enr-kbd mb-1">SON</p>
                  <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
                    Üretilen Raporlar
                  </h2>
                </div>
                <TrendingUp size={18} className="text-[#5C5C5C]" />
              </div>

              {!stats?.recent_reports?.length ? (
                <div className="empty-state p-6 text-center text-[#5C5C5C] text-sm" data-testid="empty-reports">
                  Henüz rapor üretilmedi.
                  <div className="mt-3">
                    <Link
                      to="/notes"
                      className="text-[#E53935] font-medium hover:underline text-sm"
                    >
                      Fotoğraftan Rapor Üret →
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="space-y-3" data-testid="recent-reports">
                  {stats.recent_reports.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-start justify-between gap-4 py-3 border-b border-[#E2E8F0] last:border-0"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/reports/${r.id}`}
                          className="font-medium text-[#0A2540] hover:text-[#E53935] transition-colors block truncate"
                        >
                          {r.training_name}
                        </Link>
                        <p className="text-xs text-[#5C5C5C] mt-1">
                          {new Date(r.created_at).toLocaleDateString("tr-TR", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                      <CheckCircle2 size={16} className="text-[#0A2540] flex-shrink-0 mt-1" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="mt-10 p-8 bg-[#0A2540] text-white border border-[#0A2540]" data-testid="quick-actions-card">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <p className="enr-kbd text-white/50 mb-3">YÖNETİM BİLEŞENLERİ</p>
                <h3 className="font-heading text-2xl font-bold leading-tight tracking-tight mb-4">
                  Bilgiyi davranışa dönüştürün.
                </h3>
                <p className="text-white/70 text-sm">
                  Notlardan analize, müşteriden lojistiğe; tek bir panelden tüm operasyon.
                </p>
              </div>
              <div className="md:col-span-2 grid grid-cols-2 gap-4">
                <Link
                  to="/notes"
                  className="border border-white/20 p-5 hover:border-white/60 transition-colors group"
                  data-testid="cta-ocr"
                >
                  <p className="enr-kbd text-white/50 mb-2">YENİ</p>
                  <p className="font-heading font-semibold text-lg leading-tight">
                    Not Fotoğrafı Yükle
                  </p>
                  <ArrowUpRight
                    size={16}
                    className="opacity-50 group-hover:opacity-100 mt-3"
                  />
                </Link>
                <Link
                  to="/catalog"
                  className="border border-white/20 p-5 hover:border-white/60 transition-colors group"
                  data-testid="cta-catalog"
                >
                  <p className="enr-kbd text-white/50 mb-2">KATALOG</p>
                  <p className="font-heading font-semibold text-lg leading-tight">
                    E&amp;R Eğitim Kataloğu
                  </p>
                  <ArrowUpRight
                    size={16}
                    className="opacity-50 group-hover:opacity-100 mt-3"
                  />
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
