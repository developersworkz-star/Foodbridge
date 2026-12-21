import { Link } from "react-router-dom";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2.5 font-display text-xl font-extrabold ${className}`} aria-label="FoodBridge home">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-brand" />
        <path d="M6 21c3-9 9-12 20-12-1 11-6 17-14 17-3 0-5-2-6-5z" fill="#10B981" />
        <path d="M8 25c4-6 8-9 14-12" stroke="#F8FAF7" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      FoodBridge
    </Link>
  );
}
