import { getActiveCompany, getCompanies } from "@/lib/dal";
import { getDict } from "@/lib/i18n/server";
import { CompanySelect } from "@/components/layout/company-select";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { NavTabs } from "@/components/layout/nav-tabs";
import { logoutAction } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [companies, active, t] = await Promise.all([getCompanies(), getActiveCompany(), getDict()]);

  return (
    <div className="wrap">
      <header className="site-header">
        <div className="top">
          <h1>{t.layout.title}</h1>
          <div className="top-tools">
            <div className="co">
              <label htmlFor="coSel">{t.layout.company}</label>
              <CompanySelect companies={companies.map(({ id, name }) => ({ id, name }))} activeId={active.id} />
            </div>
            <LanguageSwitcher />
          </div>
        </div>
        <p className="sub">{t.layout.sub}</p>
      </header>
      <NavTabs />
      <main>{children}</main>
      <footer className="site-footer">
        <form action={logoutAction} className="sync">
          <button type="submit" className="btn ghost small">{t.auth.signOut}</button>
        </form>
        <div>{t.layout.footer}</div>
      </footer>
    </div>
  );
}
