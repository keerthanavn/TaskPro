// The TaskPro mark: three stacked layers
function Logo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="12 14 176 176" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M100 112l82 36-82 38-82-38z" fill="#0B1B3F" />
      <path d="M100 68l82 36-82 38-82-38z" fill="#1D4ED8" />
      <path d="M100 18l82 38-82 38-82-38z" fill="#8FB4FF" />
    </svg>
  );
}

export default Logo;
