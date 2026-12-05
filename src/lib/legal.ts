// Privacy Policy and Terms of Service for xora.xtinex.com. Plain data, rendered by src/components/LegalPage.tsx.
// Keep this in step with what the site actually stores (src/auth, src/billing, firebase/firestore.rules)
// and with the closed-testing sign-up (src/testing).

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalDoc = { title: string; updated: string; intro: string; sections: LegalSection[] };

const CONTACT = "info@xtinex.com";

export const PRIVACY: LegalDoc = {
  title: "Privacy Policy",
  updated: "5 December 2026",
  intro:
    "This policy explains what the XORA website (xora.xtinex.com), run by XTINEX, collects about you, why, and how to have it removed. It covers the website, the XORA Futures Edge course and the XORA closed-testing sign-up.",
  sections: [
    {
      heading: "What we collect",
      items: [
        "Your account: the email address and name you sign in with, whether you used email and password or Google, when the account was created, when you last visited and how many times you have signed in. Sign-in is handled by Firebase Authentication (Google); we never see your Google password.",
        "Your course activity: which lessons and checkpoints you open, how far you get into each lesson video (start, 25%, 50%, 75%, finished), which lessons you complete, and your best quiz scores and number of attempts.",
        "Plan records: if you activate a plan or the course in Preview Mode, the plan, billing period and dates. Preview Mode takes no payment, and we never ask for card, UPI or bank details.",
        "Closed testing: if you join the XORA Android test, you join the XORA testers Google Group with a Google account of your choice. Google Groups shows us that account's email address and name, and Google Play uses the membership to let that account install the test version.",
        "Your browser: course progress and a few settings are kept in your browser's local storage so the course remembers where you were.",
      ],
    },
    {
      heading: "What we never collect",
      paragraphs: [
        "We never ask for exchange passwords, one-time codes (OTPs), API keys or payment details on this website. The course uses fictional market data and cannot place real orders.",
      ],
    },
    {
      heading: "How we use it",
      items: [
        "To run your account and the course, and to save your progress across devices.",
        "To see, in aggregate and per learner, how the course is used, so we can improve lessons that people find hard.",
        "To give testers access to the XORA app on Google Play.",
        "To answer you when you contact us.",
      ],
      paragraphs: ["We do not sell your information and we do not use it for advertising."],
    },
    {
      heading: "Who can see it",
      paragraphs: [
        "Only XTINEX administrators can see learner records. The services we use to run the site store data on our behalf: Google Firebase (sign-in and database), Google Groups and Google Play (closed testing) and Microsoft Azure (website hosting). Each processes it under its own privacy terms.",
      ],
    },
    {
      heading: "How long we keep it, and deleting it",
      paragraphs: [
        `We keep your account and activity while your account exists. To delete your account and its records, or to leave the closed test, email ${CONTACT} from the address on your account and we will remove it. You can clear the progress kept in your browser at any time from the course page or your browser settings.`,
      ],
    },
    {
      heading: "Age",
      paragraphs: ["XORA is meant for adults (18 and over). We do not knowingly collect information from anyone younger."],
    },
    {
      heading: "Changes and contact",
      paragraphs: [
        `If this policy changes, the date at the top changes too. Questions: ${CONTACT}.`,
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: "Terms of Service",
  updated: "5 December 2026",
  intro:
    "These terms apply when you use the XORA website (xora.xtinex.com), the XORA Futures Edge course and the XORA test app, all run by XTINEX. By using them you agree to these terms.",
  sections: [
    {
      heading: "Education, not financial advice",
      paragraphs: [
        "XORA provides education, market analysis and guided demo practice. Nothing on this website is financial, investment or trading advice, and XORA does not promise or guarantee profits. Trading crypto futures involves significant risk, including the loss of more than you put in. Any trading decision you make is your own.",
      ],
    },
    {
      heading: "Your account",
      items: [
        "Keep your sign-in details to yourself. You are responsible for what happens under your account.",
        "Give a real email address you can receive mail at.",
        "You must be 18 or over to use XORA.",
      ],
    },
    {
      heading: "Preview Mode",
      paragraphs: [
        "While Preview Mode is on, activating a plan or the course takes no payment and is not a purchase. Preview access can change or end, and features marked as rolling out may change before they launch.",
      ],
    },
    {
      heading: "The XORA test app",
      paragraphs: [
        "The Android app offered through closed testing is pre-release software. It may contain bugs, change without notice or stop working. Please report problems to us rather than relying on it.",
      ],
    },
    {
      heading: "Acceptable use",
      items: [
        "Do not copy, resell or republish the course lessons, videos or other content.",
        "Do not try to break, overload or get around the security of the website or app.",
        "Do not use XORA for anything unlawful.",
      ],
    },
    {
      heading: "Content and ownership",
      paragraphs: [
        "The XORA name, logos, lessons, videos and software belong to XTINEX. You may use them for your own learning while you use XORA.",
      ],
    },
    {
      heading: "Limits of responsibility",
      paragraphs: [
        "XORA is provided as it is. To the extent the law allows, XTINEX is not responsible for trading losses or for indirect losses arising from your use of the website, the course or the app.",
      ],
    },
    {
      heading: "Ending use, changes and contact",
      paragraphs: [
        `You can stop using XORA and ask us to delete your account at any time. We may suspend accounts that break these terms. If these terms change, the date at the top changes too. Questions: ${CONTACT}.`,
      ],
    },
  ],
};
