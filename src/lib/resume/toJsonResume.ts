/**
 * @file lib/resume/toJsonResume.ts
 * @author David (https://dvh.sh)
 *
 * @created Thu, Dec 03 2026
 *
 * @description
 * Portfolio data as a JSON Resume (https://jsonresume.org/schema), for the
 * Dokimasia render API. The short version keeps each job's first sentence and
 * one bullet with a number in it; the extended version keeps everything.
 */

import type { PortfolioData } from "@/types";
import { getTechBySlug } from "@/utils/tech.utils";

/** The first bullet with a standalone count ("45 event", "20+"), so each job keeps one concrete metric. */
const metricBullet = (bullets: string[] = []) => {
  const hit = bullets.find((b) => /(?:^|\s)\d[\d,]*(?:\+|%|-|\s)/.test(b));
  return hit ? [hit] : [];
};

const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
const names = (slugs: readonly string[] = []) => slugs.map((s) => getTechBySlug(s)?.title ?? s);
const https = (u?: string) => (u ? (u.startsWith("http") ? u : `https://${u}`) : undefined);

/** "Sep 2024 - Oct 2024" or "2024 - 2027" into start and end. */
const range = (text = "") => {
  const [startDate, endDate] = text.split(/\s+-\s+/);
  return { startDate: startDate || undefined, endDate: endDate || undefined };
};

export function toJsonResume(data: PortfolioData, extended: boolean) {
  const p = data.profile;
  const works = (data.works ?? []).filter((w) => extended || w.link);
  const skills = data.skills ?? {};
  const groups = [
    ["Languages", skills.programmingLanguages],
    ["Frameworks", skills.frameworks],
    ["DevOps/Tools", skills.tools],
    ["Cloud/DB", skills.cloud],
    ["AI Tools", skills.aiTools],
  ] as const;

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
      highlights: extended ? e.bullets ?? [] : metricBullet(e.bullets),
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
    education: (data.education ?? []).map((e) => {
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
