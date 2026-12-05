"use client";

import { msg, useI18n } from "@/lib/i18n";
import { knownLocationMatches } from "@/modules/jobs/location";

export const quickJobLocations = [
  msg("Taipei"),
  msg("Taiwan"),
  msg("Tokyo"),
  msg("Japan"),
  msg("Singapore"),
] as const;

export function LocationShortcuts({
  active,
  onChoose,
}: {
  active?: string;
  onChoose: (location: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="button-row location-shortcuts"
      role="group"
      aria-label={t("Quick location filters")}
    >
      {quickJobLocations.map((location) => {
        const selected = Boolean(active && knownLocationMatches(location, active));
        return (
          <button
            key={location}
            type="button"
            className={`button ${selected ? "primary" : "secondary"}`}
            aria-pressed={selected}
            onClick={() => onChoose(location)}
          >
            {t(location)}
          </button>
        );
      })}
    </div>
  );
}
