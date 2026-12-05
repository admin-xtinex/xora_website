// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footer } from "../Footer";
import { ContactPage, LegalPage } from "../LegalPage";
import { ACCOUNT_DELETION, MERCHANT, PRIVACY, REFUND, TERMS } from "@/lib/legal";

afterEach(cleanup);

describe("legal and contact pages", () => {
  it("renders Refund & Cancellation Policy with processing timeline", () => {
    render(<LegalPage doc={REFUND} />);
    expect(screen.getByRole("heading", { name: "Refund & Cancellation Policy" })).toBeTruthy();
    expect(screen.getByText(/5–7 business days/)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(MERCHANT.email)).length).toBeGreaterThan(0);
  });

  it("renders Contact Us with merchant legal name, address, email, and phone", () => {
    render(<ContactPage />);
    expect(screen.getByRole("heading", { name: "Contact Us" })).toBeTruthy();
    expect(screen.getByText(MERCHANT.legalName)).toBeTruthy();
    expect(screen.getByText(MERCHANT.address)).toBeTruthy();
    expect(screen.getAllByText(MERCHANT.email).length).toBeGreaterThan(0);
    expect(screen.getAllByText(MERCHANT.phone).length).toBeGreaterThan(0);
  });

  it("updates Privacy Policy and Terms of Service for payment gateway compliance", () => {
    render(
      <>
        <LegalPage doc={PRIVACY} />
        <LegalPage doc={TERMS} />
      </>,
    );
    expect(screen.getAllByText(/Razorpay/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Indian Rupees/i)).toBeTruthy();
    expect(screen.queryByText(/Preview Mode takes no payment/i)).toBeNull();
  });

  it("exposes Contact Us and Refund & Cancellation Policy links in Footer", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Contact Us" }).getAttribute("href")).toBe("/contact");
    expect(screen.getByRole("link", { name: "Refund & Cancellation Policy" }).getAttribute("href")).toBe("/refund");
    expect(screen.getByRole("link", { name: MERCHANT.phone }).getAttribute("href")).toBe(MERCHANT.phoneHref);
  });
  it("renders the XORA account deletion page Google Play links to", () => {
    render(<LegalPage doc={ACCOUNT_DELETION} />);
    expect(screen.getByRole("heading", { name: "Delete your XORA account" })).toBeTruthy();
    expect(screen.getByText(/Tap Delete account/)).toBeTruthy();
    expect(screen.getByText(/Binance API key and secret/)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(MERCHANT.email)).length).toBeGreaterThan(0);
  });
});
