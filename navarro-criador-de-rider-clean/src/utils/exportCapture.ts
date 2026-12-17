import html2canvas from 'html2canvas';

const MODERN_COLOR_FN_RE = /\b(oklch|oklab|lab|lch|color-mix|color)\s*\(/i;

const colorCache = new Map<string, string>();
let sharedCanvasCtx: CanvasRenderingContext2D | null = null;

function getColorCtx(): CanvasRenderingContext2D | null {
  if (sharedCanvasCtx) return sharedCanvasCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  sharedCanvasCtx = c.getContext('2d', { willReadFrequently: true });
  return sharedCanvasCtx;
}

/**
 * Resolves any CSS color string (including oklch, oklab, color-mix, color(srgb ...))
 * into a standard rgba(r, g, b, a) string using the browser's own 2D canvas parser.
 */
export function resolveCssColorToRgba(cssColor: string): string {
  const trimmed = cssColor.trim();
  if (!trimmed) return trimmed;
  if (trimmed === 'transparent') return 'rgba(0, 0, 0, 0)';
  if (!MODERN_COLOR_FN_RE.test(trimmed)) return trimmed;

  const cached = colorCache.get(trimmed);
  if (cached) return cached;

  const ctx = getColorCtx();
  if (!ctx) return '#0f172a';

  ctx.clearRect(0, 0, 1, 1);
  // Reset fillStyle to a sentinel, then apply cssColor
  ctx.fillStyle = 'rgba(0, 0, 0, 0)';
  ctx.fillStyle = trimmed;
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  const alpha = +(data[3] / 255).toFixed(3);
  const resolved = `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
  colorCache.set(trimmed, resolved);
  return resolved;
}

/**
 * Finds and replaces every modern CSS color function call (even nested, e.g. inside color-mix or box-shadow)
 * inside a CSS property value string with its resolved rgba(...) equivalent.
 */
export function normalizeCssValueColors(value: string): string {
  if (!value || !MODERN_COLOR_FN_RE.test(value)) return value;

  let out = '';
  let i = 0;
  while (i < value.length) {
    const rest = value.slice(i);
    const match = rest.match(/\b(oklch|oklab|lab|lch|color-mix|color)\s*\(/i);
    if (!match || match.index === undefined) {
      out += rest;
      break;
    }

    // Append prefix before the match
    out += rest.slice(0, match.index);
    const fnStart = i + match.index;
    const openParenIdx = fnStart + match[0].length - 1;

    // Walk balanced parentheses
    let depth = 1;
    let j = openParenIdx + 1;
    while (j < value.length && depth > 0) {
      if (value[j] === '(') depth++;
      else if (value[j] === ')') depth--;
      j++;
    }

    const fnExpr = value.slice(fnStart, j);
    out += resolveCssColorToRgba(fnExpr);
    i = j;
  }

  return out;
}

const EXPLICIT_COLOR_PROPERTIES = [
  'color',
  '-webkit-text-stroke-color',
  'webkit-text-stroke-color',
  'background-color',
  'background-image',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'text-decoration-color',
  'column-rule-color',
  'caret-color',
  'box-shadow',
  'text-shadow',
  'list-style-image',
  'fill',
  'stroke',
  'stop-color',
  'accent-color',
] as const;

/**
 * Blends a hex color (#rrggbb) with white using ratio (0..1 of accent) without CSS color-mix().
 */
export function blendHexWithWhite(hex: string, ratio: number): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c: number) => Math.round(255 * (1 - ratio) + c * ratio);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/**
 * Captures a DOM element to an HTMLCanvasElement safely even when Tailwind v4 emits
 * oklch / oklab / color-mix colors that html2canvas@1.4.1 cannot parse natively.
 */
export interface CaptureOptions {
  scale?: number;
  width?: number;
  height?: number;
}

export async function captureElementToCanvas(
  element: HTMLElement,
  scaleOrOptions: number | CaptureOptions = 2
): Promise<HTMLCanvasElement> {
  const opts: CaptureOptions =
    typeof scaleOrOptions === 'number' ? { scale: scaleOrOptions } : scaleOrOptions;
  const scale = opts.scale ?? 2;
  const markerAttr = 'data-export-capture-root';
  element.setAttribute(markerAttr, 'true');

  try {
    return await html2canvas(element, {
      scale,
      width: opts.width,
      height: opts.height,
      windowWidth: opts.width ? Math.max(1280, opts.width + 64) : undefined,
      windowHeight: opts.height ? Math.max(900, opts.height + 64) : undefined,
      scrollX: 0,
      scrollY: 0,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      onclone: (clonedDoc, clonedRootFromHook) => {
        const win = clonedDoc.defaultView || window;
        const ClonedElement = clonedDoc.defaultView?.Element;

        // Reset any responsive preview scale wrapper so capture is always unscaled 1:1
        clonedDoc.querySelectorAll('[data-a4-scale-wrapper]').forEach(wrapper => {
          const el = wrapper as HTMLElement;
          el.style.setProperty('transform', 'none', 'important');
          el.style.setProperty('width', 'auto', 'important');
          el.style.setProperty('height', 'auto', 'important');
        });

        // 1. Resolve CSS custom properties (--color-*, --tw-*) on :root so pseudo-elements
        //    and inherited variables also resolve to rgba(...)
        const rootComputed = win.getComputedStyle(clonedDoc.documentElement);
        try {
          for (const sheet of Array.from(clonedDoc.styleSheets)) {
            let rules: CSSRuleList;
            try {
              rules = sheet.cssRules;
            } catch {
              continue;
            }
            const walkRules = (ruleList: CSSRuleList) => {
              for (const rule of Array.from(ruleList)) {
                if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
                  walkRules((rule as CSSGroupingRule).cssRules);
                }
                if ('style' in rule && (rule as CSSStyleRule).style) {
                  const style = (rule as CSSStyleRule).style;
                  for (let i = 0; i < style.length; i++) {
                    const propName = style[i];
                    if (propName.startsWith('--')) {
                      const resolvedVar = rootComputed.getPropertyValue(propName);
                      if (resolvedVar && MODERN_COLOR_FN_RE.test(resolvedVar) && !resolvedVar.includes('var(')) {
                        clonedDoc.documentElement.style.setProperty(
                          propName,
                          normalizeCssValueColors(resolvedVar)
                        );
                      }
                    } else {
                      const rawVal = style.getPropertyValue(propName);
                      if (rawVal && MODERN_COLOR_FN_RE.test(rawVal) && !rawVal.includes('var(')) {
                        style.setProperty(
                          propName,
                          normalizeCssValueColors(rawVal),
                          style.getPropertyPriority(propName)
                        );
                      }
                    }
                  }
                }
              }
            };
            walkRules(rules);
          }
        } catch {
          // Ignore cross-origin stylesheet inspection errors
        }

        // 2. Normalize computed color properties on all elements in the cloned document
        const clonedRoot =
          clonedRootFromHook ||
          (clonedDoc.querySelector(`[${markerAttr}="true"]`) as HTMLElement | null);
        const allInRoot = clonedRoot ? Array.from(clonedRoot.querySelectorAll('*')) : [];
        const targets: Element[] = Array.from(
          new Set<Element>([
            clonedDoc.documentElement,
            clonedDoc.body,
            ...Array.from(clonedDoc.querySelectorAll('*')),
            ...(clonedRoot ? [clonedRoot, ...allInRoot] : []),
          ])
        );

        for (const el of targets) {
          if (!((ClonedElement && el instanceof ClonedElement) || el instanceof Element)) continue;
          const styleObj = (el as HTMLElement | SVGElement).style;
          if (!styleObj) continue;

          const computed = win.getComputedStyle(el);

          for (const prop of EXPLICIT_COLOR_PROPERTIES) {
            const val = computed.getPropertyValue(prop);
            if (val && MODERN_COLOR_FN_RE.test(val)) {
              styleObj.setProperty(prop, normalizeCssValueColors(val), 'important');
            }
          }

          for (let i = 0; i < computed.length; i++) {
            const prop = computed[i];
            if (!prop || prop.startsWith('--')) continue;
            const val = computed.getPropertyValue(prop);
            if (val && MODERN_COLOR_FN_RE.test(val)) {
              styleObj.setProperty(prop, normalizeCssValueColors(val), 'important');
            }
          }
        }
      },
    });
  } finally {
    element.removeAttribute(markerAttr);
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality = 0.94
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao converter imagem para arquivo.'));
      },
      mimeType,
      quality
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}
