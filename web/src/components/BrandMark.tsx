import Link from "next/link";

export function BrandMark({
  tone = "dark",
  size = 48,
  href = "/",
  withWordmark = false,
  wordmarkClassName = "",
}: {
  tone?: "dark" | "light";
  /** Square display size in px (zoomed logo mark is 1:1). */
  size?: number;
  href?: string | null;
  withWordmark?: boolean;
  wordmarkClassName?: string;
}) {
  const content = (
    <>
      <img
        src="/logo.png"
        alt="BizPay"
        width={size}
        height={size}
        className={`brand-mark-img${tone === "light" ? " light" : ""}`}
        style={{ width: size, height: size, objectFit: "contain" }}
        draggable={false}
      />
      {withWordmark ? (
        <span className={`brand-wordmark ${wordmarkClassName}`.trim()}>Bizpay</span>
      ) : null}
    </>
  );

  if (href === null) {
    return <span className={`brand-link ${tone}`}>{content}</span>;
  }

  return (
    <Link href={href} className={`brand-link ${tone}`}>
      {content}
    </Link>
  );
}
