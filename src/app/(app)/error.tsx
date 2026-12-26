"use client";

import { EmptyState } from "@/components/EmptyState";

export default function PageError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="page">
      <EmptyState
        title="This page didn’t load"
        action={
          <button type="button" className="btn btn-primary" onClick={() => retry()}>
            Try again
          </button>
        }
      >
        Your memories are safe. This is usually a brief connection problem.
      </EmptyState>
    </div>
  );
}
