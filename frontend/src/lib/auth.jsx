import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api from "@/lib/api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem("enr_user");
    const token = localStorage.getItem("enr_token");
    if (stored && token) {
      try {
        setUser(JSON.parse(stored));
      } catch (e) {
        localStorage.removeItem("enr_user");
        localStorage.removeItem("enr_token");
      }
      // refresh permissions/profile from server
      api
        .get("/auth/me")
        .then((res) => {
          localStorage.setItem("enr_user", JSON.stringify(res.data));
          setUser(res.data);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
      return;
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    localStorage.setItem("enr_token", res.data.access_token);
    localStorage.setItem("enr_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (email, password, name) => {
    const res = await api.post("/auth/register", { email, password, name });
    localStorage.setItem("enr_token", res.data.access_token);
    localStorage.setItem("enr_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("enr_token");
    localStorage.removeItem("enr_user");
    setUser(null);
  }, []);

  const hasPerm = useCallback(
    (perm) => {
      if (!perm) return true;
      if (!user) return false;
      if (user.role === "admin") return true;
      return (user.permissions || []).includes(perm);
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, hasPerm }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
