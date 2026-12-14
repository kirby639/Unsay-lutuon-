import { useState } from "react";
import { CookingPot, EggFried, Leaf, Soup, Utensils } from "lucide-react";
import { DISH_IMAGES } from "../utils/recipe";
import type { Recipe } from "../types";

interface DishPhotoProps {
  src?: string;
  imageKey?: Recipe["imageKey"];
  alt: string;
  category?: string;
  region?: string;
  flavorProfile?: string;
  compact?: boolean;
  className?: string;
}

const CATEGORY_VISUALS: Record<
  string,
  {
    bg: string;
    accent: string;
    badgeBg: string;
  }
> = {
  Sabaw: {
    bg: "from-[#F2F5EF] via-[#EAEFE5] to-[#DFEAD8]",
    accent: "text-[#355E3B]",
    badgeBg: "bg-[#355E3B]/10 border-[#355E3B]/20 text-[#355E3B]",
  },
  Gulay: {
    bg: "from-[#EEF4EC] via-[#E5EFE1] to-[#D9E7D4]",
    accent: "text-[#2E6034]",
    badgeBg: "bg-[#2E6034]/10 border-[#2E6034]/20 text-[#2E6034]",
  },
  Almusal: {
    bg: "from-[#FBF4E8] via-[#F7EBDA] to-[#EFE0C7]",
    accent: "text-[#A64B17]",
    badgeBg: "bg-[#A64B17]/10 border-[#A64B17]/20 text-[#A64B17]",
  },
  Merienda: {
    bg: "from-[#F8F1EA] via-[#F1E6DB] to-[#E9D9CA]",
    accent: "text-[#8F3918]",
    badgeBg: "bg-[#8F3918]/10 border-[#8F3918]/20 text-[#8F3918]",
  },
  Ulam: {
    bg: "from-[#F7F1EB] via-[#F1E7DD] to-[#E8DACB]",
    accent: "text-[#B43E14]",
    badgeBg: "bg-[#B43E14]/10 border-[#B43E14]/20 text-[#B43E14]",
  },
};

function CategoryEmblem({
  category,
  className,
}: {
  category?: string;
  className: string;
}) {
  if (category === "Sabaw") return <Soup className={className} strokeWidth={1.5} />;
  if (category === "Gulay") return <Leaf className={className} strokeWidth={1.5} />;
  if (category === "Almusal") return <EggFried className={className} strokeWidth={1.5} />;
  if (category === "Merienda") return <Utensils className={className} strokeWidth={1.5} />;
  return <CookingPot className={className} strokeWidth={1.5} />;
}

export function DishPhoto({
  src,
  imageKey,
  alt,
  category,
  region,
  flavorProfile,
  compact = false,
  className = "",
}: DishPhotoProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src ?? (imageKey ? DISH_IMAGES[imageKey] : undefined);

  if (!resolvedSrc || failed) {
    const theme = CATEGORY_VISUALS[category ?? "Ulam"] ?? CATEGORY_VISUALS.Ulam;

    if (compact) {
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br ${theme.bg} ${theme.accent} ${className}`}
          role="img"
          aria-label={alt}
        >
          <CategoryEmblem category={category} className="w-5 h-5" />
        </div>
      );
    }

    return (
      <div
        className={`relative flex flex-col justify-between bg-gradient-to-br ${theme.bg} p-5 text-[#1A1816] ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${theme.badgeBg}`}
          >
            <CategoryEmblem category={category} className="w-3.5 h-3.5" />
            <span>{category ?? "Filipino Kitchen"}</span>
          </span>
          {region && (
            <span className="text-[11px] font-medium text-[#5C5852] truncate">{region}</span>
          )}
        </div>

        <div className="my-auto py-3 flex items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-xl border border-black/10 bg-white/75 flex items-center justify-center shrink-0 ${theme.accent}`}
          >
            <CategoryEmblem category={category} className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base sm:text-lg font-bold leading-snug text-[#1A1816] line-clamp-2">
              {alt}
            </div>
            {flavorProfile && (
              <div className="text-xs text-[#5C5852] mt-0.5 truncate">{flavorProfile}</div>
            )}
          </div>
        </div>

        <div className="text-[11px] text-[#7A746C] font-medium">
          Curated Filipino Recipe Card
        </div>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
