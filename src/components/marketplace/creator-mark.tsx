import Image from "next/image";
import { creatorInitials, sampleLogoFor } from "@/lib/sample-listings";

export function CreatorMark({ name }: { name: string | null | undefined }) {
  const label = name?.trim() || "Independent creator";
  const logo = sampleLogoFor(name);

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {logo ? (
        <Image src={logo} alt="" width={20} height={20} unoptimized className="size-5 shrink-0 rounded-md" />
      ) : (
        <span
          aria-hidden
          className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-[#2dffc6] bg-[#050807] text-[10px] font-semibold text-[#7dffe0]"
        >
          {creatorInitials(name)}
        </span>
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
