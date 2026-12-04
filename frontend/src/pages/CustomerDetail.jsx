import { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Calendar,
  FileText,
  GraduationCap,
  Plus,
  Clock,
  Upload,
  Download,
  Paperclip,
  X,
} from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { TEMPERATURES, temperatureMeta } from "@/lib/constants";

import usePageTitle from "@/hooks/use-page-title";
const STATUS_COLORS = {
  planlandı: "bg-[#0A2540]/10 text-[#0A2540]",
  "devam-ediyor": "bg-[#E53935]/10 text-[#E53935]",
  tamamlandı: "bg-green-100 text-green-800",
  iptal: "bg-gray-100 text-gray-600",
};

const STATUS_LABELS = {
  planlandı: "PLANLANDI",
  "devam-ediyor": "DEVAM EDİYOR",
  tamamlandı: "TAMAMLANDI",
  iptal: "İPTAL",
};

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

const fmtSize = (b) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" }) : "—";

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState(null);
  usePageTitle(customer?.company_name || "Müşteri Detayı");
  const [trainings, setTrainings] = useState([]);
  const [reports, setReports] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [files, setFiles] = useState([]);
  const [reportFiles, setReportFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [contactForm, setContactForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: "Telefon",
    description: "",
  });
  const fileInputRef = useRef(null);
  const reportFileInputRef = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const [c, t, r, ct, f, rf] = await Promise.all([
        api.get(`/customers/${id}`),
        api.get(`/customers/${id}/trainings`),
        api.get(`/customers/${id}/reports`),
        api.get(`/customers/${id}/contacts`),
        api.get(`/customers/${id}/files`, { params: { category: "genel" } }),
        api.get(`/customers/${id}/files`, { params: { category: "rapor" } }),
      ]);
      setCustomer(c.data);
      setTrainings(t.data);
      setReports(r.data);
      setContacts(ct.data);
      setFiles(f.data);
      setReportFiles(rf.data);
    } catch (err) {
      toast.error("Müşteri bulunamadı");
      navigate("/customers");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const updateTemperature = async (value) => {
    try {
      const res = await api.put(`/customers/${id}`, { temperature: value });
      setCustomer(res.data);
      toast.success(value ? `Sıcaklık "${value}" olarak güncellendi` : "Sıcaklık temizlendi");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Sıcaklık güncellenemedi");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Bu müşteriyi ve tüm bağlı verileri etkileyecek silme işlemini onaylıyor musunuz?"))
      return;
    try {
      await api.delete(`/customers/${id}`);
      toast.success("Müşteri silindi");
      navigate("/customers");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Silinemedi");
    }
  };

  const addContact = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/customers/${id}/contacts`, contactForm);
      toast.success("Temas kaydı eklendi");
      setContactForm({ date: new Date().toISOString().slice(0, 10), type: "Telefon", description: "" });
      const res = await api.get(`/customers/${id}/contacts`);
      setContacts(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eklenemedi");
    }
  };

  const deleteContact = async (contactId) => {
    try {
      await api.delete(`/customers/${id}/contacts/${contactId}`);
      setContacts((prev) => prev.filter((c) => c.id !== contactId));
      toast.success("Kayıt silindi");
    } catch {
      toast.error("Silinemedi");
    }
  };

  const handleFileUpload = async (e, category = "genel") => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      toast.error("Dosya 10 MB'den büyük olamaz");
      e.target.value = "";
      return;
    }
    const setBusy = category === "rapor" ? setUploadingReport : setUploadingFile;
    setBusy(true);
    const fd = new FormData();
    fd.append("file", f);
    fd.append("category", category);
    try {
      await api.post(`/customers/${id}/files`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Dosya yüklendi");
      const res = await api.get(`/customers/${id}/files`, { params: { category } });
      (category === "rapor" ? setReportFiles : setFiles)(res.data);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Yüklenemedi");
    }
    setBusy(false);
    e.target.value = "";
  };

  const downloadFile = async (f) => {
    try {
      const res = await api.get(`/customers/${id}/files/${f.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("İndirilemedi");
    }
  };

  const deleteFile = async (fileId, category = "genel") => {
    if (!window.confirm("Bu dosyayı silmek istediğinize emin misiniz?")) return;
    try {
      await api.delete(`/customers/${id}/files/${fileId}`);
      (category === "rapor" ? setReportFiles : setFiles)((prev) =>
        prev.filter((f) => f.id !== fileId)
      );
      toast.success("Dosya silindi");
    } catch {
      toast.error("Silinemedi");
    }
  };

  if (loading || !customer) {
    return <div className="p-10 text-[#5C5C5C]">Yükleniyor...</div>;
  }

  const completed = trainings.filter((t) => t.status === "tamamlandı").length;
  const upcoming = trainings.filter((t) =>
    ["planlandı", "devam-ediyor"].includes(t.status)
  ).length;

  return (
    <div className="page-fade p-6 md:p-10 max-w-6xl mx-auto">
      <Link
        to="/customers"
        className="inline-flex items-center gap-2 text-sm text-[#5C5C5C] hover:text-[#0A2540] mb-6"
        data-testid="back-to-customers"
      >
        <ArrowLeft size={16} /> Müşteriler
      </Link>

      {/* Header */}
      <div className="enr-card p-8 mb-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-6">
          <div className="flex-1">
            <p className="enr-kbd mb-2">MÜŞTERİ DETAYI</p>
            <h1
              className="font-heading text-3xl md:text-4xl font-bold text-[#0A2540] tracking-tight mb-3"
              data-testid="customer-detail-name"
            >
              {customer.company_name}
            </h1>
            {customer.sector && <p className="enr-kbd">{customer.sector.toUpperCase()}</p>}
            <div className="flex items-center gap-2 mt-4">
              {temperatureMeta(customer.temperature) && (
                <span
                  className={`enr-kbd px-2 py-1 inline-flex items-center gap-1.5 ${
                    temperatureMeta(customer.temperature).badge
                  }`}
                  data-testid="customer-detail-temperature-badge"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${temperatureMeta(customer.temperature).dot}`}
                  />
                  {temperatureMeta(customer.temperature).label.toUpperCase()}
                </span>
              )}
              <select
                value={customer.temperature || ""}
                onChange={(e) => updateTemperature(e.target.value)}
                className="px-2 py-1 text-xs border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                data-testid="customer-detail-temperature-select"
              >
                <option value="">Sıcaklık: Belirtilmedi</option>
                {TEMPERATURES.map((t) => (
                  <option key={t.value} value={t.value}>
                    Sıcaklık: {t.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-[#5C5C5C] mt-3" data-testid="customer-detail-creator">
              Kaydeden:{" "}
              <span className="text-[#0A2540] font-medium">
                {customer.created_by_name || "Bilinmiyor"}
              </span>
              {customer.created_at && (
                <>
                  {" · "}
                  {new Date(customer.created_at).toLocaleDateString("tr-TR", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleDelete}
              className="btn-outline flex items-center gap-2 text-[#E53935] border-[#E53935]/30 hover:bg-[#E53935]/5"
              data-testid="delete-customer-detail"
            >
              <Trash2 size={14} /> Sil
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#E2E8F0]">
          <Item icon={Briefcase} label="YETKİLİ" value={customer.contact_person || "—"} testId="contact-yetkili" />
          <Item icon={Mail} label="E-POSTA" value={customer.email || "—"} testId="contact-email" />
          {customer.email2 && (
            <Item icon={Mail} label="E-POSTA 2" value={customer.email2} testId="contact-email2" />
          )}
          <Item icon={Phone} label="TELEFON" value={customer.phone || "—"} testId="contact-phone" />
          <Item icon={MapPin} label="ADRES" value={customer.address || "—"} testId="contact-address" />
        </div>

        {customer.notes && (
          <div className="mt-6 pt-4 border-t border-[#E2E8F0]">
            <p className="enr-kbd mb-2">NOTLAR</p>
            <p className="text-sm text-[#1A1A1A] leading-relaxed">{customer.notes}</p>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="TOPLAM EĞİTİM" value={trainings.length} testId="stat-total-trainings" />
        <Stat label="TAMAMLANAN" value={completed} testId="stat-completed-trainings" />
        <Stat label="YAKLAŞAN" value={upcoming} testId="stat-upcoming-trainings" />
        <div className="enr-card p-5" data-testid="stat-last-contact">
          <p className="enr-kbd mb-2">SON TEMAS</p>
          <p className="font-heading text-lg font-bold text-[#0A2540]">
            {contacts.length > 0 ? fmtDate(contacts[0].date) : "—"}
          </p>
          {contacts.length > 0 && (
            <p className="text-xs text-[#5C5C5C] mt-1">{contacts[0].type}</p>
          )}
        </div>
      </div>

      {/* Contacts & Files */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Contact history */}
        <div className="enr-card p-6" data-testid="contact-history-card">
          <div className="mb-5">
            <p className="enr-kbd mb-1">İLETİŞİM</p>
            <h2 className="font-heading text-xl font-semibold text-[#0A2540]">Temas Geçmişi</h2>
          </div>

          <form onSubmit={addContact} className="space-y-3 mb-5 pb-5 border-b border-[#E2E8F0]">
            <div className="flex gap-3">
              <input
                type="date"
                required
                value={contactForm.date}
                onChange={(e) => setContactForm({ ...contactForm, date: e.target.value })}
                className="px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                data-testid="contact-date-input"
              />
              <select
                value={contactForm.type}
                onChange={(e) => setContactForm({ ...contactForm, type: e.target.value })}
                className="px-3 py-2 border border-[#E2E8F0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent flex-1"
                data-testid="contact-type-select"
              >
                {CONTACT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-3">
              <input
                type="text"
                required
                placeholder="Ne konuşuldu / ne oldu?"
                value={contactForm.description}
                onChange={(e) => setContactForm({ ...contactForm, description: e.target.value })}
                className="px-3 py-2 border border-[#E2E8F0] text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                data-testid="contact-description-input"
              />
              <button type="submit" className="btn-primary flex items-center gap-1.5 text-sm" data-testid="add-contact-button">
                <Plus size={14} /> Ekle
              </button>
            </div>
          </form>

          {contacts.length === 0 ? (
            <div className="empty-state p-6 text-center text-sm text-[#5C5C5C]" data-testid="empty-contacts">
              <Clock size={24} className="mx-auto mb-2 text-[#0A2540]" />
              Henüz temas kaydı yok. İlk kaydı yukarıdan ekleyin.
            </div>
          ) : (
            <ul className="space-y-3 max-h-80 overflow-y-auto" data-testid="contacts-list">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-start gap-3 group" data-testid={`contact-entry-${c.id}`}>
                  <span className={`enr-kbd px-2 py-1 flex-shrink-0 whitespace-nowrap ${CONTACT_TYPE_STYLES[c.type] || "bg-gray-100"}`}>
                    {c.type?.toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#1A1A1A] leading-snug">{c.description}</p>
                    <p className="text-xs text-[#5C5C5C] mt-0.5">{fmtDate(c.date)}</p>
                  </div>
                  <button
                    onClick={() => deleteContact(c.id)}
                    className="p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#E53935]/5"
                    data-testid={`delete-contact-${c.id}`}
                    aria-label="Kaydı sil"
                  >
                    <X size={13} className="text-[#E53935]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Sent files */}
        <div className="enr-card p-6" data-testid="customer-files-card">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="enr-kbd mb-1">DOSYALAR</p>
              <h2 className="font-heading text-xl font-semibold text-[#0A2540]">Gönderilen Dosyalar</h2>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden"
              data-testid="customer-file-input"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingFile}
              className="btn-outline text-xs flex items-center gap-1.5"
              data-testid="upload-customer-file-button"
            >
              <Upload size={13} /> {uploadingFile ? "Yükleniyor..." : "Dosya Yükle"}
            </button>
          </div>

          {files.length === 0 ? (
            <div className="empty-state p-6 text-center text-sm text-[#5C5C5C]" data-testid="empty-files">
              <Paperclip size={24} className="mx-auto mb-2 text-[#0A2540]" />
              Henüz dosya yüklenmedi. Müşteriye gönderdiğiniz dosyaları buraya ekleyin (maks. 10 MB).
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] max-h-80 overflow-y-auto" data-testid="files-list">
              {files.map((f) => (
                <li key={f.id} className="py-3 flex items-center gap-3" data-testid={`file-entry-${f.id}`}>
                  <FileText size={16} className="text-[#0A2540] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#0A2540] truncate" title={f.filename}>
                      {f.filename}
                    </p>
                    <p className="text-xs text-[#5C5C5C] mt-0.5">
                      {fmtSize(f.size)} · {fmtDate(f.uploaded_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => downloadFile(f)}
                    className="p-2 hover:bg-[#0A2540]/5 transition-colors"
                    data-testid={`download-file-${f.id}`}
                    aria-label="İndir"
                  >
                    <Download size={14} className="text-[#0A2540]" />
                  </button>
                  <button
                    onClick={() => deleteFile(f.id)}
                    className="p-2 hover:bg-[#E53935]/5 transition-colors"
                    data-testid={`delete-file-${f.id}`}
                    aria-label="Sil"
                  >
                    <Trash2 size={14} className="text-[#E53935]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Trainings history */}
      <div className="enr-card p-6 mb-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="enr-kbd mb-1">GEÇMİŞ & PLAN</p>
            <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
              Eğitim Geçmişi
            </h2>
          </div>
          <Link to="/trainings" className="btn-outline text-xs flex items-center gap-1">
            <Plus size={12} /> Yeni Eğitim
          </Link>
        </div>

        {trainings.length === 0 ? (
          <div className="empty-state p-8 text-center text-sm text-[#5C5C5C]" data-testid="empty-customer-trainings">
            <GraduationCap size={28} className="mx-auto mb-3 text-[#0A2540]" />
            Bu müşteri için henüz eğitim planlanmadı.
          </div>
        ) : (
          <ul className="divide-y divide-[#E2E8F0]" data-testid="customer-trainings-list">
            {trainings.map((t) => (
              <li key={t.id} className="py-3">
                <Link
                  to={`/trainings/${t.id}`}
                  className="flex items-start justify-between gap-4 group"
                  data-testid={`customer-training-${t.id}`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-[#0A2540] group-hover:text-[#E53935] truncate">
                      {t.name}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-[#5C5C5C] mt-1">
                      {t.start_date && (
                        <span className="flex items-center gap-1">
                          <Calendar size={11} /> {t.start_date}
                        </span>
                      )}
                      {t.trainer && <span>· {t.trainer}</span>}
                      {t.category && <span>· {t.category}</span>}
                    </div>
                  </div>
                  <span
                    className={`enr-kbd px-2 py-1 flex-shrink-0 ${
                      STATUS_COLORS[t.status] || "bg-gray-100"
                    }`}
                  >
                    {STATUS_LABELS[t.status] || t.status?.toUpperCase()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Reports */}
      <div className="enr-card p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="enr-kbd mb-1">ARŞİV</p>
            <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
              Değerlendirme Raporları
            </h2>
          </div>
          <input
            type="file"
            ref={reportFileInputRef}
            onChange={(e) => handleFileUpload(e, "rapor")}
            className="hidden"
            data-testid="report-file-input"
          />
          <button
            onClick={() => reportFileInputRef.current?.click()}
            disabled={uploadingReport}
            className="btn-outline text-xs flex items-center gap-1.5"
            data-testid="upload-report-file-button"
          >
            <Upload size={13} /> {uploadingReport ? "Yükleniyor..." : "Dosya Yükle"}
          </button>
        </div>

        {reportFiles.length > 0 && (
          <div className="mb-5">
            <p className="enr-kbd mb-2">YÜKLENEN RAPOR DOSYALARI</p>
            <ul className="divide-y divide-[#E2E8F0]" data-testid="report-files-list">
              {reportFiles.map((f) => (
                <li key={f.id} className="py-3 flex items-center gap-3" data-testid={`report-file-entry-${f.id}`}>
                  <FileText size={16} className="text-[#E53935] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#0A2540] truncate" title={f.filename}>
                      {f.filename}
                    </p>
                    <p className="text-xs text-[#5C5C5C] mt-0.5">
                      {fmtSize(f.size)} · {fmtDate(f.uploaded_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => downloadFile(f)}
                    className="p-2 hover:bg-[#0A2540]/5 transition-colors"
                    data-testid={`download-report-file-${f.id}`}
                    aria-label="İndir"
                  >
                    <Download size={14} className="text-[#0A2540]" />
                  </button>
                  <button
                    onClick={() => deleteFile(f.id, "rapor")}
                    className="p-2 hover:bg-[#E53935]/5 transition-colors"
                    data-testid={`delete-report-file-${f.id}`}
                    aria-label="Sil"
                  >
                    <Trash2 size={14} className="text-[#E53935]" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {reports.length === 0 && reportFiles.length === 0 ? (
          <div className="empty-state p-8 text-center text-sm text-[#5C5C5C]" data-testid="empty-customer-reports">
            <FileText size={28} className="mx-auto mb-3 text-[#0A2540]" />
            Bu müşteri için henüz rapor yok. AI ile üretin veya bilgisayarınızdan yükleyin (maks. 10 MB).
          </div>
        ) : reports.length === 0 ? null : (
          <ul className="divide-y divide-[#E2E8F0]" data-testid="customer-reports-list">
            {reports.map((r) => (
              <li key={r.id} className="py-3">
                <Link
                  to={`/reports/${r.id}`}
                  className="flex items-center justify-between gap-4 group"
                  data-testid={`customer-report-${r.id}`}
                >
                  <div className="flex-1 min-w-0 flex items-center gap-3">
                    <FileText size={18} className="text-[#0A2540] flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-[#0A2540] group-hover:text-[#E53935] truncate">
                        {r.training_name}
                      </p>
                      <p className="text-xs text-[#5C5C5C] mt-0.5">
                        {new Date(r.created_at).toLocaleDateString("tr-TR", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>
                  <span className="enr-kbd">GÖRÜNTÜLE →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const Item = ({ icon: Icon, label, value, testId }) => (
  <div data-testid={testId}>
    <div className="flex items-center gap-2 mb-1">
      <Icon size={12} className="text-[#5C5C5C]" />
      <p className="enr-kbd">{label}</p>
    </div>
    <p className="text-sm font-medium text-[#0A2540] break-words">{value}</p>
  </div>
);

const Stat = ({ label, value, testId }) => (
  <div className="enr-card p-5" data-testid={testId}>
    <p className="enr-kbd mb-2">{label}</p>
    <p className="font-heading text-3xl font-bold text-[#0A2540]">{value}</p>
  </div>
);
