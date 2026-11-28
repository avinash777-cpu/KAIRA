import { useEffect, useRef, useState, type RefObject } from 'react';

/** Bind a text value to a [data-bind] slot, shortening with "…" if it exceeds data-max-w.
 *  Measured after document.fonts.ready so real glyph widths are used. */
export function bindText(svgRoot: SVGSVGElement, name: string, value: string): void {
  const slot = svgRoot.querySelector(`[data-bind="${name}"]`);
  if (!slot) return;
  const maxWAttr = slot.getAttribute('data-max-w');
  const maxW = maxWAttr ? Number(maxWAttr) : Infinity;
  let text = String(value == null ? '--' : value);
  if (maxW < Infinity) {
    // Measure with a temporary canvas-like approach: use getComputedTextLength
    const temp = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    temp.setAttribute('font-family', slot.getAttribute('font-family') || 'Share Tech Mono');
    temp.setAttribute('font-size', slot.getAttribute('font-size') || '12');
    temp.setAttribute('letter-spacing', slot.getAttribute('letter-spacing') || '0');
    temp.textContent = text;
    document.body.appendChild(temp as unknown as Node);
    let w = temp.getComputedTextLength();
    document.body.removeChild(temp as unknown as Node);
    if (w > maxW) {
      // Binary search for the longest prefix that fits
      let lo = 0, hi = text.length;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        const cand = text.slice(0, mid) + '…';
        temp.textContent = cand;
        w = temp.getComputedTextLength();
        if (w <= maxW) lo = mid; else hi = mid - 1;
      }
      text = text.slice(0, lo) + '…';
      temp.remove();
    }
  }
  slot.textContent = text;
}

/** Remove all [data-sample] elements inside a container, grouped by their data-sample name. */
export function clearSamples(container: Element): Map<string, Element[]> {
  const byName = new Map<string, Element[]>();
  const samples = container.querySelectorAll('[data-sample]');
  samples.forEach((el) => {
    const name = el.getAttribute('data-sample')!;
    const arr = byName.get(name) ?? [];
    arr.push(el);
    byName.set(name, arr);
  });
  samples.forEach((el) => el.remove());
  return byName;
}

/** Hook: load an SVG (raw text import), insert it into a ref container, bind text slots,
 *  and fit text to data-max-w after fonts are ready. Returns the SVG element ref. */
export function useSvgWidget(
  svgRaw: string,
  bindValues: Record<string, string>,
  containerRef: RefObject<HTMLDivElement>,
): SVGSVGElement | null {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const container = containerRef.current;
    if (!container) return;

    // Insert raw SVG text into the container
    container.innerHTML = svgRaw;
    const svgEl = container.querySelector('svg');
    if (!svgEl || !(svgEl instanceof SVGSVGElement)) return;
    setSvg(svgEl);

    // Wait for fonts to be ready, then bind all text slots
    const run = async () => {
      if (!mountedRef.current) return;
      if (document.fonts) await document.fonts.ready;
      if (!mountedRef.current) return;
      for (const [name, value] of Object.entries(bindValues)) {
        bindText(svgEl, name, value);
      }
    };
    void run();

    return () => {
      mountedRef.current = false;
      container.innerHTML = '';
      setSvg(null);
    };
  }, [svgRaw, containerRef]);

  // Re-bind when values change (after fonts ready)
  useEffect(() => {
    if (!svg) return;
    if (document.fonts) {
      void document.fonts.ready.then(() => {
        if (!mountedRef.current) return;
        for (const [name, value] of Object.entries(bindValues)) {
          bindText(svg, name, value);
        }
      });
    } else {
      for (const [name, value] of Object.entries(bindValues)) {
        bindText(svg, name, value);
      }
    }
  }, [svg, bindValues]);

  return svg;
}
