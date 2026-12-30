export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#0369a1" />
      <path
        d="M18 7.5C18 7.5 10.5 15.8 10.5 21.1C10.5 25.2421 13.8579 28.6 18 28.6C22.1421 28.6 25.5 25.2421 25.5 21.1C25.5 15.8 18 7.5 18 7.5Z"
        fill="#e0f2fe"
      />
      <path
        d="M14.2 21.5C14.2 23.6 15.9 25.3 18 25.3"
        stroke="#0369a1"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
