export function verifyCheckoutSignature(opts: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean;
export function verifyWebhookSignature(opts: {
  rawBody: string;
  signature: string;
  secret: string;
}): boolean;
export function createRazorpayOrder(opts: {
  keyId: string;
  keySecret: string;
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
  client?: any;
}): Promise<{ id: string; amount: number; currency: string }>;
