import { useCallback, useEffect, useState } from "react";
import { CalendarDays, X, FileSpreadsheet, Share2 } from "lucide-react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import api from "@/lib/api";
import { toast } from "sonner";

const CATEGORIES = [
  { key: "teklif", label: "Teklif Gönderilenler" },
  { key: "katalog", label: "Katalog Paylaşılanlar" },
  { key: "icerik", label: "İçerik Paylaşılanlar" },
];

export default function ShareReportExport() {
  const [range, setRange] = useState(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState(["teklif", "katalog", "icerik"]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const params = useCallback(() => {
    const p = { types: selected.join(",") };
    if (range?.from) p.start = format(range.from, "yyyy-MM-dd");
    if (range?.to) p.end = format(range.to, "yyyy-MM-dd");
    return p;
  }, [range, selected]);

  useEffect(() => {
    if (selected.length === 0) {
      setSummary(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get("/contacts/share-report", { params: params() })
      .then((res) => active && setSummary(res.data))
      .catch(() => active && setSummary(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [params, selected.length]);

  const toggle = (key) =>
    setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]));

  const download = async () => {
    if (selected.length === 0) {
      toast.error("En az bir paylaşım türü seçin");
      return;
    }
    setExporting(true);
    try {
      const res = await api.get("/contacts/share-report/export", {
        params: params(),
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      const suffix =
        range?.from && range?.to
          ? `${format(range.from, "yyyy-MM-dd")}_${format(range.to, "yyyy-MM-dd")}`
          : "tum_tarihler";
      a.download = `paylasim_raporu_${suffix}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Excel indirildi");
    } catch (err) {
      let detail = null;
      if (err.response?.data instanceof Blob) {
        try {
          detail = JSON.parse(await err.response.data.text())?.detail;
        } catch {
          detail = null;
        }
      } else {
        detail = err.response?.data?.detail;
      }
      toast.error(detail || "Seçilen aralıkta paylaşım kaydı bulunamadı");
    }
    setExporting(false);
  };

  const rangeLabel =
    range?.from && range?.to
      ? `${format(range.from, "d MMM yyyy", { locale: tr })} – ${format(range.to, "d MMM yyyy", {
          locale: tr,
        })}`
      : range?.from
      ? `${format(range.from, "d MMM yyyy", { locale: tr })} – ...`
      : "Tüm tarihler";

  return (
    <div className="enr-card p-6" data-testid="share-report-export">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 bg-[#0A2540]/5 text-[#0A2540] flex items-center justify-center flex-shrink-0">
          <Share2 size={18} strokeWidth={1.75} />
        </div>
        <div>
          <p className="enr-kbd mb-1">PAYLAŞIM RAPORU</p>
          <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
            Teklif · Katalog · İçerik paylaşımları
          </h2>
          <p className="text-sm text-[#5C5C5C] mt-1">
            Seçtiğiniz tarih aralığında teklif gönderilen, katalog ve içerik paylaşılan müşteriler —
            her müşteri tek satır, tarihler ayrı kolonlarda.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            onClick={() => toggle(c.key)}
            className={`px-3 py-2 text-sm border transition-colors ${
              selected.includes(c.key)
                ? "bg-[#0A2540] text-white border-[#0A2540]"
                : "bg-white text-[#5C5C5C] border-[#E2E8F0] hover:border-[#0A2540]/40"
            }`}
            data-testid={`share-category-${c.key}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              className="btn-outline flex items-center gap-2"
              data-testid="share-date-range-button"
            >
              <CalendarDays size={16} />
              {rangeLabel}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0 bg-white" align="start">
            <Calendar
              mode="range"
              selected={range}
              onSelect={(r) => {
                setRange(r);
                if (r?.from && r?.to) setPickerOpen(false);
              }}
              numberOfMonths={2}
              locale={tr}
            />
          </PopoverContent>
        </Popover>

        {range && (
          <button
            onClick={() => setRange(undefined)}
            className="btn-outline flex items-center gap-1.5 text-[#E53935] border-[#E53935]/30 hover:bg-[#E53935]/5"
            data-testid="share-clear-range-button"
          >
            <X size={14} /> Temizle
          </button>
        )}

        <button
          onClick={download}
          disabled={exporting || !summary?.customer_count}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
          data-testid="share-report-download-button"
        >
          <FileSpreadsheet size={16} />
          {exporting ? "Hazırlanıyor..." : "Excel İndir"}
        </button>

        <p className="text-sm text-[#5C5C5C]" data-testid="share-report-summary">
          {selected.length === 0
            ? "Paylaşım türü seçin"
            : loading
            ? "Hesaplanıyor..."
            : summary
            ? `${summary.customer_count} müşteri · ${summary.share_count} paylaşım kaydı`
            : "Kayıt bulunamadı"}
        </p>
      </div>
    </div>
  );
}
