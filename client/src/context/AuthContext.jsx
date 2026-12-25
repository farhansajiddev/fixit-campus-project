// AuthContext.jsx: who is logged in, plus login / register / logout for the whole app.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setUnauthorizedHandler } from "../lib/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true); // true until we know if a session exists
  const [notice, setNotice] = useState(""); // message for the login page

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setNotice("Your session ended. Please log in again.");
    });
    api("/auth/me")
      .then(({ data }) => setUser(data))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api("/auth/login", { method: "POST", body: { email, password } });
    setNotice("");
    setUser(data);
    return data;
  }, []);

  const register = useCallback(async form => {
    const { data } = await api("/auth/register", { method: "POST", body: form });
    setNotice("");
    setUser(data);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } finally {
      setNotice("You have logged out.");
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user, checking, notice, login, register, logout,
      isManager: user?.role === "staff" || user?.role === "admin",   // staff or admin
      isAdmin: user?.role === "admin",
      isTechnician: user?.role === "technician"
    }),
    [user, checking, notice, login, register, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
