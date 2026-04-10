import { Cinzel, Noto_Sans_KR } from "next/font/google";
import AppNavbar from "../components/AppNavbar";
import "./globals.css";

const titleFont = Cinzel({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-title",
});

const bodyFont = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-body",
});

export const metadata = {
  title: "GameCompanyDB",
  description: "Firebase auth login",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko" className={`${titleFont.variable} ${bodyFont.variable}`}>
      <body>
        <AppNavbar />
        <div className="app-main">{children}</div>
      </body>
    </html>
  );
}
