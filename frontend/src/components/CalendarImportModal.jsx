import { useState, useRef } from "react";
import { X, Upload, Loader2, FileSpreadsheet, CheckCircle2 } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

export default function CalendarImportModal({ open, onClose, customers, onImported }) {
  const [file, setFile] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [sheetName, setSheetName] = useState("");
  const [trainer, setTrainer] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [customerId, setCustomerId] = useState("");
  const [loadingSheets, setLoadingSheets] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  if (!open) return null;

  const reset = () => {
    setFile(null);
    setSheets([]);
    setSheetName("");
    setTrainer("");
    setCustomerId("");
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const closeAll = () => {
    reset();
    onClose();
  };

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setSheets([]);
    setSheetName("");
    setResult(null);
    setLoadingSheets(true);
    const fd = new FormData();
    fd.append("file", f);
    try {
      const res = await api.post("/trainings/calendar-sheets", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setSheets(res.data.sheets || []);
      if (res.data.sheets?.[0]) {
        setSheetName(res.data.sheets[0]);
        setTrainer(res.data.sheets[0]);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Excel okunamadı");
    }
    setLoadingSheets(false);
  };

  const handleImport = async () => {
    if (!file || !sheetName) {
      toast.error("Önce dosya ve sayfa seçin");
      return;
    }
    setImporting(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("sheet_name", sheetName);
    fd.append("trainer", trainer);
    fd.append("year", String(year));
    if (customerId) {
      fd.append("customer_id", customerId);
      const cust = customers.find((c) => c.id === customerId);
      if (cust) fd.append("customer_name", cust.company_name);
    }
    try {
      const res = await api.post("/trainings/import-calendar", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(res.data);
      toast.success(
        `${res.data.imported} eğitim eklendi${res.data.skipped ? `, ${res.data.skipped} mükerrer atlandı` : ""}`
      );
      onImported?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "İçe aktarım hatası");
    }
    setImporting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={closeAll}
    >
      <div
        className="bg-white border border-[#E2E8F0] w-full max-w-2xl max-h-[92vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
        data-testid="calendar-import-modal"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <p className="enr-kbd mb-1">İÇE AKTARIM</p>
            <h3 className="font-heading text-xl font-semibold text-[#0A2540]">
              Yıllık Takvim İçe Aktar
            </h3>
          </div>
          <button onClick={closeAll} data-testid="close-import-modal">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-[#5C5C5C]">
            E&amp;R Yıllık Overview Excel dosyasını yükleyin. Sayfalardaki etkinlikler eğitim olarak içe aktarılır;
            çok günlü etkinlikler (örn. 3 günlük Aİ-KOÇLUK) tek bir eğitim olarak gruplanır. Resmî tatil ve
            "xxx" işaretli günler otomatik atlanır.
          </p>

          {/* Step 1: File */}
          <div>
            <label className="enr-kbd block mb-2">1. EXCEL DOSYASI (.XLSX)</label>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFile}
              className="hidden"
              data-testid="calendar-file-input"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="empty-state w-full p-4 hover:border-[#0A2540] transition-colors flex items-center justify-center gap-3"
              data-testid="calendar-pick-file"
            >
              <FileSpreadsheet size={20} className="text-[#0A2540]" />
              <span className="text-sm text-[#0A2540] font-medium">
                {file ? file.name : "Excel dosyası seçin..."}
              </span>
            </button>
          </div>

          {/* Step 2: Sheet selection */}
          {(loadingSheets || sheets.length > 0) && (
            <div>
              <label className="enr-kbd block mb-2">2. EĞİTMEN SAYFASI</label>
              {loadingSheets ? (
                <div className="text-sm text-[#5C5C5C] flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Sayfalar okunuyor...
                </div>
              ) : (
                <select
                  value={sheetName}
                  onChange={(e) => {
                    setSheetName(e.target.value);
                    setTrainer(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] bg-white"
                  data-testid="calendar-sheet-select"
                >
                  {sheets.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Step 3: Trainer & Year */}
          {sheetName && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="enr-kbd block mb-2">EĞİTMEN ADI</label>
                <input
                  value={trainer}
                  onChange={(e) => setTrainer(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="calendar-trainer-input"
                />
              </div>
              <div>
                <label className="enr-kbd block mb-2">YIL</label>
                <input
                  type="number"
                  min={2020}
                  max={2099}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="calendar-year-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="enr-kbd block mb-2">MÜŞTERİ (OPSİYONEL — TÜM ETKİNLİKLER İÇİN)</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] bg-white"
                  data-testid="calendar-customer-select"
                >
                  <option value="">— Müşteri ataması yok —</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="border border-[#E2E8F0] bg-[#F8F9FA] p-4" data-testid="import-result">
              <div className="flex items-center gap-2 text-[#0A2540] mb-3">
                <CheckCircle2 size={18} />
                <span className="font-semibold">
                  {result.imported} eğitim eklendi
                  {result.skipped ? `, ${result.skipped} mükerrer atlandı` : ""}
                </span>
              </div>
              {result.preview?.length > 0 && (
                <ul className="space-y-1 text-xs text-[#5C5C5C]">
                  {result.preview.map((p, i) => (
                    <li key={i}>
                      <span className="enr-kbd mr-2">{p.start_date}</span>
                      {p.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-[#E2E8F0]">
          <button onClick={closeAll} className="btn-outline">
            Kapat
          </button>
          <button
            onClick={handleImport}
            disabled={!file || !sheetName || importing}
            className="btn-primary flex items-center gap-2"
            data-testid="calendar-import-button"
          >
            {importing ? (
              <>
                <Loader2 size={14} className="animate-spin" /> İçe aktarılıyor...
              </>
            ) : (
              <>
                <Upload size={14} /> İçe Aktar
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
