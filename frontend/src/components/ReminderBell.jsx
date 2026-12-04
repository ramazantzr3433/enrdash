import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, X, CalendarClock, Clock3, Plus } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { temperatureMeta } from "@/lib/constants";

const CONTACT_TYPES = [
  "Telefon",
  "E-posta",
  "Toplantı",
  "Ziyaret",
  "Teklif Gönderildi",
  "Katalog Paylaşıldı",
  "İçerik Paylaşıldı",
  "Diğer",
];

const fmt = (d) =>
  d ? new Date(d).toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export default function ReminderBell() {
  const { hasPerm } = useAuth();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ count: 0, items: [], intervals: {} });
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [contactFor, setContactFor] = useState(null);
  const [contactForm, setContactForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: "Telefon",
    description: "",
  });
  const panelRef = useRef(null);

  const allowed = hasPerm("customers");

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const res = await api.get("/reminders");
      setData(res.data);
    } catch {
      /* sessizce geç */
    }
    setLoading(false);
  }, [allowed]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const onClick = (e) => {
      if (open && panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!allowed) return null;

  const snooze = async (item) => {
    setBusyId(item.customer_id);
    try {
      await api.post(`/customers/${item.customer_id}/reminder-snooze`, { days: 7 });
      toast.success(`${item.company_name} 7 gün ertelendi`);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Ertelenemedi");
    }
    setBusyId(null);
  };

  const submitContact = async (e) => {
    e.preventDefault();
    setBusyId(contactFor.customer_id);
    try {
      await api.post(`/customers/${contactFor.customer_id}/contacts`, contactForm);
      toast.success("Temas kaydedildi — hatırlatma sıfırlandı");
      setContactFor(null);
      setContactForm({
        date: new Date().toISOString().slice(0, 10),
        type: "Telefon",
        description: "",
      });
      await load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Kaydedilemedi");
    }
    setBusyId(null);
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 text-[#5C5C5C] hover:text-[#0A2540] transition-colors"
        aria-label="Hatırlatmalar"
        data-testid="reminder-bell-button"
      >
        <Bell size={18} />
        {data.count > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-[#E53935] text-white text-[10px] font-bold flex items-center justify-center rounded-full"
            data-testid="reminder-bell-count"
          >
            {data.count > 99 ? "99+" : data.count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute left-0 top-11 z-50 w-[360px] max-w-[88vw] bg-white border border-[#E2E8F0] shadow-xl"
          data-testid="reminder-panel"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0]">
            <div>
              <p className="enr-kbd">HATIRLATMALAR</p>
              <p className="text-sm font-semibold text-[#0A2540]">
                {data.count} müşteriyle temas zamanı
              </p>
            </div>
            <button onClick={() => setOpen(false)} data-testid="reminder-panel-close">
              <X size={16} className="text-[#5C5C5C]" />
            </button>
          </div>

          <div className="px-4 py-2 bg-[#F8F9FA] border-b border-[#E2E8F0]">
            <p className="text-[11px] text-[#5C5C5C] leading-relaxed">
              Sıcak <strong>2 ay</strong> · Ilık <strong>4 ay</strong> · Soğuk{" "}
              <strong>6 ay</strong> · Pasif <strong>8 ay</strong> temas aralığı
            </p>
          </div>

          <div className="max-h-[52vh] overflow-auto">
            {loading ? (
              <p className="p-6 text-center text-sm text-[#5C5C5C]">Yükleniyor...</p>
            ) : data.items.length === 0 ? (
              <div className="p-8 text-center" data-testid="reminder-empty">
                <CalendarClock size={26} className="mx-auto mb-3 text-[#0A2540]" />
                <p className="text-sm font-medium text-[#0A2540]">Bekleyen hatırlatma yok</p>
                <p className="text-xs text-[#5C5C5C] mt-1">Tüm müşterilerle temas güncel.</p>
              </div>
            ) : (
              <ul>
                {data.items.map((item) => {
                  const meta = temperatureMeta(item.temperature);
                  return (
                    <li
                      key={item.customer_id}
                      className="px-4 py-3 border-b border-[#E2E8F0] last:border-0"
                      data-testid={`reminder-item-${item.customer_id}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/customers/${item.customer_id}`}
                          onClick={() => setOpen(false)}
                          className="font-medium text-sm text-[#0A2540] hover:text-[#E53935] leading-tight"
                        >
                          {item.company_name}
                        </Link>
                        {meta && (
                          <span className={`enr-kbd px-1.5 py-0.5 flex-shrink-0 ${meta.badge}`}>
                            {meta.label.toUpperCase()}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#5C5C5C] mt-1 flex items-center gap-1">
                        <Clock3 size={11} />
                        {item.never_contacted
                          ? `Hiç temas edilmedi · kayıt ${fmt(item.reference_date)}`
                          : `Son temas ${fmt(item.last_contact_date)}`}
                        {" · "}
                        <span className="text-[#E53935] font-semibold">
                          {item.days_overdue} gün gecikme
                        </span>
                      </p>
                      <div className="flex gap-2 mt-2">
                        <button
                          onClick={() => setContactFor(item)}
                          className="flex items-center gap-1 px-2 py-1 text-[11px] bg-[#0A2540] text-white hover:bg-[#0A2540]/90 transition-colors"
                          data-testid={`reminder-add-contact-${item.customer_id}`}
                        >
                          <Plus size={11} /> Temas Ekle
                        </button>
                        <button
                          onClick={() => snooze(item)}
                          disabled={busyId === item.customer_id}
                          className="px-2 py-1 text-[11px] border border-[#E2E8F0] text-[#5C5C5C] hover:border-[#0A2540] hover:text-[#0A2540] transition-colors disabled:opacity-50"
                          data-testid={`reminder-snooze-${item.customer_id}`}
                        >
                          Ertele (7 gün)
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {contactFor && (
        <div
          className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setContactFor(null)}
        >
          <div
            className="bg-white border border-[#E2E8F0] w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
            data-testid="reminder-contact-modal"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div>
                <p className="enr-kbd">TEMAS KAYDI</p>
                <h3 className="font-heading text-lg font-semibold text-[#0A2540]">
                  {contactFor.company_name}
                </h3>
              </div>
              <button onClick={() => setContactFor(null)} data-testid="reminder-contact-close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitContact} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="enr-kbd block mb-2">TARİH</label>
                  <input
                    required
                    type="date"
                    value={contactForm.date}
                    onChange={(e) => setContactForm({ ...contactForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                    data-testid="reminder-contact-date"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">TÜR</label>
                  <select
                    value={contactForm.type}
                    onChange={(e) => setContactForm({ ...contactForm, type: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                    data-testid="reminder-contact-type"
                  >
                    {CONTACT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="enr-kbd block mb-2">AÇIKLAMA</label>
                <textarea
                  rows={3}
                  value={contactForm.description}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, description: e.target.value })
                  }
                  placeholder="Görüşme notu, konuşulanlar..."
                  className="w-full px-3 py-2 border border-[#E2E8F0] resize-none focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="reminder-contact-description"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setContactFor(null)} className="btn-outline">
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={busyId === contactFor.customer_id}
                  className="btn-primary"
                  data-testid="reminder-contact-save"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
