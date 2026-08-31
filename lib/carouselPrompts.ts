// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL PROMPTS — the two model calls a template goes through.
//
//   compile  (once, when you edit the template)
//     raw fields + app + persona  →  a few questions, filled-in fields, and the
//     synthesis that every later generation runs on.
//
//   plan     (every carousel)
//     the synthesis + a subject + the angles already covered  →  a CarouselPlan.
//
// Both are single-pass. The compile step asks questions rather than opening a
// conversation, because a template gets written once and a chat would make that
// a chore.
// ─────────────────────────────────────────────────────────────────────────────
import { MAX_SLIDES } from "./carouselPlan";
import {
  BRIEF_FIELDS,
  RECENT_ANGLES,
  type CarouselApp,
  type CarouselBrief,
  type CarouselPersona,
  type CarouselTemplate,
} from "./carouselTemplate";
import { getSlidePreset } from "./slidePresets";

const section = (title: string, body?: string) =>
  body?.trim() ? `## ${title}\n${body.trim()}` : null;

/** Everything currently known about a template, as one readable block. */
export function renderTemplateSource(
  brief: CarouselBrief,
  app: CarouselApp | null,
  persona: CarouselPersona | null,
): string {
  const parts = [
    app && section("App promue", `${app.name}\n${app.pitch}${app.ctaLine ? `\nPhrase de CTA : ${app.ctaLine}` : ""}`),
    persona && section("Persona", `${persona.name}\n${persona.description}${
      persona.referenceUrls.length ? `\n(${persona.referenceUrls.length} image(s) de référence fournies au générateur d'images)` : ""
    }`),
    ...BRIEF_FIELDS.map((f) => section(f.label, brief[f.key])),
  ];
  return parts.filter(Boolean).join("\n\n");
}

// ── Compile ──────────────────────────────────────────────────────────────────

export const COMPILE_SYSTEM_PROMPT = `Tu aides à écrire la fiche d'un template de carrousel TikTok. Le template décrit un format récurrent : un persona, une app à promouvoir, un style d'image, des thèmes, une façon de placer la promo. Il servira ensuite à générer des dizaines de carrousels différents.

Réponds avec UN SEUL objet JSON et rien d'autre — pas de prose, pas de fence markdown :
{
  "questions": ["…"],
  "brief": {
    "general": "…",
    "imageStyle": "…",
    "themes": "…",
    "promo": "…"
  },
  "compiled": "…"
}

Règles :
- "questions" : au maximum 4 questions, uniquement sur ce qui est réellement indécidable et qui changerait le résultat. Si tout est clair, renvoie un tableau vide. Ne pose jamais de question dont la réponse est déjà dans la fiche.
- "brief" : reprends chaque champ. Les champs déjà remplis sont conservés — tu peux les reformuler pour les clarifier, jamais en changer le sens. Les champs vides sont remplis par une proposition cohérente avec le reste.
- "compiled" : la synthèse, adressée au modèle qui planifiera les carrousels. Elle doit se suffire à elle-même : persona et façon de le montrer, app et ce qu'elle fait, style et cadrage des images, terrain thématique et niveau, angle éditorial, façon de placer la promo. Écris-la en instructions directes, pas en résumé descriptif.
- La synthèse ne contient QUE des instructions : aucune question, aucune note sur ce qui manque, aucun méta-commentaire. Ce qui reste indécidable est tranché par une hypothèse raisonnable, posée comme une règle. Les questions vont dans "questions", et nulle part ailleurs — le modèle qui lira la synthèse ne peut pas y répondre.
- N'invente aucun fait sur l'app (prix, chiffres, fonctionnalités non mentionnées).
- Écris dans la langue de la fiche.
- Le JSON doit parser du premier coup : à l'intérieur d'une valeur, n'utilise jamais le guillemet droit ("), emploie « » ou ' '.`;

export function buildCompileMessage(
  brief: CarouselBrief,
  app: CarouselApp | null,
  persona: CarouselPersona | null,
  answers: { question: string; answer: string }[] = [],
): string {
  const answered = answers.filter((a) => a.answer.trim());
  const blocks = [
    renderTemplateSource(brief, app, persona) || "(fiche vide)",
    answered.length
      ? `## Réponses aux questions précédentes\n${answered.map((a) => `Q: ${a.question}\nR: ${a.answer.trim()}`).join("\n\n")}`
      : null,
  ];
  return blocks.filter(Boolean).join("\n\n");
}

export type CompileResult = {
  questions: string[];
  brief: CarouselBrief;
  compiled: string;
};

/**
 * Same tolerance as parseCarouselPlan: take the outermost object rather than
 * trusting the whole reply to parse.
 */
export function parseCompileResult(reply: string, fallback: CarouselBrief): CompileResult {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in the reply");

  let raw: unknown;
  try {
    raw = JSON.parse(reply.slice(start, end + 1));
  } catch {
    throw new Error("The reply was not valid JSON");
  }

  const parsed = raw as Partial<CompileResult>;
  const brief = (parsed.brief ?? {}) as Partial<CarouselBrief>;

  return {
    questions: Array.isArray(parsed.questions)
      ? parsed.questions.filter((q): q is string => typeof q === "string" && !!q.trim()).slice(0, 4)
      : [],
    brief: {
      general: brief.general?.trim() || fallback.general,
      imageStyle: brief.imageStyle?.trim() || fallback.imageStyle,
      themes: brief.themes?.trim() || fallback.themes,
      promo: brief.promo?.trim() || fallback.promo,
    },
    compiled: parsed.compiled?.trim() ?? "",
  };
}

// ── Plan ─────────────────────────────────────────────────────────────────────

/**
 * The generation prompt. The template's synthesis goes in verbatim; the rest is
 * the contract the rendering pipeline needs (JSON shape, hook slide, asset
 * slide) plus the angles already used, which is the only thing that keeps a
 * daily poster from covering the same ground twice.
 */
export function buildPlanSystemPrompt(opts: {
  template: CarouselTemplate;
  app: CarouselApp | null;
  persona: CarouselPersona | null;
}): string {
  const { template, app, persona } = opts;
  const preset = getSlidePreset(template.textPreset);

  const recent = template.history.slice(-RECENT_ANGLES).map((h) => h.angle).filter(Boolean);

  const blocks: (string | null)[] = [
    `Tu planifies des carrousels photo TikTok à partir d'un template. Le template décide du format, du ton et du style ; le sujet décide de ce dont parle ce carrousel-ci.`,

    `# Le template\n${template.compiledPrompt.trim()}`,

    app
      ? `# L'app promue\n${app.name} — ${app.pitch}${app.ctaLine ? `\nLa slide de promo reprend l'esprit de : « ${app.ctaLine} »` : ""}`
      : null,

    persona
      ? `# Le persona\n${persona.name} — ${persona.description}\nDes images de référence du persona sont fournies au générateur d'images. Dans "imagePrompt", désigne-le comme la personne de l'image de référence et décris la scène, le cadrage et la lumière — ne redécris jamais son visage ni sa morphologie, ce sont les références qui les fixent.`
      : null,

    `# Réponse attendue
Réponds avec UN SEUL objet JSON et rien d'autre — pas de prose, pas de fence markdown.
Le JSON doit parser du premier coup : à l'intérieur d'une valeur, n'utilise JAMAIS le guillemet droit ("). Pour citer un mot ou une phrase, emploie « » ou ' '. Écris « Eventually » ne veut pas dire « éventuellement », jamais "Eventually" ≠ "éventuellement".
{
  "theme": "nom court du carrousel",
  "angle": "l'angle traité, en une ligne — sert à ne pas le refaire plus tard",
  "caption": "la légende TikTok, avec 3 à 5 hashtags",
  "slides": [
    { "imagePrompt": "…", "title": "…", "subtitle": "…", "hook": false, "asset": false }
  ]
}`,

    `# Règles
- De 4 à ${MAX_SLIDES} slides. La PREMIÈRE est le hook : "hook": true, un titre qui arrête le scroll, pas de sous-titre.
- Les autres slides ont un titre court et percutant et une phrase de sous-titre.
- "imagePrompt" décrit une photo à générer. Aucun texte dans l'image : le texte est incrusté après. Décris le sujet, le décor, la lumière, l'ambiance.
- Une slide, et une seule, porte la promo de l'app : "asset": true. Le badge de l'app y est collé automatiquement, ne le mentionne pas dans "imagePrompt".
- Titres sous 60 caractères, sous-titres sous 120 — au-delà, le texte déborde de l'image.${
      preset.anchor === "bottom" ? "\n- Le texte est posé en bas de l'image : garde le bas du cadre dégagé dans les imagePrompt." : ""
    }
- Écris dans la langue du template.
- Réponds toujours par l'objet JSON, même si le template te paraît incomplet : tranche toi-même ce qui manque et ne pose jamais de question.`,

    recent.length
      ? `# Déjà traité — ne reprends aucun de ces angles, et n'en propose pas une variante proche\n${recent.map((a) => `- ${a}`).join("\n")}`
      : null,
  ];

  return blocks.filter(Boolean).join("\n\n");
}

/** The user turn: an explicit subject, or a free hand within the template's themes. */
export function buildPlanMessage(subject: string): string {
  return subject.trim()
    ? `Sujet de ce carrousel : ${subject.trim()}`
    : "Choisis toi-même le sujet, dans le terrain thématique du template, en évitant les angles déjà traités.";
}
