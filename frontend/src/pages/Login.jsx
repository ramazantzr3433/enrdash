import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Loader2 } from "lucide-react";

import usePageTitle from "@/hooks/use-page-title";
export default function Login() {
  usePageTitle("Giriş Yap");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Giriş başarılı");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Giriş başarısız");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FA]">
      {/* Left brand panel */}
      <div className="hidden md:flex md:w-1/2 bg-[#0A2540] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-12">
            <div className="bg-white p-2 flex items-center justify-center">
              <img
                src="/enr-logo.jpg"
                alt="ENR EĞİTİM"
                className="h-12 w-auto object-contain"
                data-testid="login-enr-logo"
              />
            </div>
            <div>
              <div className="font-heading text-xl font-semibold">ENR EĞİTİM</div>
              <div className="text-xs uppercase tracking-[0.2em] text-white/60">Yönetim Danışmanlığı</div>
            </div>
          </div>

          <div className="max-w-md">
            <p className="enr-kbd text-white/60 mb-4">İÇ YÖNETİM PLATFORMU</p>
            <h1 className="font-heading text-5xl font-bold leading-[1.05] tracking-tight mb-6">
              Bilgiyi Davranışa Dönüştürüyoruz.
            </h1>
            <p className="text-white/70 text-base leading-relaxed">
              25 yılı aşkın tecrübemizle, liderlik geliştirme ve organizasyonel
              dönüşüm projelerinizi tek bir panelden yönetin.
            </p>
          </div>
        </div>

        <div className="relative z-10">
          <div className="grid grid-cols-3 gap-6 pt-8 border-t border-white/10">
            <div>
              <div className="font-heading text-3xl font-bold">25+</div>
              <div className="enr-kbd text-white/50 mt-1">YIL TECRÜBE</div>
            </div>
            <div>
              <div className="font-heading text-3xl font-bold">80+</div>
              <div className="enr-kbd text-white/50 mt-1">KURUMSAL REF.</div>
            </div>
            <div>
              <div className="font-heading text-3xl font-bold">7</div>
              <div className="enr-kbd text-white/50 mt-1">TEMEL DEĞER</div>
            </div>
          </div>
        </div>

        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-[#E53935]/10 blur-3xl rounded-full" />
        <div className="absolute top-1/3 -right-16 w-64 h-64 border border-white/5 rotate-12" />
      </div>

      {/* Right login form */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-md">
          <p className="enr-kbd mb-4">GİRİŞ</p>
          <h2 className="font-heading text-4xl font-bold text-[#0A2540] mb-2 tracking-tight">
            Hesabınıza giriş yapın
          </h2>
          <p className="text-[#5C5C5C] mb-10">
            Hesabınız yok mu? Yeni kullanıcı hesapları yöneticiniz tarafından
            <span className="text-[#0A2540] font-medium"> Kullanıcılar</span> sayfasından açılır.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5" data-testid="login-form">
            <div>
              <label className="enr-kbd block mb-2">E-POSTA</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent transition-shadow"
                placeholder="ornek@enr.com.tr"
                data-testid="email-input"
              />
            </div>

            <div>
              <label className="enr-kbd block mb-2">ŞİFRE</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent transition-shadow"
                placeholder="••••••••"
                data-testid="password-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center gap-2"
              data-testid="login-submit-button"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Giriş yapılıyor...
                </>
              ) : (
                "Giriş Yap"
              )}
            </button>
          </form>

          <div className="mt-12 pt-6 border-t border-[#E2E8F0]">
            <p className="enr-kbd text-[#5C5C5C]">E&amp;R 7 TEMEL DEĞER</p>
            <p className="text-sm text-[#5C5C5C] mt-3">
              Güvenilirlik · Şeffaflık · Sürdürülebilirlik · Uygulanabilirlik ·
              Ölçülebilirlik · Evrensellik içinde yerellik · Samimiyet
            </p>
          </div>
        </div>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
