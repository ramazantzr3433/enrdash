import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Camera,
  Upload,
  X,
  Loader2,
  Sparkles,
  FileText,
  ImagePlus,
  Trash2,
} from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

import usePageTitle from "@/hooks/use-page-title";
export default function Notes() {
  usePageTitle("Not Analizi");
  const location = useLocation();
  const navigate = useNavigate();
  const [trainings, setTrainings] = useState([]);
  const [trainingId, setTrainingId] = useState(location.state?.training_id || "");
  const [trainingName, setTrainingName] = useState(location.state?.training_name || "");
  const [trainer, setTrainer] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [trainingDate, setTrainingDate] = useState("");
  const [participantCount, setParticipantCount] = useState(0);

  const [images, setImages] = useState([]); // [{base64, preview, name}]
  const [ocrText, setOcrText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [generating, setGenerating] = useState(false);

  const fileRef = useRef(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    api.get("/trainings").then((res) => setTrainings(res.data)).catch(() => {});
  }, []);

  // When training selected from list, auto-fill fields
  useEffect(() => {
    if (!trainingId) return;
    const t = trainings.find((x) => x.id === trainingId);
    if (t) {
      setTrainingName(t.name || "");
      setTrainer(t.trainer || "");
      setCustomerName(t.customer_name || "");
      setTrainingDate(t.start_date || "");
      setParticipantCount(t.participant_count || 0);
    }
  }, [trainingId, trainings]);

  const handleFiles = async (files) => {
    const arr = Array.from(files || []);
    if (arr.length === 0) return;
    if (images.length + arr.length > 10) {
      toast.error("En fazla 10 görsel yükleyebilirsiniz");
      return;
    }
    const promises = arr.map(
      (f) =>
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result;
            // Strip data URL prefix
            const base64 = result.split(",")[1];
            resolve({ base64, preview: result, name: f.name });
          };
          reader.readAsDataURL(f);
        })
    );
    const results = await Promise.all(promises);
    setImages([...images, ...results]);
  };

  const removeImage = (idx) => {
    setImages(images.filter((_, i) => i !== idx));
  };

  const extractText = async () => {
    if (images.length === 0) {
      toast.error("Önce görsel yükleyin");
      return;
    }
    setExtracting(true);
    try {
      const res = await api.post("/notes/ocr", {
        images_base64: images.map((i) => i.base64),
        training_id: trainingId,
        training_name: trainingName,
      });
      setOcrText(res.data.extracted_text || "");
      toast.success("Metin başarıyla çıkarıldı");
    } catch (err) {
      toast.error(err.response?.data?.detail || "OCR hatası");
    }
    setExtracting(false);
  };

  const generateReport = async () => {
    if (!ocrText.trim()) {
      toast.error("Önce notları çıkarın veya yazın");
      return;
    }
    if (!trainingName.trim()) {
      toast.error("Eğitim adı gereklidir");
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post("/reports/generate", {
        notes_text: ocrText,
        training_name: trainingName,
        trainer,
        training_date: trainingDate,
        customer_name: customerName,
        training_id: trainingId,
        participant_count: Number(participantCount) || 0,
      });
      toast.success("Rapor üretildi");
      navigate(`/reports/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Rapor üretilemedi");
    }
    setGenerating(false);
  };

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="mb-8">
        <p className="enr-kbd mb-2">YAPAY ZEKA</p>
        <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">
          Not Fotoğrafı → Rapor
        </h1>
        <p className="text-[#5C5C5C] mt-2 max-w-2xl">
          Eğitim sırasında alınan el yazısı / yazıcı notlarının fotoğrafını yükleyin.
          Yapay zeka metni çıkarır, ardından yapılandırılmış bir değerlendirme raporu üretir.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: image upload + OCR */}
        <div className="enr-card p-6" data-testid="ocr-left-panel">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="enr-kbd mb-1">ADIM 1</p>
              <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
                Görselleri Yükle
              </h2>
            </div>
            <span className="enr-kbd">{images.length}/10</span>
          </div>

          <div className="flex gap-2 mb-5">
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
              data-testid="camera-input"
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
              data-testid="gallery-input"
            />
            <button
              onClick={() => cameraRef.current?.click()}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
              data-testid="camera-button"
            >
              <Camera size={16} /> Kameradan Çek
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="btn-outline flex-1 flex items-center justify-center gap-2"
              data-testid="upload-button"
            >
              <ImagePlus size={16} /> Galeriden Seç
            </button>
          </div>

          {images.length === 0 ? (
            <div className="empty-state p-8 text-center" data-testid="empty-images">
              <Upload size={28} className="mx-auto mb-3 text-[#0A2540]" />
              <p className="text-sm text-[#5C5C5C]">
                JPG, PNG veya WEBP formatında not fotoğrafları yükleyin.
              </p>
              <p className="enr-kbd mt-3">DESTEKLENEN: JPEG · PNG · WEBP</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5" data-testid="image-previews">
              {images.map((img, idx) => (
                <div key={idx} className="relative group">
                  <img
                    src={img.preview}
                    alt={img.name}
                    className="w-full h-32 object-cover border border-[#E2E8F0]"
                  />
                  <button
                    onClick={() => removeImage(idx)}
                    className="absolute top-1 right-1 bg-[#0A2540] text-white p-1 opacity-90"
                    data-testid={`remove-image-${idx}`}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={extractText}
            disabled={extracting || images.length === 0}
            className="btn-primary w-full flex items-center justify-center gap-2 mt-4"
            data-testid="extract-text-button"
          >
            {extracting ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Metin çıkarılıyor...
              </>
            ) : (
              <>
                <Sparkles size={16} /> Metni Çıkar (Claude Sonnet 4.5)
              </>
            )}
          </button>
        </div>

        {/* Right: text + report */}
        <div className="enr-card p-6" data-testid="ocr-right-panel">
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="enr-kbd mb-1">ADIM 2</p>
              <h2 className="font-heading text-xl font-semibold text-[#0A2540]">
                Notları Düzenle & Rapor Üret
              </h2>
            </div>
            {ocrText && (
              <button
                onClick={() => setOcrText("")}
                className="text-xs text-[#5C5C5C] hover:text-[#E53935] flex items-center gap-1"
                data-testid="clear-text-button"
              >
                <Trash2 size={12} /> Temizle
              </button>
            )}
          </div>

          <textarea
            rows={10}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Çıkarılan metin burada görünecek. İsterseniz manuel olarak da düzenleyebilir veya doğrudan kendi notlarınızı yazabilirsiniz..."
            className="w-full px-4 py-3 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] text-sm leading-relaxed font-mono resize-y"
            data-testid="ocr-text-area"
          />

          <div className="mt-5 pt-5 border-t border-[#E2E8F0] space-y-4">
            <p className="enr-kbd">EĞİTİM BİLGİLERİ</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="enr-kbd block mb-1">EĞİTİM SEÇ (OPSİYONEL)</label>
                <select
                  value={trainingId}
                  onChange={(e) => setTrainingId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540] bg-white"
                  data-testid="select-training"
                >
                  <option value="">-- Seç --</option>
                  {trainings.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="enr-kbd block mb-1">EĞİTİM ADI *</label>
                <input
                  required
                  value={trainingName}
                  onChange={(e) => setTrainingName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="report-training-name"
                />
              </div>
              <div>
                <label className="enr-kbd block mb-1">EĞİTMEN</label>
                <input
                  value={trainer}
                  onChange={(e) => setTrainer(e.target.value)}
                  placeholder="örn. M. Rifat BAYRAÇ"
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="report-trainer"
                />
              </div>
              <div>
                <label className="enr-kbd block mb-1">MÜŞTERİ</label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="report-customer"
                />
              </div>
              <div>
                <label className="enr-kbd block mb-1">TARİH</label>
                <input
                  type="date"
                  value={trainingDate}
                  onChange={(e) => setTrainingDate(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="report-date"
                />
              </div>
              <div>
                <label className="enr-kbd block mb-1">KATILIMCI</label>
                <input
                  type="number"
                  min={0}
                  value={participantCount}
                  onChange={(e) => setParticipantCount(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2540]"
                  data-testid="report-participants"
                />
              </div>
            </div>
          </div>

          <button
            onClick={generateReport}
            disabled={generating || !ocrText.trim() || !trainingName.trim()}
            className="btn-primary w-full mt-5 flex items-center justify-center gap-2"
            data-testid="generate-report-button"
          >
            {generating ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Rapor üretiliyor...
              </>
            ) : (
              <>
                <FileText size={16} /> Analiz Raporu Üret
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
