import type { Locale } from "../../lib/i18n";
import { rolePracticeHref, type PracticeCase } from "../../modules/learning/role-practice";
import { decisions } from "./practice-decisions";
export type DecisionInviteProps = {
  item: PracticeCase;
  locale: Locale;
  origin: string;
  t: (key: string) => string;
};

// Build the invitation from authored data only. No answer, score, draft or current URL.
export function decisionInvitation({ item, locale, origin, t }: DecisionInviteProps) {
  const { scenario, options } = decisions[item.id];
  const link = new URL(rolePracticeHref(locale, item), origin);
  link.search = "utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=role_practice";
  const title = t("AI interviews") + " · RoleFoundry";
  const text = [t(scenario), "", "1. " + t(options[0]), "2. " + t(options[1])].join("\n");
  return { title, text, url: link.href };
}
