import type { InterviewCreditMode } from "@/modules/interview/credit-checkout";

type CheckoutEvent = {
  name?: string;
  data?: { transaction_id?: string };
};
type Paddle = {
  Environment: { set: (environment: "sandbox") => void };
  Initialize: (input: { token: string; eventCallback: (event: CheckoutEvent) => void }) => void;
  Checkout: {
    open: (input: {
      transactionId: string;
      settings: { displayMode: "overlay"; showAddDiscounts: false };
    }) => void;
    close: () => void;
  };
};

const sdkUrl = "https://cdn.paddle.com/paddle/v2/paddle.js";
const sdk = () => (window as Window & { Paddle?: Paddle }).Paddle;
let loading: Promise<Paddle> | undefined;
let initializedFor: { mode: InterviewCreditMode; token: string } | undefined;
type EventName = "checkout.completed" | "checkout.closed" | "checkout.error";
let active: { transactionId: string; notify: (event: EventName) => void } | undefined;

function loadPaddle() {
  if (!loading) {
    loading = new Promise<Paddle>((resolve, reject) => {
      const existing = sdk();
      if (existing) return resolve(existing);
      const script = document.createElement("script");
      script.src = sdkUrl;
      script.async = true;
      const timeout = window.setTimeout(() => finish(), 12_000);
      function finish(paddle?: Paddle) {
        window.clearTimeout(timeout);
        script.onload = script.onerror = null;
        if (paddle) return resolve(paddle);
        script.remove();
        reject(new Error("Paddle.js did not load."));
      }
      script.onload = () => finish(sdk());
      script.onerror = () => finish();
      document.head.append(script);
    }).catch((error) => {
      loading = undefined;
      throw error;
    });
  }
  return loading;
}

export async function openPaddleCheckout(
  mode: InterviewCreditMode,
  token: string,
  transactionId: string,
  isCurrent: () => boolean,
  notify: (event: EventName) => void,
) {
  const paddle = await loadPaddle();
  if (!isCurrent()) return;
  if (
    active ||
    (initializedFor && (initializedFor.mode !== mode || initializedFor.token !== token))
  )
    throw new Error("Paddle.js is already in use.");
  if (!initializedFor) {
    if (mode === "sandbox") paddle.Environment.set("sandbox");
    paddle.Initialize({
      token,
      eventCallback: (event) => {
        const checkout = active;
        if (!checkout) return;
        const linked = event.data?.transaction_id;
        if (event.name === "checkout.error" && (!linked || linked === checkout.transactionId)) {
          active = undefined;
          checkout.notify(event.name);
        }
        if (linked !== checkout.transactionId) return;
        if (event.name === "checkout.completed") checkout.notify(event.name);
        if (event.name === "checkout.closed") {
          active = undefined;
          checkout.notify(event.name);
        }
      },
    });
    initializedFor = { mode, token };
  }

  const checkout = { transactionId, notify };
  active = checkout;
  try {
    paddle.Checkout.open({
      transactionId,
      settings: { displayMode: "overlay", showAddDiscounts: false },
    });
  } catch (error) {
    if (active === checkout) active = undefined;
    throw error;
  }
  return () => {
    if (active !== checkout) return;
    active = undefined;
    try {
      paddle.Checkout.close();
    } catch {
      // The provider can remove its overlay before the wallet dismisses it.
    }
  };
}
