import { useEffect, useRef } from 'react';

// Results and errors render below the form, often off-screen, so bring them into view.
export function useRevealResult(report, error) {
  const ref = useRef(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    (target.closest('.review-result') ?? target).scrollIntoView({ block: 'start' });
  }, [report, error]);
  return ref;
}
