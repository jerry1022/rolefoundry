"use client";

import { Suspense, lazy, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Copy,
  MessagesSquare,
  Database,
  ChartSpline,
  Cpu,
  Palette,
  Compass,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import { msg, useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { careerWarmup } from "@/lib/career-warmup";
import { localizedCareerPath } from "@/lib/career-paths-zh-tw";
import { getCareerPath, type CareerPathId } from "@/lib/career-paths";
import {
  firstCourse,
  roleFinderHref,
  roleCourseHref,
  rolePairs,
  sharedDirection,
} from "@/modules/learning/role-finder";
import { labLibraryHref } from "@/modules/learning/lab-quiz";
import styles from "./role-finder.module.css";

const RoleLab = lazy(() => import("./role-lab"));

const categories: { label: string; Icon: LucideIcon; pair: (typeof rolePairs)[number] }[] = [
  {
    label: msg("Help people find answers and finish routine tasks"),
    Icon: MessagesSquare,
    pair: rolePairs[0],
  },
  { label: msg("Turn messy records into useful data"), Icon: Database, pair: rolePairs[1] },
  { label: msg("Improve how a model makes predictions"), Icon: ChartSpline, pair: rolePairs[2] },
  { label: msg("Make AI work reliably outside the lab"), Icon: Cpu, pair: rolePairs[3] },
  { label: msg("Shape how people use an AI product"), Icon: Palette, pair: rolePairs[4] },
];
const assignments: Record<CareerPathId, string> = {
  "ai-llm-applications": msg(
    "Build an assistant that cites the right policy when answering a customer.",
  ),
  "ai-automation-operations": msg("Route incoming invoices and send exceptions to a reviewer."),
  "data-analytics-science": msg("Explain why two teams report different customer counts."),
  "data-engineering": msg("Repair a failed import without duplicating yesterday\u2019s orders."),
  "machine-learning": msg("Compare two churn models on a group of unseen customers."),
  "ai-research": msg("Reproduce a paper\u2019s result and isolate which change mattered."),
  "mlops-platform": msg("Catch a failing prediction service and decide when to roll back."),
  "computer-vision-edge": msg("Get a camera to recognize defects under poor lighting."),
  "ai-product-consulting": msg("Choose a small pilot and decide what success would look like."),
  "ai-design-content": msg("Test whether AI rewrites keep the writer\u2019s intent and tone."),
};
export function RoleFinder({
  initial,
  origin,
  messages,
}: {
  initial: Locale;
  origin: string;
  messages?: Record<string, string>;
}) {
  const { locale: current, setLocale, t: translate } = useI18n();
  const { loading } = useLocaleChange();
  const [ready, setReady] = useState(false);
  const [group, setGroup] = useState<(typeof categories)[number]>();
  const [selected, select] = useState<CareerPathId>();
  const heading = useRef<HTMLHeadingElement>(null);
  const move = useRef(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    const read = () => {
      const id = sharedDirection(window.location.hash);
      setGroup(id ? categories.find(({ pair }) => pair.some((value) => value === id)) : undefined);
      select(id);
    };
    read();
    setReady(true);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [initial, setLocale]);
  useEffect(() => {
    if (move.current) {
      heading.current?.focus();
      move.current = false;
    }
  }, [group, selected]);
  const starting = !ready || loading === initial;
  const locale = starting ? initial : current;
  const t = (source: string) => (starting ? (messages?.[source] ?? source) : translate(source));
  function choose(next?: typeof group, id?: CareerPathId) {
    if (window.location.hash)
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    move.current = true;
    setGroup(next);
    select(id);
  }
  const other = group?.pair.find((id) => id !== selected);
  return (
    <article className={styles.shell} lang={locale} aria-labelledby="finder-title">
      <div className={styles.banner}>
        <div className={styles.brand}>
          <Compass size={21} aria-hidden="true" />
          {t("AI role finder")}
        </div>
        <h1 id="finder-title">{t("Which AI role should I try?")}</h1>
        <p>
          {t(
            "Choose two tasks to explore one of ten AI careers. Get a project idea, an interview question and a DeepLearning.AI course.",
          )}
        </p>
      </div>
      <div className={styles.track} aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <span key={n} data-on={n <= (selected ? 2 : group ? 1 : 0)} />
        ))}
      </div>
      <div className={styles.line}>
        <h2 tabIndex={-1} ref={heading}>
          {selected
            ? t(getCareerPath(selected).title)
            : group
              ? t("Which task would you take on first?")
              : t("Pick a problem you’d enjoy solving")}
        </h2>
        {group && (
          <button type="button" onClick={() => choose()}>
            <ArrowLeft size={16} aria-hidden="true" />
            {t("Choose a different problem")}
          </button>
        )}
      </div>
      {!group ? (
        <div className={styles.menu}>
          {categories.map(({ label, Icon }, i) => (
            <button type="button" key={label} onClick={() => choose(categories[i])}>
              <i>
                <Icon aria-hidden="true" size={23} />
              </i>
              {t(label)}
              <ArrowRight aria-hidden="true" size={18} />
            </button>
          ))}
        </div>
      ) : !selected ? (
        <div className={styles.pair}>
          {group.pair.map((id, i) => (
            <button type="button" key={id} onClick={() => choose(group, id)}>
              <b aria-hidden="true">{i === 0 ? "A" : "B"}</b>
              {t(assignments[id])}
              <ArrowRight size={20} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <Guide key={selected + locale} id={selected} locale={locale} origin={origin} t={t} />
      )}
      {group && selected && other && (
        <button className={styles.alternative} type="button" onClick={() => choose(group, other)}>
          <span>
            {t("Compare the other direction")} · {t(getCareerPath(other).title)}
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
      <Link className={styles.try} prefetch={false} href={labLibraryHref(locale, selected)}>
        {t("Explore 10 projects without writing code")} <ArrowRight size={17} aria-hidden="true" />
      </Link>
      <p className={styles.privacy}>
        {t(
          "Your choices stay in this tab. This exercise explores interests and does not assess qualifications.",
        )}
      </p>
    </article>
  );
}

function Guide({
  id,
  locale,
  origin,
  t,
}: {
  id: CareerPathId;
  locale: Locale;
  origin: string;
  t: (key: string) => string;
}) {
  const path = localizedCareerPath(getCareerPath(id), locale);
  const first = firstCourse[id];
  const challenge = careerWarmup[id][first.prompt - 1];
  const rehearsal = "/warmup/?path=" + id + "&prompt=" + first.prompt;
  const course = roleCourseHref(id);
  const text = [
    t(path.title),
    origin + roleFinderHref(locale, id),
    "",
    t("A first portfolio project"),
    path.project,
    ...path.evidence.map((e) => "- " + e),
    "",
    t(challenge.question),
    origin + rehearsal,
    ...(challenge.exercise ? [origin + challenge.exercise] : []),
    "",
    "DeepLearning.AI · " + first.title,
    course,
  ].join("\n");
  const [lab, setLab] = useState(false);
  const [share, setShare] = useState<"copied" | "manual">();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setShare("copied");
    } catch {
      setShare("manual");
    }
  }
  return (
    <>
      <div className={styles.grid}>
        <section className={styles.project}>
          <p lang={path.lang}>{path.work}</p>
          <h3>{t("A first portfolio project")}</h3>
          <p lang={path.lang}>{path.project}</p>
          <h3>{t("Evidence to include")}</h3>
          <ul lang={path.lang}>
            {path.evidence.map((row) => (
              <li key={row}>{row}</li>
            ))}
          </ul>
          {challenge.exercise && (
            <Link className={styles.try} href={challenge.exercise} prefetch={false}>
              {t("Try a related hands-on exercise")} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          )}
          <Link className={styles.jobs} href={"/jobs/?specialization=" + id} prefetch={false}>
            {t("Browse jobs in this field")} <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
        <section className={styles.study}>
          <div>
            <strong>
              <BookOpen size={19} aria-hidden="true" />
              DeepLearning.AI
            </strong>
            <h3 lang="en">{first.title}</h3>
            <p>{t(challenge.hint)}</p>
            <a href={course} target="_blank" rel="noopener noreferrer">
              {t("Study on DeepLearning.AI")}
              <ArrowUpRight size={18} aria-hidden="true" />
              <span className="sr-only">{t("Opens in a new tab")}</span>
            </a>
          </div>
          <div>
            <p>{t(challenge.question)}</p>
            <Link href={rehearsal} prefetch={false}>
              {t("Rehearse this interview question")}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
      <details className={styles.labPanel} onToggle={(e) => setLab(e.currentTarget.open)}>
        <summary>{t("Try a smaller version with sample data")}</summary>
        {lab && (
          <Suspense fallback={<span aria-busy="true">…</span>}>
            <RoleLab id={id} origin={origin} />
          </Suspense>
        )}
      </details>
      <button className={styles.copy} type="button" onClick={copy}>
        <Copy size={16} aria-hidden="true" />
        {t("Copy this career guide")}
      </button>
      {share === "copied" && (
        <p role="status">{t("Guide copied with public project, practice and course links.")}</p>
      )}
      {share === "manual" && (
        <label className={styles.manual}>
          {t("Copy the guide below")}
          <textarea
            readOnly
            value={text}
            onFocus={(event) => event.currentTarget.select()}
            rows={6}
          />
        </label>
      )}
    </>
  );
}
