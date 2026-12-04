import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, GraduationCap, Calendar, MapPin, Users as UsersIcon, X, Filter, LayoutGrid, CalendarDays, BarChart3, Upload } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import TrainingsCalendar from "@/components/TrainingsCalendar";
import TrainingsGantt from "@/components/TrainingsGantt";
import CalendarImportModal from "@/components/CalendarImportModal";

import usePageTitle from "@/hooks/use-page-title";
const STATUS_COLORS = {
  "planlandı": "bg-[#0A2540]/10 text-[#0A2540]",
  "devam-ediyor": "bg-[#E53935]/10 text-[#E53935]",
  "tamamlandı": "bg-green-100 text-green-800",
  "iptal": "bg-gray-100 text-gray-600",
};

const STATUS_LABELS = {
  "planlandı": "PLANLANDI",
  "devam-ediyor": "DEVAM EDİYOR",
  "tamamlandı": "TAMAMLANDI",
  "iptal": "İPTAL",
};

const EMPTY = {
  name: "",
  category: "",
  description: "",
  customer_id: "",
  customer_name: "",
  trainer: "",
  start_date: "",
  end_date: "",
  participant_count: 0,
  status: "planlandı",
  source: "manuel",
};

export default function Trainings() {
  usePageTitle("Eğitimler");
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState("hepsi");
  const [view, setView] = useState("liste"); // liste | takvim | gantt

  const load = async () => {
    setLoading(true);
    try {
      const [tr, cu] = await Promise.all([api.get("/trainings"), api.get("/customers")]);
      setItems(tr.data);
      setCustomers(cu.data);
    } catch (err) {
      toast.error("Veriler yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const selectedCust = customers.find((c) => c.id === form.customer_id);
      const payload = {
        ...form,
        participant_count: Number(form.participant_count) || 0,
        customer_name: selectedCust?.company_name || form.customer_name,
      };
      const res = await api.post("/trainings", payload);
      toast.success("Eğitim oluşturuldu");
      setShowForm(false);
      setForm(EMPTY);
      navigate(`/trainings/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Hata oluştu");
    }
  };

  const filtered = filter === "hepsi" ? items : items.filter((i) => i.status === filter);

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="enr-kbd mb-2">PROGRAM</p>
          <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">Eğitimler</h1>
          <p className="text-[#5C5C5C] mt-2">
            Planlanan eğitimler, araç-gereç ihtiyaçları ve lojistik yönetimi.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowImport(true)}
            className="btn-outline flex items-center gap-2"
            data-testid="open-calendar-import"
          >
            <Upload size={16} /> Yıllık Takvim İçe Aktar
          </button>
          <button
            onClick={() => {
              setForm(EMPTY);
              setShowForm(true);
            }}
            className="btn-primary flex items-center gap-2"
            data-testid="add-training-button"
          >
            <Plus size={16} /> Yeni Eğitim
          </button>
        </div>
      </div>

      <CalendarImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        customers={customers}
        onImported={() => {
          setShowImport(false);
          load();
        }}
      />

      {/* View tabs */}
      <div className="flex items-center gap-1 mb-5 enr-card p-1 w-fit" data-testid="view-tabs">
        {[
          { v: "liste", label: "Liste", Icon: LayoutGrid },
          { v: "takvim", label: "Takvim", Icon: CalendarDays },
          { v: "gantt", label: "Zaman Çizelgesi", Icon: BarChart3 },
        ].map(({ v, label, Icon }) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-wider font-semibold transition-colors ${
              view === v
                ? "bg-[#0A2540] text-white"
                : "text-[#5C5C5C] hover:text-[#0A2540]"
            }`}
            data-testid={`view-tab-${v}`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* Filter chips (only on liste view) */}
      {view === "liste" && (
        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2" data-testid="status-filters">
          <Filter size={16} className="text-[#5C5C5C] flex-shrink-0" />
          {["hepsi", "planlandı", "devam-ediyor", "tamamlandı", "iptal"].map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs uppercase tracking-wider font-semibold whitespace-nowrap border transition-colors ${
                filter === s
                  ? "bg-[#0A2540] text-white border-[#0A2540]"
                  : "bg-white text-[#5C5C5C] border-[#E2E8F0] hover:border-[#0A2540]"
              }`}
              data-testid={`filter-${s}`}
            >
              {s === "hepsi" ? "Hepsi" : STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="text-[#5C5C5C]">Yükleniyor...</div>
      ) : view === "takvim" ? (
        <TrainingsCalendar trainings={items} />
      ) : view === "gantt" ? (
        <TrainingsGantt trainings={items} />
      ) : filtered.length === 0 ? (
        <div className="empty-state p-16 text-center" data-testid="empty-trainings">
          <GraduationCap size={36} className="mx-auto mb-4 text-[#0A2540]" />
          <p className="font-heading text-xl font-semibold text-[#0A2540] mb-2">
            Henüz eğitim yok
          </p>
          <p className="text-[#5C5C5C] text-sm mb-6 max-w-md mx-auto">
            Yeni bir eğitim planlayın veya E&amp;R Kataloğu'ndan hızlıca ekleyin.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => setShowForm(true)} className="btn-primary">
              Yeni Eğitim Oluştur
            </button>
            <Link to="/catalog" className="btn-outline">
              Kataloğa Git
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5" data-testid="trainings-grid">
          {filtered.map((t) => (
            <Link
              key={t.id}
              to={`/trainings/${t.id}`}
              className="enr-card p-6 block"
              data-testid={`training-card-${t.id}`}
            >
              <div className="flex items-start justify-between mb-4">
                <span
                  className={`enr-kbd px-2 py-1 ${STATUS_COLORS[t.status] || "bg-gray-100"}`}
                >
                  {STATUS_LABELS[t.status] || t.status?.toUpperCase()}
                </span>
                {t.source === "enr" && (
                  <span className="enr-kbd text-[#E53935]">E&amp;R</span>
                )}
              </div>
              <h3 className="font-heading text-lg font-semibold text-[#0A2540] mb-2 leading-tight">
                {t.name}
              </h3>
              {t.category && <p className="enr-kbd mb-3">{t.category.toUpperCase()}</p>}
              <div className="space-y-2 mt-4 pt-4 border-t border-[#E2E8F0]">
                {t.customer_name && (
                  <div className="flex items-center gap-2 text-sm text-[#5C5C5C]">
                    <UsersIcon size={14} />
                    <span className="truncate">{t.customer_name}</span>
                  </div>
                )}
                {t.start_date && (
                  <div className="flex items-center gap-2 text-sm text-[#5C5C5C]">
                    <Calendar size={14} />
                    <span>
                      {t.start_date}
                      {t.end_date && t.end_date !== t.start_date && ` - ${t.end_date}`}
                    </span>
                  </div>
                )}
                {t.logistics?.location && (
                  <div className="flex items-center gap-2 text-sm text-[#5C5C5C]">
                    <MapPin size={14} />
                    <span className="truncate">{t.logistics.location}</span>
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            className="bg-white border border-[#E2E8F0] w-full max-w-2xl max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
            data-testid="training-form-modal"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-heading text-xl font-semibold text-[#0A2540]">Yeni Eğitim</h3>
              <button onClick={() => setShowForm(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="enr-kbd block mb-2">EĞİTİM ADI *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                  data-testid="training-name-input"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="enr-kbd block mb-2">KATEGORİ</label>
                  <input
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Liderlik, Satış, vb."
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="training-category-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">MÜŞTERİ</label>
                  <select
                    value={form.customer_id}
                    onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent bg-white"
                    data-testid="training-customer-select"
                  >
                    <option value="">Müşteri seç (opsiyonel)</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="enr-kbd block mb-2">EĞİTMEN</label>
                  <input
                    value={form.trainer}
                    onChange={(e) => setForm({ ...form, trainer: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="training-trainer-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">KATILIMCI SAYISI</label>
                  <input
                    type="number"
                    min={0}
                    value={form.participant_count}
                    onChange={(e) => setForm({ ...form, participant_count: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="training-participants-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">BAŞLANGIÇ</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="training-start-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">BİTİŞ</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="training-end-input"
                  />
                </div>
              </div>
              <div>
                <label className="enr-kbd block mb-2">AÇIKLAMA</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent resize-none"
                  data-testid="training-desc-input"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setShowForm(false)} className="btn-outline">
                  İptal
                </button>
                <button type="submit" className="btn-primary" data-testid="save-training-button">
                  Oluştur
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
