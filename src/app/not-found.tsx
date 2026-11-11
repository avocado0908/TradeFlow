import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty-state">
      <h1>Page not found</h1>
      <p>Let’s get you back to your workspace.</p>
      <Link className="button button-primary" href="/dashboard">
        Back to overview
      </Link>
    </div>
  );
}
