import { getDict } from "@/lib/i18n/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getDict();
  return (
    <main className="auth">
      <div className="header-tools">
        <h1>Nominax</h1>
        <LanguageSwitcher />
      </div>
      <p className="sub mb-6">{t.auth.tagline}</p>
      {children}
    </main>
  );
}
