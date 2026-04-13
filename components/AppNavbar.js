"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase-client";
import { isAdminEmail } from "../lib/admin";
import styles from "./AppNavbar.module.css";

const STORAGE_KEY = "gcdb-theme";

function getSystemTheme() {
  if (typeof window === "undefined") {
    return "dark";
  }

  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

export default function AppNavbar() {
  const pathname = usePathname();
  const [theme, setTheme] = useState("dark");
  const [mounted, setMounted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(STORAGE_KEY);
    const initialTheme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : getSystemTheme();

    setTheme(initialTheme);
    applyTheme(initialTheme);
    setMounted(true);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsAdmin(isAdminEmail(user?.email));
    });

    return unsubscribe;
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    applyTheme(nextTheme);
    window.localStorage.setItem(STORAGE_KEY, nextTheme);
  };

  return (
    <header className={styles.navbar}>
      <div className={styles.inner}>
        <div className={styles.leftGroup}>
          <Link href="/" className={styles.logo}>
            GameCompanyDB
          </Link>
          <nav className={styles.navLinks}>
            <Link
              href="/list"
              className={`${styles.navLink} ${pathname?.startsWith("/list") ? styles.navLinkActive : ""}`}
            >
              목록
            </Link>
            {isAdmin ? (
              <Link
                href="/manage"
                className={`${styles.navLink} ${pathname === "/manage" ? styles.navLinkActive : ""}`}
              >
                관리
              </Link>
            ) : null}
          </nav>
        </div>
        <div className={styles.rightGroup}>
          <button className={styles.themeButton} type="button" onClick={handleToggleTheme}>
            {mounted ? (theme === "dark" ? "Light" : "Dark") : "Theme"}
          </button>
        </div>
      </div>
    </header>
  );
}
