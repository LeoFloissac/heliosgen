// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL PLAN — what the Assistant proposes and what the template consumes.
// One shape, so the hand-written and the generated paths can't drift apart.
// ─────────────────────────────────────────────────────────────────────────────

export type CarouselSlide = {
  imagePrompt: string;
  title: string;
  subtitle?: string;
  /** Opening slide: title only, centred. */
  hook?: boolean;
  /** Paste the brand asset on this slide. */
  asset?: boolean;
};

export type CarouselPlan = {
  theme: string;
  /** The angle covered, in one line — recorded so the template won't repeat it. */
  angle: string;
  /** The TikTok caption — the equivalent of the legende.md kept next to the slides. */
  caption: string;
  slides: CarouselSlide[];
};

export const MAX_SLIDES = 10;

/**
 * Pulls a plan out of whatever the model answered. It is told to return JSON and
 * nothing else, but a stray sentence or a ```json fence around it is common
 * enough that it isn't worth a retry — so take the outermost object and validate
 * that instead of trusting the whole reply to parse.
 */
export function parseCarouselPlan(reply: string): CarouselPlan {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in the reply");

  let raw: unknown;
  try {
    raw = JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new Error("The reply was not valid JSON");
  }

  const plan = raw as Partial<CarouselPlan>;
  if (!Array.isArray(plan.slides) || plan.slides.length === 0) {
    throw new Error("The plan has no slides");
  }

  const slides = plan.slides.slice(0, MAX_SLIDES).map((s, i) => {
    const slide = (s ?? {}) as Partial<CarouselSlide>;
    if (!slide.title?.trim()) throw new Error(`Slide ${i + 1} has no title`);
    if (!slide.imagePrompt?.trim()) throw new Error(`Slide ${i + 1} has no image prompt`);
    return {
      imagePrompt: slide.imagePrompt.trim(),
      title: slide.title.trim(),
      subtitle: slide.subtitle?.trim() || undefined,
      // The first slide is the hook whether the model flagged it or not.
      hook: i === 0 ? true : !!slide.hook,
      asset: !!slide.asset,
    };
  });

  const theme = plan.theme?.trim() || "Carousel";

  return {
    theme,
    angle: plan.angle?.trim() || theme,
    caption: plan.caption?.trim() || "",
    slides,
  };
}
