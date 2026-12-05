import { Mail, Phone } from "lucide-react";
import { FOOTER, LINKS } from "@/lib/content";
import { MERCHANT } from "@/lib/legal";
import { linkClick } from "@/lib/router";
import { BrandLockup } from "./Header";
import { useTestingConfig } from "@/lib/testing";

export function Footer() {
  const year = new Date().getFullYear();
  const testing = useTestingConfig();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <BrandLockup />
          <p>{FOOTER.line}</p>
          <div className="footer-contacts">
            <a className="footer-mail" href={LINKS.contact}>
              <Mail size={16} aria-hidden /> {MERCHANT.email}
            </a>
            <a className="footer-mail" href={MERCHANT.phoneHref}>
              <Phone size={16} aria-hidden /> {MERCHANT.phone}
            </a>
          </div>
          <p className="footer-address">{MERCHANT.legalName} · {MERCHANT.address}</p>
        </div>
        {FOOTER.groups.map((g) => (
          <nav key={g.title} aria-label={g.title} className="footer-col">
            <h3>{g.title}</h3>
            <ul>
              {g.links.filter((l) => !("testing" in l) || (testing && testing.mode !== "off")).map((l) => (
                <li key={l.label}>
                  <a href={l.href} onClick={linkClick(l.href)}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container footer-base">
        <span>© {year} XTINEX. All rights reserved.</span>
        <span>Educational content only. Trading crypto futures involves risk. Not financial advice.</span>
      </div>
    </footer>
  );
}
