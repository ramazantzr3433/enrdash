import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Save,
  Camera,
  MapPin,
  Bed,
  Bus,
  Calendar,
  Users as UsersIcon,
  User,
} from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

import usePageTitle from "@/hooks/use-page-title";
const STATUS_OPTIONS = [
  { value: "planlandı", label: "Planlandı" },
  { value: "devam-ediyor", label: "Devam Ediyor" },
  { value: "tamamlandı", label: "Tamamlandı" },
  { value: "iptal", label: "İptal" },
];

const RES_OPTIONS = ["Beklemede", "Onaylandı", "İptal"];

export default function TrainingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [training, setTraining] = useState(null);
  usePageTitle(training?.name || "Eğitim Detayı");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newEqName, setNewEqName] = useState("");
  const [newEqQty, setNewEqQty] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const [res, custs] = await Promise.all([
        api.get(`/trainings/${id}`),
        api.get("/customers"),
      ]);
      setTraining(res.data);
      setCustomers(
        [...custs.data].sort((a, b) =>
          (a.company_name || "").localeCompare(b.company_name || "", "tr")
        )
      );
    } catch (err) {
      toast.error("Eğitim bulunamadı");
      navigate("/trainings");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const save = async (patch) => {
    setSaving(true);
    try {
      const res = await api.put(`/trainings/${id}`, patch);
      setTraining(res.data);
      toast.success("Kaydedildi");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Kaydedilemedi");
    }
    setSaving(false);
  };

  const addEquipment = () => {
    if (!newEqName.trim()) return;
    const next = [
      ...(training.equipment || []),
      {
        id: `eq-${Date.now()}`,
        name: newEqName,
        quantity: Number(newEqQty) || 1,
        checked: false,
        notes: "",
      },
    ];
    setTraining({ ...training, equipment: next });
    save({ equipment: next });
    setNewEqName("");
    setNewEqQty(1);
  };

  const toggleEquipment = (eqId) => {
    const next = training.equipment.map((e) =>
      e.id === eqId ? { ...e, checked: !e.checked } : e
    );
    setTraining({ ...training, equipment: next });
    save({ equipment: next });
  };

  const removeEquipment = (eqId) => {
    const next = training.equipment.filter((e) => e.id !== eqId);
    setTraining({ ...training, equipment: next });
    save({ equipment: next });
  };

  const updateLogistics = (patch) => {
    const next = { ...(training.logistics || {}), ...patch };
    setTraining({ ...training, logistics: next });
    save({ logistics: next });
  };

  const changeCustomer = (custId) => {
    const c = customers.find((x) => x.id === custId);
    save({ customer_id: custId || "", customer_name: c ? c.company_name : "" });
  };

  if (loading || !training) {
    return <div className="p-10 text-[#5C5C5C]">Yükleniyor...</div>;
  }

  const eqDone = (training.equipment || []).filter((e) => e.checked).length;
  const eqTotal = (training.equipment || []).length;

  return (
    <div className="page-fade p-6 md:p-10 max-w-6xl mx-auto">
      <Link
        to="/trainings"
        className="inline-flex items-center gap-2 text-sm text-[#5C5C5C] hover:text-[#0A2540] mb-6"
        data-testid="back-to-trainings"
      >
        <ArrowLeft size={16} /> Eğitimler
      </Link>

      {/* Header */}
      <div className="enr-card p-8 mb-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
          <div className="flex-1">
            <p className="enr-kbd mb-2">EĞİTİM DETAYI</p>
            <h1 className="font-heading text-3xl md:text-4xl font-bold text-[#0A2540] tracking-tight mb-3">
              {training.name}
            </h1>
            {training.category && <p className="enr-kbd">{training.category.toUpperCase()}</p>}
          </div>
          <div className="flex flex-col gap-2 min-w-[180px]">
            <label className="enr-kbd">DURUM</label>
            <select
              value={training.status}
              onChange={(e) => save({ status: e.target.value })}
              className="px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] bg-white"
              data-testid="training-status-select"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#E2E8F0]">
          <div data-testid="training-customer-block">
            <div className="flex items-center gap-2 mb-1">
              <UsersIcon size={12} className="text-[#5C5C5C]" />
              <p className="enr-kbd">MÜŞTERİ</p>
            </div>
            <select
              value={training.customer_id || ""}
              onChange={(e) => changeCustomer(e.target.value)}
              className="w-full px-2 py-1.5 border border-[#E2E8F0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
              data-testid="training-customer-select"
            >
              <option value="">— Müşteri seç —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
            {training.customer_id && (
              <Link
                to={`/customers/${training.customer_id}`}
                className="text-xs text-[#E53935] hover:underline mt-1 inline-block"
                data-testid="training-customer-profile-link"
              >
                Müşteri profilini gör →
              </Link>
            )}
          </div>
          <DetailItem icon={User} label="EĞİTMEN" value={training.trainer || "—"} />
          <DetailItem
            icon={Calendar}
            label="TARİH"
            value={
              training.start_date
                ? `${training.start_date}${
                    training.end_date && training.end_date !== training.start_date
                      ? ` → ${training.end_date}`
                      : ""
                  }`
                : "—"
            }
          />
          <DetailItem
            icon={UsersIcon}
            label="KATILIMCI"
            value={training.participant_count ? `${training.participant_count} kişi` : "—"}
          />
        </div>

        {training.description && (
          <p className="text-[#5C5C5C] mt-6 pt-4 border-t border-[#E2E8F0] text-sm leading-relaxed">
            {training.description}
          </p>
        )}

        <div className="mt-6 pt-6 border-t border-[#E2E8F0] flex flex-wrap gap-3">
          <Link
            to="/notes"
            state={{ training_id: training.id, training_name: training.name }}
            className="btn-outline flex items-center gap-2"
            data-testid="open-ocr-for-training"
          >
            <Camera size={14} /> Not Fotoğrafı Yükle
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Equipment */}
        <div className="enr-card p-6" data-testid="equipment-card">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="enr-kbd mb-1">ARAÇ-GEREÇ</p>
              <h2 className="font-heading text-xl font-semibold text-[#0A2540]">İhtiyaç Listesi</h2>
            </div>
            {eqTotal > 0 && (
              <span className="enr-kbd">
                {eqDone}/{eqTotal} HAZIR
              </span>
            )}
          </div>

          <div className="flex gap-2 mb-5 pb-5 border-b border-[#E2E8F0]">
            <input
              value={newEqName}
              onChange={(e) => setNewEqName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addEquipment())}
              placeholder="Yeni malzeme ekle (örn: Projeksiyon, Flipchart)"
              className="flex-1 px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
              data-testid="new-equipment-input"
            />
            <input
              type="number"
              min={1}
              value={newEqQty}
              onChange={(e) => setNewEqQty(e.target.value)}
              className="w-16 px-2 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
              data-testid="new-equipment-qty"
            />
            <button onClick={addEquipment} className="btn-primary px-4" data-testid="add-equipment-button">
              <Plus size={14} />
            </button>
          </div>

          {(training.equipment || []).length === 0 ? (
            <div className="empty-state p-6 text-center text-sm text-[#5C5C5C]">
              Henüz araç-gereç eklenmedi.
            </div>
          ) : (
            <ul className="space-y-2" data-testid="equipment-list">
              {training.equipment.map((eq) => (
                <li
                  key={eq.id}
                  className="flex items-center gap-3 py-2 border-b border-[#E2E8F0] last:border-0"
                  data-testid={`equipment-row-${eq.id}`}
                >
                  <button
                    onClick={() => toggleEquipment(eq.id)}
                    className="flex-shrink-0"
                    data-testid={`toggle-equipment-${eq.id}`}
                  >
                    {eq.checked ? (
                      <CheckCircle2 size={18} className="text-[#0A2540]" />
                    ) : (
                      <Circle size={18} className="text-[#E2E8F0]" />
                    )}
                  </button>
                  <span
                    className={`flex-1 text-sm ${
                      eq.checked ? "line-through text-[#5C5C5C]" : "text-[#1A1A1A]"
                    }`}
                  >
                    {eq.name}
                  </span>
                  <span className="enr-kbd">x{eq.quantity}</span>
                  <button
                    onClick={() => removeEquipment(eq.id)}
                    className="p-1 hover:text-[#E53935]"
                    data-testid={`remove-equipment-${eq.id}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Logistics */}
        <div className="enr-card p-6" data-testid="logistics-card">
          <div className="mb-5">
            <p className="enr-kbd mb-1">LOJİSTİK</p>
            <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
              Konum & Ulaşım & Konaklama
            </h2>
          </div>

          <div className="space-y-4">
            <LogField
              icon={MapPin}
              label="EĞİTİM KONUMU / ŞEHİR"
              value={training.logistics?.location || ""}
              onChange={(v) => updateLogistics({ location: v })}
              testId="logistics-location"
            />
            <LogField
              icon={MapPin}
              label="MEKAN ADI / SALON"
              value={training.logistics?.venue_name || ""}
              onChange={(v) => updateLogistics({ venue_name: v })}
              testId="logistics-venue"
            />
            <LogCheckField
              icon={Bus}
              label="ULAŞIM DETAYI"
              value={training.logistics?.transportation || ""}
              checked={training.logistics?.transportation_checked}
              onChange={(v) => updateLogistics({ transportation: v })}
              onCheck={(c) => updateLogistics({ transportation_checked: c })}
              testId="logistics-transportation"
            />
            <LogCheckField
              icon={Bed}
              label="KONAKLAMA"
              value={training.logistics?.accommodation || ""}
              checked={training.logistics?.accommodation_checked}
              onChange={(v) => updateLogistics({ accommodation: v })}
              onCheck={(c) => updateLogistics({ accommodation_checked: c })}
              testId="logistics-accommodation"
            />
            <div>
              <label className="enr-kbd block mb-2">REZERVASYON DURUMU</label>
              <select
                value={training.logistics?.reservation_status || "Beklemede"}
                onChange={(e) => updateLogistics({ reservation_status: e.target.value })}
                className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] bg-white"
                data-testid="logistics-reservation-status"
              >
                {RES_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="enr-kbd block mb-2">EK NOTLAR</label>
              <textarea
                rows={2}
                value={training.logistics?.notes || ""}
                onChange={(e) => updateLogistics({ notes: e.target.value })}
                className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] resize-none text-sm"
                data-testid="logistics-notes"
              />
            </div>
          </div>
        </div>
      </div>

      {saving && (
        <div className="fixed bottom-6 right-6 bg-[#0A2540] text-white px-4 py-2 text-xs flex items-center gap-2">
          <Save size={12} /> Kaydediliyor...
        </div>
      )}
    </div>
  );
}

const DetailItem = ({ icon: Icon, label, value }) => (
  <div>
    <div className="flex items-center gap-2 mb-1">
      <Icon size={12} className="text-[#5C5C5C]" />
      <p className="enr-kbd">{label}</p>
    </div>
    <p className="text-sm font-medium text-[#0A2540] truncate">{value}</p>
  </div>
);

const LogField = ({ icon: Icon, label, value, onChange, testId }) => {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <div>
      <label className="enr-kbd block mb-2 flex items-center gap-2">
        <Icon size={12} /> {label}
      </label>
      <input
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => local !== value && onChange(local)}
        className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] text-sm"
        data-testid={testId}
      />
    </div>
  );
};

const LogCheckField = ({ icon: Icon, label, value, checked, onChange, onCheck, testId }) => {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="enr-kbd flex items-center gap-2">
          <Icon size={12} /> {label}
        </label>
        <button
          onClick={() => onCheck(!checked)}
          className="flex items-center gap-2 text-xs"
          data-testid={`${testId}-check`}
        >
          {checked ? (
            <CheckCircle2 size={14} className="text-[#0A2540]" />
          ) : (
            <Circle size={14} className="text-[#E2E8F0]" />
          )}
          <span className="text-[#5C5C5C]">{checked ? "Onaylı" : "Beklemede"}</span>
        </button>
      </div>
      <input
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => local !== value && onChange(local)}
        className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] text-sm"
        placeholder="Detayları girin..."
        data-testid={testId}
      />
    </div>
  );
};
