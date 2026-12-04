import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";

export default function RequirePerm({ perm, children }) {
  const { hasPerm } = useAuth();

  if (hasPerm(perm)) return children;

  return (
    <div className="page-fade p-6 md:p-10 max-w-3xl mx-auto" data-testid="no-permission-screen">
      <div className="enr-card p-10 text-center">
        <ShieldAlert size={36} className="mx-auto mb-4 text-[#E53935]" />
        <p className="enr-kbd mb-2">ERİŞİM ENGELLENDİ</p>
        <h1 className="font-heading text-2xl font-bold text-[#0A2540] mb-3">
          Bu bölüm için yetkiniz yok
        </h1>
        <p className="text-[#5C5C5C] text-sm mb-6">
          Erişim gerekiyorsa yöneticinizden bu modül için yetki talep edin.
        </p>
        <Link to="/" className="btn-primary inline-flex" data-testid="no-permission-home">
          Genel Bakış'a dön
        </Link>
      </div>
    </div>
  );
}
