import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Download, FileText, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

import usePageTitle from "@/hooks/use-page-title";
// Lightweight markdown renderer for headings, bold, lists
const renderMarkdown = (md) => {
  if (!md) return null;
  const lines = md.split("\n");
  const blocks = [];
  let listBuffer = [];

  const flushList = (key) => {
    if (listBuffer.length) {
      blocks.push(
        <ul key={`ul-${key}`}>
          {listBuffer.map((it, i) => (
            <li
              key={i}
              dangerouslySetInnerHTML={{
                __html: it.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"),
              }}
            />
          ))}
        </ul>
      );
      listBuffer = [];
    }
  };

  lines.forEach((line, i) => {
    if (/^#\s+/.test(line)) {
      flushList(i);
      blocks.push(<h1 key={i}>{line.replace(/^#\s+/, "")}</h1>);
    } else if (/^##\s+/.test(line)) {
      flushList(i);
      blocks.push(<h2 key={i}>{line.replace(/^##\s+/, "")}</h2>);
    } else if (/^###\s+/.test(line)) {
      flushList(i);
      blocks.push(<h3 key={i}>{line.replace(/^###\s+/, "")}</h3>);
    } else if (/^[-*]\s+/.test(line.trim())) {
      listBuffer.push(line.trim().replace(/^[-*]\s+/, ""));
    } else if (line.trim()) {
      flushList(i);
      blocks.push(
        <p
          key={i}
          dangerouslySetInnerHTML={{
            __html: line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"),
          }}
        />
      );
    } else {
      flushList(i);
    }
  });
  flushList("end");
  return blocks;
};

export default function ReportDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  usePageTitle(report?.training_name ? `${report.training_name} Raporu` : "Rapor Detayı");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/reports/${id}`)
      .then((res) => setReport(res.data))
      .catch(() => {
        toast.error("Rapor bulunamadı");
        navigate("/reports");
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const download = async (format) => {
    try {
      const res = await api.get(`/reports/${id}/download?format=${format}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (report?.training_name || "rapor").replace(/[^a-zA-Z0-9 _-]/g, "");
      a.download = `${safeName}_rapor.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`${format.toUpperCase()} indirildi`);
    } catch {
      toast.error("İndirme hatası");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Bu raporu silmek istediğinize emin misiniz?")) return;
    try {
      await api.delete(`/reports/${id}`);
      toast.success("Rapor silindi");
      navigate("/reports");
    } catch {
      toast.error("Silinemedi");
    }
  };

  if (loading) {
    return <div className="p-10 text-[#5C5C5C]">Yükleniyor...</div>;
  }
  if (!report) return null;

  return (
    <div className="page-fade p-6 md:p-10 max-w-5xl mx-auto">
      <Link
        to="/reports"
        className="inline-flex items-center gap-2 text-sm text-[#5C5C5C] hover:text-[#0A2540] mb-6"
        data-testid="back-to-reports"
      >
        <ArrowLeft size={16} /> Raporlar
      </Link>

      {/* Header */}
      <div className="enr-card p-8 mb-6" data-testid="report-header">
        <div className="flex items-start justify-between gap-6 mb-6">
          <div className="flex-1">
            <p className="enr-kbd mb-2">DEĞERLENDİRME RAPORU</p>
            <h1 className="font-heading text-3xl md:text-4xl font-bold text-[#0A2540] tracking-tight mb-3">
              {report.training_name}
            </h1>
            <div className="flex flex-wrap items-center gap-6 text-sm text-[#5C5C5C]">
              {report.customer_name && <span>{report.customer_name}</span>}
              {report.trainer && <span>· Eğitmen: {report.trainer}</span>}
              {report.training_date && <span>· {report.training_date}</span>}
            </div>
          </div>
          <FileText size={36} className="text-[#0A2540] flex-shrink-0" />
        </div>

        <div className="flex flex-wrap gap-3 pt-4 border-t border-[#E2E8F0]">
          <button
            onClick={() => download("docx")}
            className="btn-primary flex items-center gap-2"
            data-testid="download-docx"
          >
            <Download size={14} /> Word (.docx)
          </button>
          <button
            onClick={() => download("pdf")}
            className="btn-outline flex items-center gap-2"
            data-testid="download-pdf"
          >
            <Download size={14} /> PDF
          </button>
          <div className="flex-1" />
          <button
            onClick={handleDelete}
            className="btn-outline flex items-center gap-2 text-[#E53935] border-[#E53935]/30 hover:bg-[#E53935]/5"
            data-testid="delete-report"
          >
            <Trash2 size={14} /> Sil
          </button>
        </div>
      </div>

      {/* Report content */}
      <div className="enr-card p-8 md:p-10" data-testid="report-content">
        <div className="report-content">{renderMarkdown(report.content)}</div>
      </div>

      {/* Raw notes (collapsible) */}
      {report.raw_notes && (
        <details className="mt-6 enr-card p-6" data-testid="raw-notes">
          <summary className="cursor-pointer enr-kbd hover:text-[#0A2540]">
            HAM NOTLARI GÖSTER
          </summary>
          <pre className="mt-4 text-xs text-[#5C5C5C] whitespace-pre-wrap font-mono leading-relaxed">
            {report.raw_notes}
          </pre>
        </details>
      )}
    </div>
  );
}
