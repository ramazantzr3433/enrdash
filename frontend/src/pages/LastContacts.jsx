import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, X, History } from "lucide-react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import api from "@/lib/api";
import { toast } from "sonner";
import ShareReportExport from "@/components/ShareReportExport";

import usePageTitle from "@/hooks/use-page-title";
const CONTACT_TYPE_STYLES = {
  Telefon: "bg-[#0A2540]/10 text-[#0A2540]",
  "E-posta": "bg-blue-100 text-blue-800",
  Toplantı: "bg-amber-100 text-amber-800",
  Ziyaret: "bg-green-100 text-green-800",
  "Teklif Gönderildi": "bg-[#E53935]/10 text-[#E53935]",
  "Katalog Paylaşıldı": "bg-purple-100 text-purple-800",
  "İçerik Paylaşıldı": "bg-teal-100 text-teal-800",
  Diğer: "bg-gray-100 text-gray-600",
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" }) : "—";

export default function LastContacts() {
  usePageTitle("Son Temaslar");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);

  const load = async (r) => {
    setLoading(true);
    try {
      const params = {};
      if (r?.from) params.start = format(r.from, "yyyy-MM-dd");
      if (r?.to) params.end = format(r.to, "yyyy-MM-dd");
      const res = await api.get("/customers/last-contacts", { params });
      setRows(res.data);
    } catch {
      toast.error("Liste yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!range) {
      load(null);
      return;
    }
    if (range.from && range.to) {
      load(range);
      setPickerOpen(false);
    }
  }, [range]);

  const contacted = rows.filter((r) => r.last_contact);
  const notContacted = rows.filter((r) => !r.last_contact);

  const rangeLabel =
    range?.from && range?.to
      ? `${format(range.from, "d MMM yyyy", { locale: tr })} – ${format(range.to, "d MMM yyyy", { locale: tr })}`
      : range?.from
      ? `${format(range.from, "d MMM yyyy", { locale: tr })} – ...`
      : "Tarih Aralığı Seç";

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="enr-kbd mb-2">İLETİŞİM TAKİBİ</p>
          <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">Son Temaslar</h1>
          <p className="text-[#5C5C5C] mt-2">
            Tüm müşteriler ve en son ne zaman, kiminle, ne hakkında, nasıl iletişime geçildiği.
          </p>
        </div>
        <div className="flex gap-3 flex-wrap items-center">
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <button className="btn-outline flex items-center gap-2" data-testid="date-range-button">
                <CalendarDays size={16} />
                {rangeLabel}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 bg-white" align="end">
              <Calendar
                mode="range"
                selected={range}
                onSelect={setRange}
                numberOfMonths={2}
                locale={tr}
                data-testid="date-range-calendar"
              />
            </PopoverContent>
          </Popover>
          {range && (
            <button
              onClick={() => setRange(undefined)}
              className="btn-outline flex items-center gap-1.5 text-[#E53935] border-[#E53935]/30 hover:bg-[#E53935]/5"
              data-testid="clear-date-range-button"
            >
              <X size={14} /> Temizle
            </button>
          )}
        </div>
      </div>

      {/* Paylaşım raporu */}
      <div className="mb-6">
        <ShareReportExport />
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="enr-card p-5" data-testid="stat-total-customers">
          <p className="enr-kbd mb-2">TOPLAM MÜŞTERİ</p>
          <p className="font-heading text-3xl font-bold text-[#0A2540]">{rows.length}</p>
        </div>
        <div className="enr-card p-5" data-testid="stat-contacted">
          <p className="enr-kbd mb-2">{range?.from && range?.to ? "ARALIKTA TEMAS EDİLEN" : "TEMAS EDİLEN"}</p>
          <p className="font-heading text-3xl font-bold text-green-700">{contacted.length}</p>
        </div>
        <div className="enr-card p-5" data-testid="stat-not-contacted">
          <p className="enr-kbd mb-2">{range?.from && range?.to ? "ARALIKTA TEMAS YOK" : "HİÇ TEMAS YOK"}</p>
          <p className="font-heading text-3xl font-bold text-[#E53935]">{notContacted.length}</p>
        </div>
      </div>

      <div className="enr-card overflow-hidden" data-testid="last-contacts-table">
        {loading ? (
          <div className="p-8 text-center text-[#5C5C5C]">Yükleniyor...</div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center text-[#5C5C5C]" data-testid="empty-last-contacts">
            <History size={32} className="mx-auto mb-3 text-[#0A2540]" />
            <p className="font-medium text-[#0A2540]">Müşteri bulunamadı</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0]">
                <tr>
                  <th className="text-left px-6 py-4 enr-kbd">FİRMA</th>
                  <th className="text-left px-6 py-4 enr-kbd hidden md:table-cell">YETKİLİ</th>
                  <th className="text-left px-6 py-4 enr-kbd">SON TEMAS</th>
                  <th className="text-left px-6 py-4 enr-kbd">NASIL</th>
                  <th className="text-left px-6 py-4 enr-kbd hidden lg:table-cell">NE HAKKINDA</th>
                  <th className="text-right px-6 py-4 enr-kbd hidden sm:table-cell">TEMAS SAYISI</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.customer_id}
                    className="border-b border-[#E2E8F0] last:border-0 hover:bg-[#F8F9FA] transition-colors"
                    data-testid={`last-contact-row-${r.customer_id}`}
                  >
                    <td className="px-6 py-4">
                      <Link
                        to={`/customers/${r.customer_id}`}
                        className="font-medium text-[#0A2540] hover:text-[#E53935]"
                        data-testid={`last-contact-link-${r.customer_id}`}
                      >
                        {r.company_name}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-[#1A1A1A] hidden md:table-cell">
                      {r.contact_person || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {r.last_contact ? (
                        <span className="text-[#0A2540] font-medium whitespace-nowrap">
                          {fmtDate(r.last_contact.date)}
                        </span>
                      ) : (
                        <span className="enr-kbd bg-[#E53935]/10 text-[#E53935] px-2 py-1">TEMAS YOK</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {r.last_contact ? (
                        <span
                          className={`enr-kbd px-2 py-1 whitespace-nowrap inline-block ${
                            CONTACT_TYPE_STYLES[r.last_contact.type] || "bg-gray-100"
                          }`}
                        >
                          {r.last_contact.type?.toUpperCase()}
                        </span>
                      ) : (
                        <span className="text-[#5C5C5C] text-sm">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-[#5C5C5C] hidden lg:table-cell max-w-md">
                      <span className="line-clamp-2">{r.last_contact?.description || "-"}</span>
                    </td>
                    <td className="px-6 py-4 text-right text-sm text-[#5C5C5C] hidden sm:table-cell">
                      {r.contact_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
