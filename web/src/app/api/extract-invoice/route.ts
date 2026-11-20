import { NextResponse } from "next/server";
import type { ExtractedInvoice } from "@/lib/bizpay";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024;

function demoExtract(fileName: string): ExtractedInvoice {
  const lower = fileName.toLowerCase();
  if (lower.includes("dup") || lower.includes("repeat")) {
    return {
      supplierName: "Acme Office Supply",
      supplierAddress: "",
      invoiceId: "INV-1001",
      amount: "50.00",
      currency: "USD",
      dueDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
      description: "Duplicate demo invoice — same fingerprint as INV-1001",
      confidence: 0.92,
      warnings: ["Demo duplicate sample. Submitting twice should hit on-chain DuplicateInvoice."],
      source: "demo",
    };
  }
  if (lower.includes("chair") || lower.includes("acme")) {
    return {
      supplierName: "Acme Office Supply",
      supplierAddress: "",
      invoiceId: "INV-1001",
      amount: "50.00",
      currency: "USD",
      dueDate: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10),
      description: "Ergonomic chairs × 2",
      confidence: 0.94,
      warnings: [],
      source: "demo",
    };
  }
  return {
    supplierName: "Northwind Services",
    supplierAddress: "",
    invoiceId: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
    amount: "125.50",
    currency: "USD",
    dueDate: new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10),
    description: "Monthly retainer — design & ops",
    confidence: 0.8,
    warnings: [
      "Demo extractor (no OPENAI_API_KEY). Review every field before signing.",
      "Paste the supplier wallet address before creating the payment.",
    ],
    source: "demo",
  };
}

async function llmExtract(bytes: Uint8Array, mime: string, fileName: string): Promise<ExtractedInvoice | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;

  const b64 = Buffer.from(bytes).toString("base64");
  const dataUrl = `data:${mime};base64,${b64}`;
  const isPdf = mime === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");

  const content: Array<Record<string, unknown>> = [
    {
      type: "text",
      text:
        "Extract invoice fields for an accounts-payable payment. Return ONLY JSON with keys: supplierName, supplierAddress (0x… if present else empty string), invoiceId, amount (decimal string), currency, dueDate (YYYY-MM-DD or empty), description, confidence (0-1), warnings (string[]). Amount must be the total due. Never invent a crypto address.",
    },
  ];

  if (!isPdf) {
    content.push({ type: "image_url", image_url: { url: dataUrl } });
  } else {
    content[0] = {
      type: "text",
      text: `${(content[0] as { text: string }).text}\nFilename: ${fileName}. PDF bytes were uploaded but vision may not read PDFs; estimate carefully and add a warning to verify manually.`,
    };
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You extract invoice data for Bizpay. Never authorize payments." },
        { role: "user", content },
      ],
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = json.choices?.[0]?.message?.content;
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<ExtractedInvoice>;
  return {
    supplierName: String(parsed.supplierName ?? ""),
    supplierAddress: String(parsed.supplierAddress ?? ""),
    invoiceId: String(parsed.invoiceId ?? ""),
    amount: String(parsed.amount ?? ""),
    currency: String(parsed.currency ?? "USD"),
    dueDate: String(parsed.dueDate ?? ""),
    description: String(parsed.description ?? ""),
    confidence: Number(parsed.confidence ?? 0.7),
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
    source: "llm",
  };
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Upload an invoice file." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large (max 4MB)." }, { status: 400 });
    }

    const buf = new Uint8Array(await file.arrayBuffer());
    const mime = file.type || "application/octet-stream";
    const llm = await llmExtract(buf, mime, file.name);
    const result = llm ?? demoExtract(file.name);
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Extraction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
