import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";

export default function NotFound() {
  return (
    <div className="page">
      <EmptyState
        title="That isn’t here anymore"
        action={
          <Link href="/dashboard" className="btn btn-primary">
            Go home
          </Link>
        }
      >
        It may have been deleted, or the link is wrong.
      </EmptyState>
    </div>
  );
}
