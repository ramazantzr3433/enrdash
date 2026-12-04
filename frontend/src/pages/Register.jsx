import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Loader2 } from "lucide-react";

import usePageTitle from "@/hooks/use-page-title";
export default function Register() {
  usePageTitle("Kayıt Ol");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error("Şifre en az 6 karakter olmalıdır");
      return;
    }
    setLoading(true);
    try {
      await register(email, password, name);
      toast.success("Hesap oluşturuldu");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Kayıt başarısız");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] p-6">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] p-8 md:p-10">
        <div className="flex items-center gap-3 mb-8">
          <img
            src="/enr-logo.jpg"
            alt="ENR EĞİTİM"
            className="h-10 w-auto object-contain"
            data-testid="register-enr-logo"
          />
          <div>
            <div className="font-heading font-bold text-[#0A2540]">ENR EĞİTİM</div>
            <div className="enr-kbd">İÇ PANEL</div>
          </div>
        </div>

        <p className="enr-kbd mb-3">YENİ HESAP</p>
        <h2 className="font-heading text-3xl font-bold text-[#0A2540] mb-2 tracking-tight">
          Hesap oluştur
        </h2>
        <p className="text-[#5C5C5C] mb-8 text-sm">
          Zaten kayıtlı mısınız?{" "}
          <Link to="/login" className="text-[#E53935] font-medium hover:underline" data-testid="login-link">
            Giriş yapın
          </Link>
        </p>

        <form onSubmit={handleSubmit} className="space-y-4" data-testid="register-form">
          <div>
            <label className="enr-kbd block mb-2">AD SOYAD</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
              placeholder="Adınız Soyadınız"
              data-testid="name-input"
            />
          </div>
          <div>
            <label className="enr-kbd block mb-2">E-POSTA</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
              placeholder="ornek@enr.com.tr"
              data-testid="email-input"
            />
          </div>
          <div>
            <label className="enr-kbd block mb-2">ŞİFRE</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
              placeholder="En az 6 karakter"
              data-testid="password-input"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2"
            data-testid="register-submit-button"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Hesap oluşturuluyor...
              </>
            ) : (
              "Hesap Oluştur"
            )}
          </button>
        </form>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
