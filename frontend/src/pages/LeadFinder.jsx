import { useState } from "react";
import {
  Search,
  Globe,
  Mail,
  Phone,
  MapPin,
  Plus,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Building2,
  Linkedin,
  FileDown,
  UserSearch,
} from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

import usePageTitle from "@/hooks/use-page-title";
const linkedinSearchUrl = (company, title) =>
  `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${company} ${title}`)}`;

const SECTORS = [
  "Otomotiv",
  "İlaç",
  "Gıda & İçecek",
  "Enerji",
  "Bankacılık & Finans",
  "İnşaat",
  "Tekstil",
  "Kimya",
  "Lojistik",
  "Demir-Çelik",
  "Beyaz Eşya",
  "Savunma Sanayi",
  "Teknoloji",
  "Perakende",
  "Holding",
];

export default function LeadFinder() {
  usePageTitle("Müşteri Bul");
  const [sector, setSector] = useState("");
  const [customSector, setCustomSector] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [leads, setLeads] = useState(null);
  const [addedIds, setAddedIds] = useState({});
  const [addingIdx, setAddingIdx] = useState(null);
  const [customTitles, setCustomTitles] = useState({});
  const [exporting, setExporting] = useState(false);

  const effectiveSector = customSector.trim() || sector;

  const handleSearch = async () => {
    if (!effectiveSector) {
      toast.error("Önce bir sektör seçin veya yazın");
      return;
    }
    setLoading(true);
    setLeads(null);
    setAddedIds({});
    try {
      const res = await api.post(
        "/leads/search",
        { sector: effectiveSector, query, count: 10 },
        { timeout: 120000 }
      );
      setLeads(res.data.leads);
      if (res.data.leads.length === 0) toast.info("Bu kriterlerle firma bulunamadı");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Arama başarısız oldu");
    }
    setLoading(false);
  };

  const addAsCustomer = async (lead, idx) => {
    setAddingIdx(idx);
    try {
      const notesParts = [lead.description, lead.website && `Web: ${lead.website}`].filter(Boolean);
      const res = await api.post("/customers", {
        company_name: lead.company_name,
        sector: effectiveSector,
        email: lead.email || "",
        phone: lead.phone || "",
        address: lead.city || "",
        notes: `${notesParts.join(" · ")} (Müşteri Bul ile eklendi — bilgileri doğrulayın)`,
      });
      setAddedIds((prev) => ({ ...prev, [idx]: res.data.id }));
      toast.success(`${lead.company_name} müşterilere eklendi`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eklenemedi");
    }
    setAddingIdx(null);
  };

  const findPerson = (lead, idx) => {
    const title = (customTitles[idx] || "").trim();
    if (!title) {
      toast.error("Önce bir unvan yazın (örn. İK Müdürü)");
      return;
    }
    window.open(linkedinSearchUrl(lead.company_name, title), "_blank");
  };

  const downloadExcel = async () => {
    if (!leads?.length) return;
    setExporting(true);
    try {
      const res = await api.post(
        "/leads/export",
        { sector: effectiveSector, leads },
        { responseType: "blob" }
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `musteri_bul_${(effectiveSector || "liste").replace(/\s+/g, "_")}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Excel indirildi");
    } catch {
      toast.error("Excel indirilemedi");
    }
    setExporting(false);
  };

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="mb-8">
        <p className="enr-kbd mb-2">POTANSİYEL MÜŞTERİ ARAMA</p>
        <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">Müşteri Bul</h1>
        <p className="text-[#5C5C5C] mt-2">
          Sektör seçin — yapay zeka, eğitim alabilecek şirketleri, holdingleri ve fabrikaları iletişim
          bilgileriyle listelesin.
        </p>
      </div>

      {/* Search panel */}
      <div className="enr-card p-6 mb-6" data-testid="lead-search-panel">
        <p className="enr-kbd mb-3">1. SEKTÖR SEÇİN</p>
        <div className="flex flex-wrap gap-2 mb-4" data-testid="sector-chips">
          {SECTORS.map((s) => (
            <button
              key={s}
              onClick={() => {
                setSector(sector === s ? "" : s);
                setCustomSector("");
              }}
              className={`px-3 py-1.5 text-sm border transition-colors ${
                sector === s && !customSector.trim()
                  ? "bg-[#0A2540] text-white border-[#0A2540]"
                  : "bg-white text-[#0A2540] border-[#E2E8F0] hover:border-[#0A2540]"
              }`}
              data-testid={`sector-chip-${s}`}
            >
              {s}
            </button>
          ))}
          <input
            type="text"
            placeholder="Başka sektör yazın..."
            value={customSector}
            onChange={(e) => setCustomSector(e.target.value)}
            className="px-3 py-1.5 border border-dashed border-[#E2E8F0] text-sm w-48 focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
            data-testid="custom-sector-input"
          />
        </div>

        <p className="enr-kbd mb-3">2. İSTEĞE BAĞLI KRİTER</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="örn. Bursa'daki fabrikalar, 500+ çalışanlı, yan sanayi..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            className="px-4 py-2.5 border border-[#E2E8F0] text-sm flex-1 focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
            data-testid="lead-query-input"
          />
          <button
            onClick={handleSearch}
            disabled={loading || !effectiveSector}
            className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
            data-testid="lead-search-button"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            {loading ? "AI Arıyor..." : "Firma Bul"}
          </button>
        </div>
        {effectiveSector && (
          <p className="text-xs text-[#5C5C5C] mt-3" data-testid="selected-sector-label">
            Seçili sektör: <strong className="text-[#0A2540]">{effectiveSector}</strong>
          </p>
        )}
      </div>

      {/* Disclaimer */}
      <div
        className="flex items-start gap-3 p-4 mb-6 bg-amber-50 border border-amber-200 text-sm text-amber-900"
        data-testid="ai-disclaimer"
      >
        <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
        <p>
          Sonuçlar yapay zeka tarafından üretilir. Firma bilgileri günceldir ancak e-posta ve telefon
          bilgilerini kullanmadan önce doğrulamanızı öneririz.
        </p>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="enr-card p-12 text-center" data-testid="lead-loading">
          <Loader2 size={32} className="mx-auto mb-4 text-[#0A2540] animate-spin" />
          <p className="font-medium text-[#0A2540]">AI, {effectiveSector} sektöründeki firmaları araştırıyor...</p>
          <p className="text-sm text-[#5C5C5C] mt-2">Bu işlem 20-40 saniye sürebilir.</p>
        </div>
      )}

      {/* Results */}
      {leads && !loading && (
        <>
          <div className="flex items-center justify-between mb-4" data-testid="lead-results-header">
            <p className="text-sm text-[#5C5C5C]">
              <strong className="text-[#0A2540]">{leads.length}</strong> firma bulundu
            </p>
            <button
              onClick={downloadExcel}
              disabled={exporting || leads.length === 0}
              className="btn-outline flex items-center gap-2 text-sm"
              data-testid="export-leads-button"
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              Excel İndir
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="lead-results">
          {leads.map((lead, idx) => (
            <div key={idx} className="enr-card p-5" data-testid={`lead-card-${idx}`}>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 bg-[#0A2540]/5 flex items-center justify-center flex-shrink-0">
                    <Building2 size={18} className="text-[#0A2540]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading font-semibold text-[#0A2540] leading-tight">
                      {lead.company_name}
                    </h3>
                    {lead.city && (
                      <p className="text-xs text-[#5C5C5C] mt-0.5 flex items-center gap-1">
                        <MapPin size={11} /> {lead.city}
                      </p>
                    )}
                  </div>
                </div>
                {lead.already_customer || addedIds[idx] ? (
                  <span
                    className="enr-kbd bg-green-100 text-green-800 px-2 py-1 flex items-center gap-1 flex-shrink-0"
                    data-testid={`lead-added-badge-${idx}`}
                  >
                    <CheckCircle2 size={12} /> MÜŞTERİ
                  </span>
                ) : (
                  <button
                    onClick={() => addAsCustomer(lead, idx)}
                    disabled={addingIdx === idx}
                    className="btn-outline text-xs flex items-center gap-1.5 flex-shrink-0"
                    data-testid={`add-lead-button-${idx}`}
                  >
                    {addingIdx === idx ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Plus size={12} />
                    )}
                    Müşteri Olarak Ekle
                  </button>
                )}
              </div>

              {lead.description && (
                <p className="text-sm text-[#1A1A1A] leading-relaxed mb-3">{lead.description}</p>
              )}

              <div className="space-y-1.5 pt-3 border-t border-[#E2E8F0] text-sm">
                {lead.website && (
                  <a
                    href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-[#0A2540] hover:text-[#E53935]"
                    data-testid={`lead-website-${idx}`}
                  >
                    <Globe size={13} className="flex-shrink-0" />
                    <span className="truncate">{lead.website}</span>
                  </a>
                )}
                {lead.email && (
                  <p className="flex items-center gap-2 text-[#5C5C5C]">
                    <Mail size={13} className="flex-shrink-0" />
                    <span className="truncate">{lead.email}</span>
                  </p>
                )}
                {lead.phone && (
                  <p className="flex items-center gap-2 text-[#5C5C5C]">
                    <Phone size={13} className="flex-shrink-0" />
                    {lead.phone}
                  </p>
                )}
                {!lead.website && !lead.email && !lead.phone && (
                  <p className="text-xs text-[#5C5C5C] italic">İletişim bilgisi bulunamadı</p>
                )}
              </div>

              {/* LinkedIn */}
              <div className="pt-3 mt-3 border-t border-[#E2E8F0]">
                <p className="enr-kbd mb-2 flex items-center gap-1.5">
                  <Linkedin size={12} className="text-[#0A66C2]" /> LINKEDIN'DE KİŞİ BUL
                </p>
                {lead.linkedin_company && (
                  <a
                    href={lead.linkedin_company}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-sm text-[#0A66C2] hover:underline mb-2"
                    data-testid={`lead-linkedin-company-${idx}`}
                  >
                    <Building2 size={13} className="flex-shrink-0" />
                    <span className="truncate">Şirket LinkedIn Sayfası</span>
                  </a>
                )}
                {(lead.target_titles || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2" data-testid={`lead-titles-${idx}`}>
                    {lead.target_titles.map((title, ti) => (
                      <a
                        key={ti}
                        href={linkedinSearchUrl(lead.company_name, title)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 text-xs bg-[#0A66C2]/10 text-[#0A66C2] hover:bg-[#0A66C2] hover:text-white transition-colors"
                        title={`LinkedIn'de ara: ${lead.company_name} ${title}`}
                        data-testid={`lead-title-chip-${idx}-${ti}`}
                      >
                        {title} ↗
                      </a>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Unvan yazın (örn. Satın Alma Müdürü)"
                    value={customTitles[idx] || ""}
                    onChange={(e) => setCustomTitles((p) => ({ ...p, [idx]: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && findPerson(lead, idx)}
                    className="px-2.5 py-1.5 border border-[#E2E8F0] text-xs flex-1 focus:outline-none focus:ring-2 focus:ring-[#0A66C2] focus:border-transparent"
                    data-testid={`custom-title-input-${idx}`}
                  />
                  <button
                    onClick={() => findPerson(lead, idx)}
                    className="px-3 py-1.5 text-xs bg-[#0A66C2] text-white hover:bg-[#084d94] transition-colors flex items-center gap-1"
                    data-testid={`find-person-button-${idx}`}
                  >
                    <UserSearch size={12} /> Bul
                  </button>
                </div>
              </div>
            </div>
          ))}
          </div>
        </>
      )}

      {/* Empty initial state */}
      {!leads && !loading && (
        <div className="empty-state p-12 text-center text-[#5C5C5C]" data-testid="lead-empty-state">
          <Search size={32} className="mx-auto mb-3 text-[#0A2540]" />
          <p className="font-medium text-[#0A2540]">Henüz arama yapılmadı</p>
          <p className="text-sm mt-2">Yukarıdan bir sektör seçip "Firma Bul" butonuna basın.</p>
        </div>
      )}
    </div>
  );
}
