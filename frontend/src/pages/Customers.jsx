import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Plus, Upload, Trash2, Edit2, X, FileSpreadsheet, FileText as FileIcon, FolderOpen, CheckCircle2, AlertCircle, FileDown } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { TEMPERATURES, temperatureMeta } from "@/lib/constants";

import usePageTitle from "@/hooks/use-page-title";
const EMPTY = {
  company_name: "",
  contact_person: "",
  email: "",
  email2: "",
  phone: "",
  address: "",
  sector: "",
  temperature: "",
  notes: "",
};

export default function Customers() {
  usePageTitle("Müşteriler");
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [uploading, setUploading] = useState(false);
  const [importReport, setImportReport] = useState(null);
  const [search, setSearch] = useState("");
  const [tempFilter, setTempFilter] = useState("tümü");
  const [creatorFilter, setCreatorFilter] = useState("tümü");
  const fileRef = useRef(null);
  const folderRef = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/customers");
      setCustomers(res.data);
    } catch (err) {
      toast.error("Müşteriler yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/customers/${editing.id}`, form);
        toast.success("Müşteri güncellendi");
      } else {
        await api.post("/customers", form);
        toast.success("Müşteri eklendi");
      }
      setForm(EMPTY);
      setEditing(null);
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Hata oluştu");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bu müşteriyi silmek istediğinize emin misiniz?")) return;
    try {
      await api.delete(`/customers/${id}`);
      toast.success("Müşteri silindi");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Silinemedi");
    }
  };

  const handleEdit = (c) => {
    setEditing(c);
    setForm({
      company_name: c.company_name || "",
      contact_person: c.contact_person || "",
      email: c.email || "",
      email2: c.email2 || "",
      phone: c.phone || "",
      address: c.address || "",
      sector: c.sector || "",
      temperature: c.temperature || "",
      notes: c.notes || "",
    });
    setShowForm(true);
  };

  const handleBulkUpload = async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;

    // Filter only supported types
    const supported = fileList.filter((f) => {
      const n = f.name.toLowerCase();
      return n.endsWith(".xlsx") || n.endsWith(".xls") || n.endsWith(".docx");
    });

    if (supported.length === 0) {
      toast.error("Klasörde desteklenen dosya bulunamadı (.xlsx, .xls, .docx)");
      if (fileRef.current) fileRef.current.value = "";
      if (folderRef.current) folderRef.current.value = "";
      return;
    }

    setUploading(true);
    setImportReport(null);
    const fd = new FormData();
    supported.forEach((f) => fd.append("files", f));

    try {
      const res = await api.post("/customers/bulk-import", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setImportReport(res.data);
      if (res.data.imported > 0) {
        toast.success(
          `${res.data.imported} müşteri eklendi (${res.data.files_processed} dosya işlendi${
            res.data.skipped ? `, ${res.data.skipped} mükerrer atlandı` : ""
          })`
        );
      } else if (res.data.skipped > 0) {
        toast.info(`${res.data.skipped} satır mükerrer olduğu için atlandı`);
      } else {
        toast.error("Hiç müşteri bulunamadı. Detayları aşağıdaki rapora bakın.");
      }
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "İçeri aktarım hatası");
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (folderRef.current) folderRef.current.value = "";
  };

  const downloadTemplate = async () => {
    try {
      const res = await api.get("/customers/template", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "musteri_sablonu.xlsx";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Şablon indirildi — doldurup 'Dosya(lar) Yükle' ile geri yükleyin");
    } catch {
      toast.error("Şablon indirilemedi");
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      c.company_name?.toLowerCase().includes(q) ||
      c.contact_person?.toLowerCase().includes(q) ||
      c.sector?.toLowerCase().includes(q);
    const matchesTemp =
      tempFilter === "tümü" ||
      (tempFilter === "belirtilmedi" ? !c.temperature : c.temperature === tempFilter);
    const matchesCreator =
      creatorFilter === "tümü" ||
      (creatorFilter === "bilinmiyor"
        ? !c.created_by_name
        : c.created_by_name === creatorFilter);
    return matchesSearch && matchesTemp && matchesCreator;
  });

  const creators = [...new Set(customers.map((c) => c.created_by_name).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "tr")
  );
  const unknownCreatorCount = customers.filter((c) => !c.created_by_name).length;

  const countFor = (value) =>
    value === "tümü"
      ? customers.length
      : value === "belirtilmedi"
      ? customers.filter((c) => !c.temperature).length
      : customers.filter((c) => c.temperature === value).length;

  const FILTER_TABS = [
    { value: "tümü", label: "Tümü" },
    ...TEMPERATURES.map((t) => ({ value: t.value, label: t.label, dot: t.dot })),
    { value: "belirtilmedi", label: "Belirtilmedi" },
  ];

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="enr-kbd mb-2">CRM</p>
          <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">Müşteriler</h1>
          <p className="text-[#5C5C5C] mt-2">Kurumsal müşteri kayıtları ve toplu içeri aktarım.</p>
        </div>
        <div className="flex gap-3 flex-wrap">
          <input
            type="file"
            ref={fileRef}
            onChange={handleBulkUpload}
            accept=".xlsx,.xls,.docx"
            multiple
            className="hidden"
            data-testid="bulk-import-input"
          />
          <input
            type="file"
            ref={folderRef}
            onChange={handleBulkUpload}
            webkitdirectory=""
            directory=""
            multiple
            className="hidden"
            data-testid="bulk-import-folder-input"
          />
          <button
            onClick={downloadTemplate}
            className="btn-outline flex items-center gap-2"
            data-testid="download-template-button"
          >
            <FileDown size={16} /> Şablon İndir
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="btn-outline flex items-center gap-2"
            data-testid="bulk-import-button"
          >
            <Upload size={16} />
            {uploading ? "Aktarılıyor..." : "Dosya(lar) Yükle"}
          </button>
          <button
            onClick={() => folderRef.current?.click()}
            disabled={uploading}
            className="btn-outline flex items-center gap-2"
            data-testid="bulk-import-folder-button"
          >
            <FolderOpen size={16} /> Klasör Yükle
          </button>
          <button
            onClick={() => {
              setEditing(null);
              setForm(EMPTY);
              setShowForm(true);
            }}
            className="btn-primary flex items-center gap-2"
            data-testid="add-customer-button"
          >
            <Plus size={16} /> Yeni Müşteri
          </button>
        </div>
      </div>

      {/* Bulk import drop zone */}
      <div
        onClick={() => fileRef.current?.click()}
        className="empty-state p-6 mb-4 cursor-pointer hover:border-[#0A2540] transition-colors"
        data-testid="bulk-import-zone"
      >
        <div className="flex items-center justify-center gap-3 text-[#5C5C5C]">
          <div className="flex gap-2">
            <FileSpreadsheet size={20} className="text-[#0A2540]" />
            <FileIcon size={20} className="text-[#E53935]" />
          </div>
          <p className="text-sm text-center">
            <strong className="text-[#0A2540]">Excel (.xlsx)</strong> veya{" "}
            <strong className="text-[#0A2540]">Word (.docx)</strong> dosyalarını yükleyin —
            <strong> birden fazla dosya seçebilir</strong> veya{" "}
            <strong>tüm klasörü</strong> yükleyebilirsiniz. Başlık olmasa bile sütunları otomatik tanırız.
          </p>
        </div>
      </div>

      {/* Import report */}
      {importReport && (
        <div className="enr-card p-5 mb-6" data-testid="import-report">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              {importReport.imported > 0 ? (
                <CheckCircle2 size={18} className="text-green-600" />
              ) : (
                <AlertCircle size={18} className="text-[#E53935]" />
              )}
              <p className="font-heading font-semibold text-[#0A2540]">
                {importReport.imported} müşteri eklendi · {importReport.skipped} atlandı ·{" "}
                {importReport.files_processed} dosya
              </p>
            </div>
            <button
              onClick={() => setImportReport(null)}
              className="text-xs text-[#5C5C5C] hover:text-[#0A2540]"
              data-testid="close-import-report"
            >
              <X size={14} />
            </button>
          </div>
          <ul className="space-y-2 text-sm">
            {importReport.file_results.map((r, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-1.5 border-b border-[#E2E8F0] last:border-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <FileSpreadsheet size={14} className="text-[#0A2540] flex-shrink-0" />
                  <span className="text-[#0A2540] truncate" title={r.file}>{r.file}</span>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  {r.error ? (
                    <span className="text-[#E53935] text-xs">{r.error}</span>
                  ) : (
                    <>
                      <span className="enr-kbd text-green-700">+{r.imported}</span>
                      {r.skipped > 0 && <span className="enr-kbd">~{r.skipped}</span>}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Müşteri ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-4 py-2 border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent w-full md:w-80"
          data-testid="search-customer-input"
        />
        <div className="flex flex-wrap gap-2" data-testid="temperature-filter">
          {FILTER_TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTempFilter(t.value)}
              className={`px-3 py-2 text-sm border transition-colors flex items-center gap-2 ${
                tempFilter === t.value
                  ? "bg-[#0A2540] text-white border-[#0A2540]"
                  : "bg-white text-[#5C5C5C] border-[#E2E8F0] hover:border-[#0A2540]/40"
              }`}
              data-testid={`temp-filter-${t.value}`}
            >
              {t.dot && <span className={`w-2 h-2 rounded-full ${t.dot}`} />}
              {t.label}
              <span className={`text-xs ${tempFilter === t.value ? "opacity-70" : "opacity-60"}`}>
                {countFor(t.value)}
              </span>
            </button>
          ))}
        </div>
        <select
          value={creatorFilter}
          onChange={(e) => setCreatorFilter(e.target.value)}
          className="px-3 py-2 border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent md:ml-auto"
          data-testid="creator-filter-select"
        >
          <option value="tümü">Kaydeden: Tümü ({customers.length})</option>
          {creators.map((name) => (
            <option key={name} value={name}>
              Kaydeden: {name} (
              {customers.filter((c) => c.created_by_name === name).length})
            </option>
          ))}
          {unknownCreatorCount > 0 && (
            <option value="bilinmiyor">Kaydeden: Bilinmiyor ({unknownCreatorCount})</option>
          )}
        </select>
      </div>

      <div className="enr-card overflow-hidden" data-testid="customers-table">
        {loading ? (
          <div className="p-8 text-center text-[#5C5C5C]">Yükleniyor...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-[#5C5C5C]">
            <Users size={32} className="mx-auto mb-3 text-[#0A2540]" />
            <p className="font-medium text-[#0A2540]">Müşteri bulunamadı</p>
            <p className="text-sm mt-2">Yeni müşteri ekleyin veya toplu içeri aktarım yapın.</p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0]">
              <tr>
                <th className="text-left px-6 py-4 enr-kbd">ŞİRKET</th>
                <th className="text-left px-6 py-4 enr-kbd">SICAKLIK</th>
                <th className="text-left px-6 py-4 enr-kbd">YETKİLİ</th>
                <th className="text-left px-6 py-4 enr-kbd hidden md:table-cell">SEKTÖR</th>
                <th className="text-left px-6 py-4 enr-kbd hidden lg:table-cell">İLETİŞİM</th>
                <th className="text-left px-6 py-4 enr-kbd hidden md:table-cell">KAYDEDEN</th>
                <th className="text-right px-6 py-4 enr-kbd">İŞLEM</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-[#E2E8F0] last:border-0 hover:bg-[#F8F9FA] transition-colors"
                  data-testid={`customer-row-${c.id}`}
                >
                  <td className="px-6 py-4">
                    <Link
                      to={`/customers/${c.id}`}
                      className="font-medium text-[#0A2540] hover:text-[#E53935]"
                      data-testid={`customer-link-${c.id}`}
                    >
                      {c.company_name}
                    </Link>
                    {c.address && (
                      <div className="text-xs text-[#5C5C5C] mt-1 truncate max-w-xs">{c.address}</div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {temperatureMeta(c.temperature) ? (
                      <span
                        className={`enr-kbd px-2 py-1 inline-flex items-center gap-1.5 ${
                          temperatureMeta(c.temperature).badge
                        }`}
                        data-testid={`customer-temp-${c.id}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${temperatureMeta(c.temperature).dot}`}
                        />
                        {temperatureMeta(c.temperature).label.toUpperCase()}
                      </span>
                    ) : (
                      <span className="text-xs text-[#5C5C5C]" data-testid={`customer-temp-${c.id}`}>
                        —
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-[#1A1A1A]">{c.contact_person || "-"}</td>
                  <td className="px-6 py-4 text-sm text-[#5C5C5C] hidden md:table-cell">
                    {c.sector || "-"}
                  </td>
                  <td className="px-6 py-4 text-sm text-[#5C5C5C] hidden lg:table-cell">
                    <div>{c.email || "-"}</div>
                    {c.email2 && <div className="text-xs">{c.email2}</div>}
                    <div className="text-xs">{c.phone || ""}</div>
                  </td>
                  <td
                    className="px-6 py-4 text-sm hidden md:table-cell"
                    data-testid={`customer-creator-${c.id}`}
                  >
                    {c.created_by_name ? (
                      <span className="inline-flex items-center gap-2 text-[#0A2540]">
                        <span className="w-6 h-6 bg-[#0A2540] text-white text-[10px] font-semibold flex items-center justify-center flex-shrink-0">
                          {c.created_by_name.charAt(0).toUpperCase()}
                        </span>
                        {c.created_by_name}
                      </span>
                    ) : (
                      <span className="text-xs text-[#5C5C5C]">Bilinmiyor</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => handleEdit(c)}
                        className="p-2 hover:bg-[#0A2540]/5 transition-colors"
                        data-testid={`edit-customer-${c.id}`}
                        aria-label="Düzenle"
                      >
                        <Edit2 size={14} className="text-[#0A2540]" />
                      </button>
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="p-2 hover:bg-[#E53935]/5 transition-colors"
                        data-testid={`delete-customer-${c.id}`}
                        aria-label="Sil"
                      >
                        <Trash2 size={14} className="text-[#E53935]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Form modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            className="bg-white border border-[#E2E8F0] w-full max-w-2xl max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
            data-testid="customer-form-modal"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-heading text-xl font-semibold text-[#0A2540]">
                {editing ? "Müşteri Düzenle" : "Yeni Müşteri"}
              </h3>
              <button onClick={() => setShowForm(false)} data-testid="close-form-button">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="enr-kbd block mb-2">ŞİRKET ADI *</label>
                  <input
                    required
                    value={form.company_name}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-name-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">YETKİLİ KİŞİ</label>
                  <input
                    value={form.contact_person}
                    onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-contact-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">SEKTÖR</label>
                  <input
                    value={form.sector}
                    onChange={(e) => setForm({ ...form, sector: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-sector-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">MÜŞTERİ SICAKLIĞI</label>
                  <select
                    value={form.temperature}
                    onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-temperature-select"
                  >
                    <option value="">Belirtilmedi</option>
                    {TEMPERATURES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="enr-kbd block mb-2">E-POSTA</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-email-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">E-POSTA 2</label>
                  <input
                    type="email"
                    value={form.email2}
                    onChange={(e) => setForm({ ...form, email2: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-email2-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">TELEFON</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-phone-input"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="enr-kbd block mb-2">ADRES</label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="customer-address-input"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="enr-kbd block mb-2">NOTLAR</label>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent resize-none"
                    data-testid="customer-notes-input"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setShowForm(false)} className="btn-outline">
                  İptal
                </button>
                <button type="submit" className="btn-primary" data-testid="save-customer-button">
                  {editing ? "Güncelle" : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Users({ size, className }) {
  // shorthand inline icon (avoid duplicate imports)
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
