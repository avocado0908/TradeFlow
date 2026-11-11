import { pdfRequestSchema } from "@/lib/validation";
import { calculate } from "@/pdf/calculate";
export const runtime = "nodejs";
export async function POST(request: Request) {
  // Phase 1 preview only: never publish an unauthenticated document-generation service.
  if (process.env.NODE_ENV !== "development")
    return Response.json(
      {
        error:
          "PDF export is available in local development. Staff authentication must be connected before enabling production exports.",
      },
      { status: 503 },
    );
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !origin ||
    !URL.canParse(origin) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname) ||
    new URL(origin).host !== request.headers.get("host")
  )
    return Response.json(
      { error: "Only same-origin local workspace requests are allowed." },
      { status: 403 },
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "JSON input required." }, { status: 415 });
  try {
    const raw = await request.text();
    if (raw.length > 1000000)
      return Response.json(
        { error: "This document is too large." },
        { status: 413 },
      );
    const parsed = pdfRequestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success)
      return Response.json(
        {
          error:
            parsed.error.issues[0]?.message || "Check the document details.",
        },
        { status: 400 },
      );
    const { kind, data, business } = parsed.data;
    calculate(data);
    const { generatePDF } = await import("@/pdf/render");
    const result = await generatePDF(kind, data, business);
    return new Response(new Uint8Array(result.buffer), {
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `inline; filename="${result.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Unable to generate PDF." },
      { status: 400 },
    );
  }
}
