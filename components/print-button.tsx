"use client";

import { Button } from "@/components/ui/button";

/** Triggers the browser's print dialog — "Save as PDF" is the v1 PDF export. */
export function PrintButton() {
  return (
    <Button
      variant="outline"
      size="sm"
      className="print:hidden"
      onClick={() => window.print()}
    >
      Print / Save as PDF
    </Button>
  );
}
