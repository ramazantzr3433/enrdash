import { useEffect, useState } from "react";
import { Plus, Trash2, Edit2, X, ShieldCheck, Shield, Mail, KeyRound } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

import usePageTitle from "@/hooks/use-page-title";
const EMPTY = {
  name: "",
  email: "",
  password: "",
  role: "user",
  permissions: [],
};

export default function Users() {
  usePageTitle("Kullanıcılar");
  const { user: me, hasPerm } = useAuth();
  const [users, setUsers] = useState([]);
  const [permDefs, setPermDefs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [u, p] = await Promise.all([api.get("/users"), api.get("/permissions")]);
      setUsers(u.data);
      setPermDefs(p.data.permissions);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Kullanıcılar yüklenemedi");
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY, permissions: ["customers", "trainings", "reports"] });
    setShowForm(true);
  };

  const openEdit = (u) => {
    setEditing(u);
    setForm({
      name: u.name || "",
      email: u.email || "",
      password: "",
      role: u.role || "user",
      permissions: u.permissions || [],
    });
    setShowForm(true);
  };

  const togglePerm = (key) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((p) => p !== key)
        : [...f.permissions, key],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const payload = {
          name: form.name,
          role: form.role,
          permissions: form.permissions,
        };
        if (form.password) payload.password = form.password;
        await api.put(`/users/${editing.id}`, payload);
        toast.success("Kullanıcı güncellendi");
      } else {
        await api.post("/users", {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          permissions: form.permissions,
        });
        toast.success("Kullanıcı eklendi");
      }
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Hata oluştu");
    }
    setSaving(false);
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`${u.name} kullanıcısını silmek istediğinize emin misiniz?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      toast.success("Kullanıcı silindi");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Silinemedi");
    }
  };

  const groups = [...new Set(permDefs.map((p) => p.group))];
  const labelOf = (key) => permDefs.find((p) => p.key === key)?.label || key;

  return (
    <div className="page-fade p-6 md:p-10 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="enr-kbd mb-2">YÖNETİM</p>
          <h1 className="font-heading text-4xl font-bold text-[#0A2540] tracking-tight">
            Kullanıcılar
          </h1>
          <p className="text-[#5C5C5C] mt-2">
            Panel kullanıcılarını ekleyin ve modül yetkilerini belirleyin.
          </p>
        </div>
        {hasPerm("can_create_users") && (
          <button onClick={openCreate} className="btn-primary flex items-center gap-2" data-testid="add-user-button">
            <Plus size={16} /> Yeni Kullanıcı
          </button>
        )}
      </div>

      <div className="enr-card overflow-hidden" data-testid="users-table">
        {loading ? (
          <div className="p-8 text-center text-[#5C5C5C]">Yükleniyor...</div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-[#5C5C5C]">Kullanıcı bulunamadı</div>
        ) : (
          <table className="w-full">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0]">
              <tr>
                <th className="text-left px-6 py-4 enr-kbd">KULLANICI</th>
                <th className="text-left px-6 py-4 enr-kbd">ROL</th>
                <th className="text-left px-6 py-4 enr-kbd hidden lg:table-cell">YETKİLER</th>
                <th className="text-right px-6 py-4 enr-kbd">İŞLEM</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-[#E2E8F0] last:border-0 hover:bg-[#F8F9FA] transition-colors"
                  data-testid={`user-row-${u.id}`}
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-[#0A2540] flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                        {u.name?.charAt(0).toUpperCase() || "U"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[#0A2540] truncate">
                          {u.name}
                          {u.id === me?.id && <span className="enr-kbd ml-2">SİZ</span>}
                        </p>
                        <p className="text-xs text-[#5C5C5C] truncate flex items-center gap-1">
                          <Mail size={11} /> {u.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`enr-kbd px-2 py-1 inline-flex items-center gap-1 ${
                        u.role === "admin"
                          ? "bg-[#0A2540] text-white"
                          : "bg-gray-100 text-[#5C5C5C]"
                      }`}
                    >
                      {u.role === "admin" ? <ShieldCheck size={11} /> : <Shield size={11} />}
                      {u.role === "admin" ? "YÖNETİCİ" : "KULLANICI"}
                    </span>
                  </td>
                  <td className="px-6 py-4 hidden lg:table-cell">
                    {u.role === "admin" ? (
                      <span className="text-sm text-[#5C5C5C]">Tüm yetkiler</span>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-w-md">
                        {(u.permissions || []).length === 0 ? (
                          <span className="text-sm text-[#5C5C5C]">Yetki yok</span>
                        ) : (
                          u.permissions.map((p) => (
                            <span key={p} className="enr-kbd bg-[#F8F9FA] px-2 py-0.5">
                              {labelOf(p)}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openEdit(u)}
                        className="p-2 hover:bg-[#0A2540]/5 transition-colors"
                        data-testid={`edit-user-${u.id}`}
                        aria-label="Düzenle"
                      >
                        <Edit2 size={14} className="text-[#0A2540]" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        disabled={u.id === me?.id}
                        className="p-2 hover:bg-[#E53935]/5 transition-colors disabled:opacity-30"
                        data-testid={`delete-user-${u.id}`}
                        aria-label="Sil"
                      >
                        <Trash2 size={14} className="text-[#E53935]" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <div
            className="bg-white border border-[#E2E8F0] w-full max-w-2xl max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
            data-testid="user-form-modal"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="font-heading text-xl font-semibold text-[#0A2540]">
                {editing ? "Kullanıcı Düzenle" : "Yeni Kullanıcı"}
              </h3>
              <button onClick={() => setShowForm(false)} data-testid="close-user-form">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="enr-kbd block mb-2">AD SOYAD *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="user-name-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">E-POSTA *</label>
                  <input
                    required
                    type="email"
                    disabled={!!editing}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent disabled:bg-[#F8F9FA]"
                    data-testid="user-email-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2 flex items-center gap-1">
                    <KeyRound size={11} /> ŞİFRE {editing ? "(değiştirmek için doldurun)" : "*"}
                  </label>
                  <input
                    required={!editing}
                    type="password"
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })
                    }
                    placeholder={editing ? "Değiştirmek istemiyorsanız boş bırakın" : "En az 6 karakter"}
                    className="w-full px-3 py-2 border border-[#E2E8F0] focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="user-password-input"
                  />
                </div>
                <div>
                  <label className="enr-kbd block mb-2">ROL</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E2E8F0] bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2540] focus:border-transparent"
                    data-testid="user-role-select"
                  >
                    <option value="user">Kullanıcı (yetkileri seçin)</option>
                    <option value="admin">Yönetici (tüm yetkiler)</option>
                  </select>
                </div>
              </div>

              {form.role === "admin" ? (
                <div className="bg-[#0A2540]/5 border border-[#0A2540]/10 p-4 flex items-start gap-3">
                  <ShieldCheck size={16} className="text-[#0A2540] mt-0.5" />
                  <p className="text-sm text-[#0A2540]">
                    Yönetici rolü tüm modüllere, silme ve kullanıcı ekleme yetkisine otomatik
                    sahiptir.
                  </p>
                </div>
              ) : (
                <div className="space-y-4" data-testid="permissions-section">
                  {groups.map((g) => (
                    <div key={g}>
                      <p className="enr-kbd mb-2">{g.toUpperCase()}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {permDefs
                          .filter((p) => p.group === g)
                          .map((p) => (
                            <label
                              key={p.key}
                              className={`flex items-center gap-3 px-3 py-2 border cursor-pointer transition-colors ${
                                form.permissions.includes(p.key)
                                  ? "border-[#0A2540] bg-[#0A2540]/5"
                                  : "border-[#E2E8F0] hover:border-[#0A2540]/40"
                              }`}
                              data-testid={`perm-${p.key}`}
                            >
                              <input
                                type="checkbox"
                                checked={form.permissions.includes(p.key)}
                                onChange={() => togglePerm(p.key)}
                                className="accent-[#0A2540]"
                                data-testid={`perm-checkbox-${p.key}`}
                              />
                              <span className="text-sm text-[#0A2540]">{p.label}</span>
                            </label>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setShowForm(false)} className="btn-outline">
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary"
                  data-testid="save-user-button"
                >
                  {saving ? "Kaydediliyor..." : editing ? "Güncelle" : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
