import Link from "next/link";
import Image from "next/image";
import { cn } from "@marketplace/ui";

export function Logo({
  className,
  tone = "ink",
}: {
  className?: string;
  tone?: "ink" | "canvas";
}) {
  const src =
    tone === "canvas"
      ? "/trinklin/logo/trinklin-lime.svg"
      : "/trinklin/logo/trinklin-ink.svg";

  return (
    <Link
      href="/"
      aria-label="Trinklin home"
      className={cn("inline-flex items-center", className)}
    >
      <Image
        src={src}
        alt="Trinklin"
        width={110}
        height={28}
        priority
        className="h-7 w-auto"
      />
    </Link>
  );
}
