/**
 * @file lib/resume/toJsonResume.ts
 * @author David (https://dvh.sh)
 *
 * @created Thu, Dec 03 2026
 *
 * @description
 * Portfolio data as a JSON Resume (https://jsonresume.org/schema), for the
 * Dokimasia render API. The short version keeps each job's first sentence and
 * one bullet with a number in it, plus bullets that back the skills list; the extended version keeps everything.
 */

import type { PortfolioData } from "@/types";
import { getTechBySlug } from "@/utils/tech.utils";

const METRIC = /(?:^|\s)\d[\d,]*(?:\+|%|-|\s)/;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (bullet: string, skill: string) =>
  new RegExp(`(?:^|[^\\w+#])${escape(skill)}(?![\\w+#])`, "i").test(bullet);

/**
 * Short-version bullets for one job: the first bullet with a standalone count
 * ("45 event", "20+"), then up to two bullets that name listed skills no
 * earlier bullet named. Without these, a skill like PostgreSQL sits in the
 * skills list with no job to back it, and graders flag it as unsupported.
 * `uncovered` is shared across jobs and shrinks as bullets are picked.
 */
const shortBullets = (bullets: string[] = [], uncovered: Set<string>) => {
  const picked: string[] = [];
  const take = (b: string) => {
    picked.push(b);
    for (const s of Array.from(uncovered)) if (mentions(b, s)) uncovered.delete(s);
  };
  const metric = bullets.find((b) => METRIC.test(b));
  if (metric) take(metric);
  for (let i = 0; i < 2; i++) {
    let best: string | undefined;
    let gain = 0;
    for (const b of bullets) {
      if (picked.includes(b)) continue;
      const g = Array.from(uncovered).filter((s) => mentions(b, s)).length;
      if (g > gain) [best, gain] = [b, g];
    }
    if (!best) break;
    take(best);
  }
  return bullets.filter((b) => picked.includes(b));
};

const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
const names = (slugs: readonly string[] = []) => slugs.map((s) => getTechBySlug(s)?.title ?? s);
const https = (u?: string) => (u ? (u.startsWith("http") ? u : `https://${u}`) : undefined);

/** "Sep 2024 - Oct 2024" or "2024 - 2027" into start and end. */
const range = (text = "") => {
  const [startDate, endDate] = text.split(/\s+-\s+/);
  return { startDate: startDate || undefined, endDate: endDate || undefined };
};

type Education = NonNullable<PortfolioData["education"]>[number];

/**
 * Short version only: degrees of the same type at the same school over the
 * same dates become one line ("AS, Mathematics & Computer Science").
 */
const mergeDegrees = (list: Education[]) => {
  const out: Education[] = [];
  for (const e of list) {
    const [type, ...area] = e.degree.split(", ");
    const twin = out.find((o) => o.school === e.school && o.dates === e.dates && o.degree.split(", ")[0] === type);
    if (twin && area.length) twin.degree = `${twin.degree} & ${area.join(", ")}`;
    else out.push({ ...e });
  }
  return out;
};

export function toJsonResume(data: PortfolioData, extended: boolean) {
  const p = data.profile;
  const works = (data.works ?? []).filter((w) => extended || (w.link && w.shortResume !== false));
  const skills = data.skills ?? {};
  const groups = [
    ["Languages", skills.programmingLanguages],
    ["Frameworks", skills.frameworks],
    ["DevOps/Tools", skills.tools],
    ["Cloud/DB", skills.cloud],
    ["AI Tools", skills.aiTools],
  ] as const;

  const uncovered = new Set(groups.flatMap(([, list]) => names(list)));

  return {
    basics: {
      name: p?.name,
      label: p?.headline,
      email: p?.email,
      url: https(p?.website),
      location: p?.location ? { address: p.location } : undefined,
      profiles: [
        p?.github && { network: "GitHub", url: https(p.github) },
        p?.linkedin && { network: "LinkedIn", url: https(p.linkedin) },
      ].filter(Boolean),
    },
    work: (data.experience ?? []).map((e) => ({
      name: e.company,
      position: e.title,
      location: extended ? e.location : undefined,
      startDate: e.startDate,
      endDate: e.endDate,
      summary: e.description ? (extended ? e.description : firstSentence(e.description)) : undefined,
      highlights: extended ? e.bullets ?? [] : shortBullets(e.bullets, uncovered),
      ...(e.clientWork && works.length
        ? {
            engagementsTitle: extended ? "Client Work" : "Select Client Engagements",
            engagements: works.map((w) => ({
              name: w.title,
              summary: extended && w.technologies?.length ? `${w.shortDescription} Tech: ${w.technologies.join(", ")}.` : w.shortDescription,
              url: https(w.link),
              ...range(w.date),
            })),
          }
        : {}),
    })),
    projects: (data.projects ?? [])
      .filter((x) => x.resume !== false && (extended || x.shortResume !== false))
      .map((x) => ({
        name: x.title,
        description: x.description,
        url: https(x.demoLink ?? x.sourceLink),
        keywords: x.technologies,
        highlights: extended ? x.highlights ?? [] : [],
      })),
    skills: groups.filter(([, list]) => list?.length).map(([name, list]) => ({ name, keywords: names(list) })),
    education: (extended ? data.education ?? [] : mergeDegrees(data.education ?? [])).map((e) => {
      const [studyType, ...area] = e.degree.split(", ");
      const { startDate, endDate } = range(e.dates);
      // Still enrolled: say so, as the old PDF's "Expected" label did.
      return { institution: e.school, studyType, area: area.join(", ") || undefined, startDate, endDate: e.expected && endDate ? `${endDate} (expected)` : endDate };
    }),
    meta: {
      dokimasia: {
        docType: "resume",
        region: "us",
        sectionOrder: ["work", "projects", "skills", "education"],
        emphasis: data.keywords ?? data.highlightKeywords ?? [],
        template: { id: "classic" },
      },
    },
  };
}
