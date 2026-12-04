import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Calendar, Download, Trash2, Plus } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import ShareReportExport from "@/components/ShareReportExport";

import usePageTitle from "@/hooks/use-page-title";
export default function Reports() {
  usePageTitle("Raporlar");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/reports");
      setReports(res.data);
    } catch {
      toast.error("Raporlar yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm("Raporu silmek istediğinize emin misiniz?")) return;
    try {
      await api.delete(`/reports/${id}`);
      toast.success("Rapor silindi");
      load();
    } catch {
      toast.error("Silinemedi");
    }
  };

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="enr-kbd mb-2">ARŞİV</p>
          <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">
            Eğitim Raporları
          </h1>
          <p className="text-[#5C5C5C] mt-2">Yapay zekayla üretilmiş tüm değerlendirme raporları.</p>
        </div>
        <Link to="/notes" className="btn-primary flex items-center gap-2" data-testid="new-report-button">
          <Plus size={16} /> Yeni Rapor Üret
        </Link>
      </div>

      <div className="mb-8">
        <ShareReportExport />
      </div>

      {loading ? (
        <div className="text-[#5C5C5C]">Yükleniyor...</div>
      ) : reports.length === 0 ? (
        <div className="empty-state p-16 text-center" data-testid="empty-reports">
          <FileText size={36} className="mx-auto mb-4 text-[#0A2540]" />
          <p className="font-heading text-xl font-semibold text-[#0A2540] mb-2">
            Henüz rapor üretilmedi
          </p>
          <p className="text-[#5C5C5C] text-sm mb-6 max-w-md mx-auto">
            Not fotoğrafı yükleyerek veya manuel olarak yapılandırılmış analiz raporları üretebilirsiniz.
          </p>
          <Link to="/notes" className="btn-primary inline-flex items-center gap-2">
            <Plus size={16} /> İlk Raporu Üret
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="reports-grid">
          {reports.map((r) => (
            <div key={r.id} className="enr-card p-6 flex flex-col" data-testid={`report-card-${r.id}`}>
              <div className="flex items-start justify-between mb-3">
                <FileText size={20} className="text-[#0A2540]" />
                <span className="enr-kbd">RAPOR</span>
              </div>
              <Link
                to={`/reports/${r.id}`}
                className="font-heading text-lg font-semibold text-[#0A2540] mb-2 hover:text-[#E53935] transition-colors leading-tight"
              >
                {r.training_name}
              </Link>
              {r.customer_name && (
                <p className="text-sm text-[#5C5C5C] mb-3">{r.customer_name}</p>
              )}
              <div className="flex items-center gap-2 text-xs text-[#5C5C5C] mt-auto pt-4 border-t border-[#E2E8F0]">
                <Calendar size={12} />
                <span>
                  {new Date(r.created_at).toLocaleDateString("tr-TR", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="flex gap-2 mt-3">
                <Link to={`/reports/${r.id}`} className="btn-outline flex-1 text-center text-xs py-2">
                  Görüntüle
                </Link>
                <a
                  href={`${process.env.REACT_APP_BACKEND_URL}/api/reports/${r.id}/download?format=docx`}
                  className="btn-outline flex items-center justify-center px-3 py-2"
                  data-testid={`download-docx-${r.id}`}
                  onClick={async (e) => {
                    e.preventDefault();
                    try {
                      const res = await api.get(`/reports/${r.id}/download?format=docx`, {
                        responseType: "blob",
                      });
                      const url = URL.createObjectURL(res.data);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${r.training_name}_rapor.docx`;
                      a.click();
                      URL.revokeObjectURL(url);
                    } catch {
                      toast.error("İndirilemedi");
                    }
                  }}
                >
                  <Download size={14} />
                </a>
                <button
                  onClick={() => handleDelete(r.id)}
                  className="p-2 hover:text-[#E53935] border border-[#E2E8F0]"
                  data-testid={`delete-report-${r.id}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
