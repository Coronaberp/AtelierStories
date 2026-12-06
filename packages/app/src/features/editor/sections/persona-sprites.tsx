import { useState } from "react";
import { ChevronDown, ImagePlus, LoaderCircle, Maximize2, Trash2 } from "lucide-react";
import type { PersonaPreset } from "@yumina/engine";
import { personaSpriteExpressions, type PersonaSpriteExpression } from "@yumina/shared";
import { ImageLightbox, type PreviewImage } from "@/components/image-lightbox";
import { Button, buttonVariants } from "@/components/ui/button";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { resolveImageUrl } from "@/lib/asset-url";
import "./persona-sprites.css";

interface PersonaSpritesProps {
  persona: PersonaPreset;
  disabled: boolean;
  canRemove: boolean;
  uploadingFor: string | null;
  onUpload: (expression: PersonaSpriteExpression) => void;
  onRemove: (expression: PersonaSpriteExpression) => void;
}

export function PersonaSprites({ persona, disabled, canRemove, uploadingFor, onUpload, onRemove }: PersonaSpritesProps) {
  const [preview, setPreview] = useState<PreviewImage | null>(null);
  const assigned = personaSpriteExpressions.filter(expression => Boolean(persona.sprites?.[expression])).length;

  return (
    <details className="persona-sprites" aria-label={`${persona.name} VN stage sprites`}>
      <summary className="persona-sprites__summary">
        <span>VN stage sprites</span>
        <span className="persona-sprites__count">{assigned} of {personaSpriteExpressions.length}<span className="sr-only"> assigned</span></span>
        <ChevronDown className="persona-sprites__chevron" aria-hidden="true" />
      </summary>
      <div className="persona-sprites__contents">
        <p className="persona-sprites__hint">Transparent cutouts appear on stage when this persona speaks.</p>
        <ul className="persona-sprites__slots">
          {personaSpriteExpressions.map(expression => {
            const sprite = persona.sprites?.[expression];
            const url = resolveImageUrl(sprite);
            const label = expression.charAt(0).toUpperCase() + expression.slice(1);
            const uploading = uploadingFor === `${persona.id}:${expression}`;
            const spriteName = `${persona.name} ${expression} sprite`;
            return (
              <li className="persona-sprites__slot" key={expression}>
                <span className="persona-sprites__label">{label}</span>
                {url ? (
                  <button type="button" className="persona-sprites__stage persona-sprites__preview"
                    aria-label={`View ${expression} sprite for ${persona.name}`} onClick={() => setPreview({ src: url, alt: spriteName })}>
                    <img src={url} alt="" loading="lazy" draggable={false} />
                    <Maximize2 className="persona-sprites__zoom" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="persona-sprites__stage" aria-label={sprite ? "Image unavailable" : "No sprite"} role="img">
                    <ImagePlus aria-hidden="true" className="size-5" />
                  </div>
                )}
                <div className="persona-sprites__actions">
                  <Button type="button" variant="ghost" className="persona-sprites__upload"
                    disabled={disabled || uploadingFor !== null} aria-busy={uploading || undefined}
                    aria-label={`Upload ${expression} sprite for ${persona.name}`} onClick={() => onUpload(expression)}>
                    {uploading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : sprite ? "Replace" : "Upload"}
                  </Button>
                  {sprite && (
                    <HoldToConfirm intent="remove" disabled={!canRemove || uploadingFor !== null}
                      aria-label={`Remove ${expression} sprite for ${persona.name}`} onClick={() => onRemove(expression)}
                      className={buttonVariants({ variant: "ghost", size: "icon", className: "persona-sprites__remove" })}>
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </HoldToConfirm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {preview && <ImageLightbox image={preview} onClose={() => setPreview(null)} />}
    </details>
  );
}
