"use client";

import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  radarSavedSearchLimit,
  radarSearchNameSchema,
  type RadarSavedSearch,
} from "@/modules/outcomes/radar";

export function RadarSavedSearches({
  searches,
  matchCounts,
  busy,
  onOpen,
  onSave,
  onDelete,
}: {
  searches: RadarSavedSearch[];
  matchCounts?: ReadonlyMap<string, number>;
  busy: boolean;
  onOpen: (search: RadarSavedSearch) => void;
  onSave: (name: string, id: string | null) => Promise<string | undefined>;
  onDelete: (id: string) => void;
}) {
  const { t, fmt } = useI18n();
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const search = searches.find((item) => item.id === selected);
  const parsedName = radarSearchNameSchema.safeParse(name);
  const duplicate =
    parsedName.success &&
    searches.some(
      (item) => item.id !== search?.id && item.name.toLowerCase() === parsedName.data.toLowerCase(),
    );
  const full = !search && searches.length >= radarSavedSearchLimit;

  return (
    <section className="panel section-block">
      <h2>{t("Saved radar searches")}</h2>
      <label>
        {t("Choose a radar search")}
        <select
          aria-label={t("Choose a radar search")}
          disabled={busy}
          value={search?.id ?? ""}
          onChange={(event) => {
            const id = event.currentTarget.value;
            setSelected(id);
            setName(searches.find((item) => item.id === id)?.name ?? "");
          }}
        >
          <option value="">{t("New radar search")}</option>
          {searches.map((item) => {
            const count = matchCounts?.get(item.id);
            return (
              <option key={item.id} value={item.id}>
                {count === undefined
                  ? item.name
                  : t("{name} · {count} in this scan", {
                      name: item.name,
                      count: fmt.number(count),
                    })}
              </option>
            );
          })}
        </select>
      </label>
      <label>
        {t("Search name")}
        <input
          aria-label={t("Search name")}
          value={name}
          disabled={busy}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      {duplicate && (
        <p className="notice" role="status">
          {t("Use a different name for each radar search.")}
        </p>
      )}
      {full && (
        <p className="notice" role="status">
          {t("You can keep up to 8 radar searches.")}
        </p>
      )}
      <div className="button-row">
        {search && (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => onOpen(search)}
          >
            {t("Open saved search")}
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          disabled={busy || full || duplicate || !parsedName.success}
          onClick={async () => {
            if (!parsedName.success) return;
            const id = await onSave(parsedName.data, search?.id ?? null);
            if (id) setSelected(id);
          }}
        >
          {t(search ? msg("Update saved search") : msg("Save as new search"))}
        </button>
        {search && (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              if (window.confirm(t("Delete this saved radar search?"))) onDelete(search.id);
            }}
          >
            {t("Delete saved search")}
          </button>
        )}
      </div>
    </section>
  );
}
