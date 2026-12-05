/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" enables the XORA Futures Edge course at /learn/futures-edge (default off). */
  readonly VITE_FUTURES_EDGE_ENABLED?: string;
  /** Firebase web app config (public). Sign-in is off until VITE_FIREBASE_API_KEY and VITE_FIREBASE_PROJECT_ID are set. */
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  /** Comma-separated admin emails (default tisan@xtinex.com). Keep in step with firebase/firestore.rules. */
  readonly VITE_ADMIN_EMAILS?: string;
  /** "true" connects to the local Firebase emulators (testing only). */
  readonly VITE_FIREBASE_EMULATOR?: string;
  /** Join page of the Google Group listed as testers on the Play closed-testing track. "Test the XORA app" stays hidden until set. */
  readonly VITE_TESTERS_GROUP_URL?: string;
  /** Android package name on Google Play (default com.xtinex.xora). */
  readonly VITE_ANDROID_PACKAGE?: string;
  /** "payments" enables Razorpay checkout; anything else runs in Paymentless Preview Mode. */
  readonly VITE_BILLING_MODE?: string;
  /** Public Razorpay Key ID (e.g. rzp_test_... or rzp_live_...). Never put KEY_SECRET in VITE_* vars. */
  readonly VITE_RAZORPAY_KEY_ID?: string;
}
