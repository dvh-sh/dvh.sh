/**
 * @file app/api/resume/export/route.ts
 * @author David (https://dvh.sh)
 *
 * @created Sun, Aug 25 2025
 * @updated Thu, Dec 03 2026
 *
 * @description
 * Resume PDF export. The portfolio data becomes a JSON Resume and the Dokimasia
 * render API (https://api.dokimasia.cc) turns it into a PDF.
 */

import { NextResponse, type NextRequest } from "next/server";
import { fetchPortfolioData } from "@/lib/portfolioCache";
import { toJsonResume } from "@/lib/resume/toJsonResume";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const API = "https://api.dokimasia.cc/v1/render";

/**
 * @function GET
 * @param {NextRequest} req - `?version=extended` for the full resume; short otherwise
 * @returns {Promise<NextResponse>} The PDF
 */
export const GET = async (req: NextRequest): Promise<NextResponse> => {
  try {
    const extended = req.nextUrl.searchParams.get("version") === "extended";
    const resume = toJsonResume(await fetchPortfolioData(), extended);
    const key = process.env.DOKIMASIA_API_KEY;
    const res = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify(resume),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("PDF export failed:", res.status, await res.text());
      return new NextResponse("Failed to generate PDF", { status: 502 });
    }
    return new NextResponse(res.body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="david_heffler_resume${extended ? "_extended" : ""}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("PDF export failed:", err);
    return new NextResponse("Failed to generate PDF", { status: 500 });
  }
};
