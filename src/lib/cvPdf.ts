import { cv } from "@/data/cv";

/**
 * Downloads the actual CV PDF file directly.
 */
export async function downloadCvPdf(): Promise<void> {
  const response = await fetch("/SurajGaneshResume.pdf");
  if (!response.ok) {
    throw new Error("Failed to fetch CV PDF");
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Suraj-Ganesh-CV.pdf";
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}
