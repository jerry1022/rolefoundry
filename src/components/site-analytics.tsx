"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { safeAnalyticsEvent } from "@/lib/analytics-url";

function beforeSend(event: BeforeSendEvent) {
  return safeAnalyticsEvent(event, window.location.origin);
}

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
