import type { ReactNode } from "react";

import type { DesignDirection } from "./directions";

/**
 * PLACEHOLDER signature slots for the design preview.
 *
 * The client's signature layer (hero scene, motif, card treatment, shape
 * language) is real theme code under `app/signature/` or `app/components/`.
 * Replace each placeholder below with the client component it stands for; the
 * harness refuses design approval while the signature layer is identical to
 * the boilerplate (`cli.py stamp-design` reports the changed file set).
 */
function Placeholder({ name, direction, children }: { name: string; direction: DesignDirection; children?: ReactNode }) {
  return (
    <div
      data-signature-placeholder={name}
      className="border-border text-on-surface-secondary rounded-card border border-dashed p-4 text-sm"
    >
      <p className="font-medium">
        Signature placeholder: {name} — {direction.name}
      </p>
      {children}
    </div>
  );
}

export function SignatureHeroScene({ direction, children }: { direction: DesignDirection; children: ReactNode }) {
  return (
    <div data-signature="hero-scene" data-hero-scene={direction.signature.hero_scene}>
      {children}
    </div>
  );
}

export function SignatureMotif({ direction }: { direction: DesignDirection }) {
  return (
    <Placeholder name="motif" direction={direction}>
      <p>Motif: {direction.signature.motif}. Shape language: {direction.signature.shape_language}.</p>
    </Placeholder>
  );
}

export function SignatureSystemSummary({ direction }: { direction: DesignDirection }) {
  const rows = [
    ["Display face", direction.signature.display_face],
    ["Palette roles", Object.entries(direction.signature.palette_roles).map(([role, value]) => `${role}: ${value}`).join(", ")],
    ["Shape language", direction.signature.shape_language],
    ["Motif", direction.signature.motif],
    ["Card treatment", direction.signature.card_treatment],
    ["Hero scene", direction.signature.hero_scene],
    ["Imagery treatment", direction.signature.imagery_treatment],
  ] as const;
  return (
    <Placeholder name="signature system" direction={direction}>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="font-medium">{label}:</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Placeholder>
  );
}
