// Privacy Policy, Terms of Service, Refund Policy, and Contact details for xora.xtinex.com.
// Rendered by src/components/LegalPage.tsx.

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalDoc = { title: string; updated: string; intro: string; sections: LegalSection[] };

export const MERCHANT = {
  brand: "XTINEX",
  owner: "Xavier Tisan A A",
  legalName: "Xavier Tisan A A (XTINEX)",
  email: "info@xtinex.com",
  phone: "+91 7907 500973",
  phoneHref: "tel:+917907500973",
  address: "Xtinex, Athipozhi, Kochi, Kerala, India",
  hours: "Monday – Saturday, 10:00 AM – 6:00 PM IST",
  website: "https://xora.xtinex.com",
} as const;

const CONTACT_LINE = `${MERCHANT.email} or ${MERCHANT.phone}`;

export const PRIVACY: LegalDoc = {
  title: "Privacy Policy",
  updated: "5 December 2026",
  intro:
    `This policy explains what the XORA website (xora.xtinex.com), operated by ${MERCHANT.legalName} (${MERCHANT.address}), collects about you, why, and how to have it removed. It covers the website, XORA app subscriptions, the XORA Futures Edge course, and the XORA closed-testing sign-up.`,
  sections: [
    {
      heading: "What we collect",
      items: [
        "Your account: the email address and name you sign in with, whether you used email and password or Google, when the account was created, when you last visited, and how many times you have signed in. Sign-in is handled by Firebase Authentication (Google); we never see your Google password.",
        "Your course activity: which lessons and checkpoints you open, how far you get into each lesson video (start, 25%, 50%, 75%, finished), which lessons you complete, and your best quiz scores and number of attempts.",
        "Subscriptions, orders, and payment records: the plan or course selected, billing period, activation dates, order reference, and payment status. Online payments are processed securely by third-party payment gateways such as Razorpay; we never see or store full card numbers, CVV, UPI PINs, or net-banking passwords on XTINEX servers.",
        "Closed testing: if you join the XORA Android test, you continue with a Google account of your choice. We check that sign-in with Google and add that account's email address to the XTINEX testers Google Group, which Google Play uses to let the account install the test version. We keep nothing else from the sign-in.",
        "The XORA Android app: your name, email address and password when you request access and sign in; your trades, positions, profit and loss, trading settings and alerts; the push-notification token of your phone; and crash reports (never passwords, API keys or request contents). If you choose to connect Binance, your Binance API key and secret are sent to our server over HTTPS and stored there encrypted, and the app does not keep them on your phone.",
        "Your browser: course progress and interface settings are kept in your browser's local storage so the site remembers where you were.",
      ],
    },
    {
      heading: "What we never collect",
      paragraphs: [
        "We never ask for exchange passwords, exchange OTPs, withdrawal API secrets, card PINs, or UPI PINs on this website. The course uses fictional market data and cannot place real orders.",
      ],
    },
    {
      heading: "How we use it",
      items: [
        "To run your account, subscriptions, and the course, and to save your progress across devices.",
        "To verify orders, issue receipts, process cancellations or eligible refunds, and prevent fraudulent transactions.",
        "To see, in aggregate and per learner, how the course is used so we can improve lessons that learners find difficult.",
        "To give testers access to the XORA app on Google Play.",
        "To respond when you contact support.",
      ],
      paragraphs: ["We do not sell your personal information and we do not use it for third-party advertising."],
    },
    {
      heading: "Who processes your data",
      paragraphs: [
        "Only authorised XTINEX administrators can access learner and order records. Trusted infrastructure providers process data on our behalf solely to operate the service: Google Firebase (authentication and database), Google Groups and Google Play (closed testing), Microsoft Azure (website hosting), Razorpay (payment processing), and Binance (only when you connect your Binance account in the XORA app, so it can place the orders you ask for). Each provider processes data under its own security and privacy terms.",
      ],
    },
    {
      heading: "Data retention and account deletion",
      paragraphs: [
        `We keep your account and activity while your account exists, and retain billing records as required by applicable Indian tax and accounting laws. You can delete your XORA app account in the app (Settings → Delete account) or by emailing ${MERCHANT.email} from your account address; see ${MERCHANT.website}/account-deletion. To delete your website account and its records, or to leave the closed test, email ${MERCHANT.email} from your account address. You can clear browser-local progress at any time from the course page or your browser settings.`,
      ],
    },
    {
      heading: "Age",
      paragraphs: ["XORA is intended for adults (18 and over). We do not knowingly collect information from anyone younger."],
    },
    {
      heading: "Grievance officer & contact",
      paragraphs: [
        `For privacy questions or data requests, contact ${MERCHANT.legalName}, ${MERCHANT.address}, at ${CONTACT_LINE}. If this policy changes, the date at the top changes too.`,
      ],
    },
  ],
};

export const ACCOUNT_DELETION: LegalDoc = {
  title: "Delete your XORA account",
  updated: "5 December 2026",
  intro: `This page explains how to delete your account in the XORA app by ${MERCHANT.brand} (${MERCHANT.legalName}) and the data linked to it. You can do this at any time.`,
  sections: [
    {
      heading: "Delete in the app",
      items: [
        "Open the XORA app and sign in.",
        "Go to Settings.",
        "Tap Delete account (below Log Out).",
        "Enter your password and tap Delete my account. Your account is deleted straight away and you are signed out.",
      ],
    },
    {
      heading: "Delete without the app",
      paragraphs: [
        `Email ${MERCHANT.email} from the email address of your XORA account with the subject "Delete my XORA account". We confirm by email and delete the account and its data within 30 days.`,
      ],
    },
    {
      heading: "What is deleted",
      items: [
        "Your XORA account: name, email address and password",
        "Your connected Binance API key and secret",
        "Your trade history, positions, performance data, trading settings and alerts",
        "The push-notification tokens of your phones",
        "Crash reports linked to your account",
      ],
      paragraphs: [
        "Deleting your XORA account does not close your Binance account or any position on it. Close open positions on Binance before you delete your account: XORA stops managing them once the account is deleted.",
      ],
    },
    {
      heading: "What is kept",
      paragraphs: [
        "Billing records for paid plans are kept for as long as Indian tax and accounting laws require, and then deleted. Nothing else linked to you is kept. Backups that still contain your data are overwritten within 30 days.",
        `Questions: ${CONTACT_LINE}.`,
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: "Terms of Service",
  updated: "5 December 2026",
  intro:
    `These terms apply when you use the XORA website (xora.xtinex.com), purchase a XORA plan or the XORA Futures Edge course, or use the XORA app, all operated by ${MERCHANT.legalName} (${MERCHANT.address}). By accessing or purchasing from XORA, you agree to these terms.`,
  sections: [
    {
      heading: "Education and software tools, not financial advice",
      paragraphs: [
        "XORA provides trading education, market analysis, and software tools. Nothing on this website or in the app is financial, investment, or trading advice, and XTINEX does not promise or guarantee profits. Trading crypto futures involves significant risk, including the loss of more than you put in. Any trading decision you make is solely your own.",
      ],
    },
    {
      heading: "Your account",
      items: [
        "Keep your sign-in details confidential. You are responsible for all activity under your account.",
        "Provide an accurate email address you can receive notices and receipts at.",
        "You must be 18 years or older to register or purchase on XORA.",
      ],
    },
    {
      heading: "Plans, pricing, and payments",
      items: [
        "All listed prices are in Indian Rupees (INR / ₹). Subscription plans are offered on weekly (7-day) or monthly (30-day) terms, alongside one-time purchases for the Futures Edge course and Starter Pack bundle.",
        "Paid purchases are processed via authorised payment gateways (such as Razorpay) supporting UPI, cards, net banking, and other enabled payment methods.",
        "Subscriptions do not silently auto-charge without your authorisation or an explicit mandate; you can manage or cancel your plan from My Subscription.",
        "Where a feature or plan is marked as Preview Mode or rolling out in the XORA app, preview activations carry no charge and are provided for evaluation only.",
      ],
    },
    {
      heading: "Cancellations and refunds",
      paragraphs: [
        "All cancellations and refund requests are governed by our Refund & Cancellation Policy (/refund).",
      ],
    },
    {
      heading: "The XORA app (closed testing)",
      paragraphs: [
        "Pre-release versions of the Android app offered through Google Play closed testing may contain bugs or change without notice. Activating a plan on the website never starts, modifies, or stops a live trade on its own.",
      ],
    },
    {
      heading: "Acceptable use",
      items: [
        "Do not copy, resell, share, or republish course lessons, videos, or proprietary content.",
        "Do not attempt to bypass paywalls, probe, overload, or compromise the security of the website, payment flows, or app.",
        "Do not use XORA for any unlawful purpose.",
      ],
    },
    {
      heading: "Intellectual property",
      paragraphs: [
        `The XORA and ${MERCHANT.brand} names, logos, lessons, videos, and software belong to ${MERCHANT.legalName}. A purchase or subscription grants you a personal, non-transferable right to use them for your own learning and trading workflow.`,
      ],
    },
    {
      heading: "Limits of liability",
      paragraphs: [
        `XORA is provided on an "as is" and "as available" basis. To the fullest extent permitted by law, ${MERCHANT.legalName} is not responsible for trading losses, market movements, or indirect or consequential damages arising from your use of the website, course, or app.`,
      ],
    },
    {
      heading: "Governing law and contact",
      paragraphs: [
        `These terms are governed by the laws of India, and any disputes are subject to the courts in Kochi, Kerala. You may close your account at any time; we may suspend accounts that breach these terms. Questions: ${CONTACT_LINE}.`,
      ],
    },
  ],
};

export const REFUND: LegalDoc = {
  title: "Refund & Cancellation Policy",
  updated: "5 December 2026",
  intro:
    `This policy explains cancellations and refunds for purchases made on xora.xtinex.com, operated by ${MERCHANT.legalName} (${MERCHANT.address}).`,
  sections: [
    {
      heading: "App subscriptions (XORA Essential, Plus, and Ultimate)",
      items: [
        "You can cancel your subscription at any time from My Subscription (/account/subscription) or by emailing info@xtinex.com.",
        "Cancelling stops the next billing period. Your plan access remains active until the end of your current 7-day (weekly) or 30-day (monthly) period.",
        "Subscription fees for partial or already-used billing periods are non-refundable once the period has started.",
      ],
    },
    {
      heading: "Futures Edge Course & Complete Starter Pack",
      items: [
        "The Complete XORA Futures Edge course and XORA Complete Starter Pack grant immediate digital access upon payment confirmation.",
        "Because digital course content and software entitlements are delivered instantly, purchases are non-refundable once unlocked on your account, except for the eligible billing errors listed below.",
      ],
    },
    {
      heading: "Eligible refund exceptions",
      paragraphs: ["We issue a full refund if any of the following occurs:"],
      items: [
        "Duplicate payment or accidental double charge for the same order.",
        "Failed transaction where your bank, card, or UPI account was debited but the plan or course was not activated on your account.",
        "Unauthorised or erroneous charge verified with our payment gateway partner.",
      ],
    },
    {
      heading: "How to request a refund",
      paragraphs: [
        `To request a refund or report a billing issue, contact us within 7 days of the transaction at ${MERCHANT.email} or ${MERCHANT.phone} (${MERCHANT.hours}). Please include your account email address, transaction date, and payment or order ID.`,
      ],
    },
    {
      heading: "Refund processing timeline",
      paragraphs: [
        "Once a refund request is verified and approved, we initiate the refund within 2 business days. The amount is credited back to your original payment method within 5–7 business days, depending on your bank, UPI provider, or card issuer.",
      ],
    },
  ],
};
