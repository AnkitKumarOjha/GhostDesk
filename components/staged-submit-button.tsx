"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type ButtonProps = React.ComponentProps<typeof Button>;

/**
 * Submit button that, while its form action runs, walks through real
 * pipeline-step messages instead of a bare spinner (D4.4). Steps advance on a
 * timer and hold on the last one until the server redirects.
 */
export function StagedSubmitButton({
  stages,
  intervalMs = 2500,
  children,
  disabled,
  ...props
}: ButtonProps & { stages: string[]; intervalMs?: number }) {
  const { pending } = useFormStatus();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!pending) return;
    // Derive the stage from elapsed time (set inside the tick, not
    // synchronously in the effect body), so each run starts fresh at stage 0.
    const start = Date.now();
    const id = setInterval(() => {
      const step = Math.floor((Date.now() - start) / intervalMs);
      setIndex(Math.min(step, stages.length - 1));
    }, 300);
    return () => clearInterval(id);
  }, [pending, stages.length, intervalMs]);

  return (
    <Button type="submit" disabled={pending || disabled} {...props}>
      {pending ? (
        <>
          <Spinner />
          {stages[index] ?? stages[stages.length - 1]}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
