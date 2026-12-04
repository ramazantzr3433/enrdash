import { useState } from "react";
import { Link, NavLink, useNavigate, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  Camera,
  FileText,
  History,
  Search,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import ReminderBell from "@/components/ReminderBell";

const NAV_ITEMS = [
  { to: "/", label: "Genel Bakış", icon: LayoutDashboard, testId: "nav-dashboard" },
  { to: "/customers", label: "Müşteriler", icon: Users, testId: "nav-customers", perm: "customers" },
  { to: "/last-contacts", label: "Son Temaslar", icon: History, testId: "nav-last-contacts", perm: "last_contacts" },
  { to: "/lead-finder", label: "Müşteri Bul", icon: Search, testId: "nav-lead-finder", perm: "lead_finder" },
  { to: "/trainings", label: "Eğitimler", icon: GraduationCap, testId: "nav-trainings", perm: "trainings" },
  { to: "/catalog", label: "E&R Kataloğu", icon: BookOpen, testId: "nav-catalog", perm: "catalog" },
  { to: "/notes", label: "Not Analizi", icon: Camera, testId: "nav-notes", perm: "notes" },
  { to: "/reports", label: "Raporlar", icon: FileText, testId: "nav-reports", perm: "reports" },
  { to: "/users", label: "Kullanıcılar", icon: ShieldCheck, testId: "nav-users", perm: "users" },
];

export default function Layout() {
  const { user, logout, hasPerm } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleNavClick = (e, item) => {
    if (item.perm && !hasPerm(item.perm)) {
      e.preventDefault();
      toast.error(`"${item.label}" bölümü için yetkiniz yok`, {
        description: "Erişim için yöneticinizden yetki talep edin.",
      });
      return;
    }
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FA]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-white border-r border-[#E2E8F0] transform transition-transform duration-200 ease-in-out md:relative md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        data-testid="sidebar"
      >
        <div className="h-20 flex items-center justify-between gap-2 px-5 border-b border-[#E2E8F0]">
          <Link to="/" className="flex items-center gap-2 min-w-0" data-testid="sidebar-logo">
            <img
              src="/enr-logo.jpg"
              alt="ENR EĞİTİM"
              className="h-10 w-auto object-contain flex-shrink-0"
              data-testid="enr-logo-img"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-heading font-bold text-[#0A2540] text-base leading-tight">
                Eğitim
              </span>
              <span className="enr-kbd whitespace-nowrap">Yönetim Paneli</span>
            </div>
          </Link>
          <ReminderBell />
        </div>

        <nav className="flex-1 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const allowed = !item.perm || hasPerm(item.perm);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={(e) => handleNavClick(e, item)}
                className={({ isActive }) =>
                  `sidebar-link ${isActive && allowed ? "active" : ""} ${
                    allowed ? "" : "opacity-45"
                  }`
                }
                data-testid={item.testId}
              >
                <Icon size={18} strokeWidth={1.75} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 border-t border-[#E2E8F0] p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 bg-[#0A2540] flex items-center justify-center text-white text-sm font-semibold">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#0A2540] truncate" data-testid="sidebar-user-name">
                {user?.name || "Kullanıcı"}
              </p>
              <p className="text-xs text-[#5C5C5C] truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm text-[#5C5C5C] hover:text-[#E53935] border border-[#E2E8F0] hover:border-[#E53935] transition-colors"
            data-testid="logout-button"
          >
            <LogOut size={14} />
            Çıkış Yap
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top bar (mobile only) */}
        <div className="md:hidden flex items-center justify-between px-4 h-14 bg-white border-b border-[#E2E8F0]">
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2"
            data-testid="mobile-menu-toggle"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="font-heading font-bold text-[#0A2540]">ENR EĞİTİM</span>
          <div className="w-10" />
        </div>

        <div className="flex-1 overflow-auto">
          <Outlet />
        </div>
      </main>

      <Toaster position="top-right" richColors />
    </div>
  );
}
