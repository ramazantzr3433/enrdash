import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ExternalLink, Plus, BookOpen } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

import usePageTitle from "@/hooks/use-page-title";
export default function ENRCatalog() {
  usePageTitle("E&R Kataloğu");
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/enr/catalog");
      setItems(res.data);
    } catch (err) {
      toast.error("E&R kataloğu yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const addToTrainings = async (item) => {
    try {
      const payload = {
        name: item.name,
        category: item.category,
        description: item.description || "",
        source: "enr",
        enr_source_url: "https://www.enr.com.tr",
        status: "planlandı",
      };
      const res = await api.post("/trainings", payload);
      toast.success("Eğitim, programınıza eklendi");
      navigate(`/trainings/${res.data.id}`);
    } catch (err) {
      toast.error("Eklenemedi");
    }
  };

  const filtered = q
    ? items.filter(
        (i) =>
          i.name.toLowerCase().includes(q.toLowerCase()) ||
          i.category.toLowerCase().includes(q.toLowerCase())
      )
    : items;

  // Group by category
  const grouped = filtered.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {});

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="mb-8">
        <p className="enr-kbd mb-2">KATALOG</p>
        <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">
          E&amp;R Eğitim Kataloğu
        </h1>
        <p className="text-[#5C5C5C] mt-2 max-w-2xl">
          enr.com.tr adresinden çekilen güncel eğitim kataloğu. İstediğiniz eğitimi
          tek tıklamayla programınıza ekleyin.
        </p>
        <a
          href="https://www.enr.com.tr"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm text-[#E53935] hover:underline mt-3"
          data-testid="external-enr-link"
        >
          <ExternalLink size={14} /> enr.com.tr adresini ziyaret edin
        </a>
      </div>

      <div className="mb-8 flex items-center gap-3 enr-card p-4">
        <Search size={18} className="text-[#5C5C5C]" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Eğitim adı veya kategori ile arayın..."
          className="flex-1 outline-none text-sm bg-transparent"
          data-testid="catalog-search-input"
        />
        <span className="enr-kbd">{filtered.length} EĞİTİM</span>
      </div>

      {loading ? (
        <div className="text-[#5C5C5C]">Katalog yükleniyor...</div>
      ) : (
        <div className="space-y-10" data-testid="catalog-list">
          {Object.entries(grouped).map(([category, list]) => (
            <section key={category}>
              <div className="flex items-center gap-3 mb-5 enr-divider-thick">
                <BookOpen size={18} className="text-[#0A2540]" />
                <h2 className="font-heading text-2xl font-semibold text-[#0A2540] tracking-tight">
                  {category}
                </h2>
                <span className="enr-kbd ml-auto">{list.length} EĞİTİM</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {list.map((item, idx) => (
                  <div
                    key={`${category}-${idx}`}
                    className="enr-card p-5"
                    data-testid={`catalog-item-${idx}`}
                  >
                    <h3 className="font-heading font-semibold text-[#0A2540] mb-2 leading-tight">
                      {item.name}
                    </h3>
                    {item.description && (
                      <p className="text-sm text-[#5C5C5C] mb-4 line-clamp-2">{item.description}</p>
                    )}
                    <button
                      onClick={() => addToTrainings(item)}
                      className="btn-outline flex items-center gap-2 text-xs w-full justify-center"
                      data-testid={`add-from-catalog-${idx}`}
                    >
                      <Plus size={12} /> Programa Ekle
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
