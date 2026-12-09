import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Ergonomics and design-token contract for the settings panel.
 *
 * These are the properties a visual refresh is most likely to regress
 * silently: the pointer-target floor, the flat-fill rule, and the
 * class-scoped theme overrides that must win in any Obsidian theme.
 */
describe("settings ergonomics CSS", () => {
  const css = readFileSync(resolve(__dirname, "../../styles.css"), "utf8");

  it("keeps every interactive control at or above the 24px target floor", () => {
    // Primary and compact control heights are declared once, as tokens.
    expect(css).toMatch(/--pkv-control-h:\s*36px/);
    expect(css).toMatch(/--pkv-control-h-sm:\s*30px/);

    for (const selector of [
      ".pkv-sync-button",
      ".pkv-sync-input",
      ".pkv-sync-theme-button",
      ".pkv-sync-time-toggle",
      ".pkv-sync-help-link",
      ".pkv-sync-checkbox-row"
    ]) {
      const start = css.indexOf(`${selector},`);
      const at = start === -1 ? css.indexOf(`${selector} {`) : start;
      expect(at, `missing rule for ${selector}`).toBeGreaterThan(-1);
      const body = css.slice(at).split("}")[0];
      expect(
        body,
        `${selector} must declare a height or min-height token`
      ).toMatch(/(min-)?height:\s*var\(--pkv-control-h(-sm)?\)/);
    }
  });

  it("keeps checkbox rows a single hit area with a real-sized box", () => {
    expect(css).toMatch(
      /\.pkv-sync-checkbox-row input\[type="checkbox"\]\s*\{[\s\S]+?width:\s*16px/
    );
    expect(css).toMatch(
      /\.pkv-sync-checkbox-row input\[type="checkbox"\]\s*\{[\s\S]+?height:\s*16px/
    );
  });

  it("uses flat fills: no decorative gradients on chrome", () => {
    // The only gradient allowed is the diagonal hatch that marks an empty
    // diff cell; everything else is a flat fill.
    const gradients = css.match(/(?:linear|radial|conic)-gradient\(/g) ?? [];
    expect(gradients).toHaveLength(1);
    expect(css).toMatch(/\.pkvsync-diff-empty[^}]*repeating-linear-gradient/s);
  });

  it("ships the infrastructure accent and semantic status colours", () => {
    expect(css).toContain("--pkv-mark: #0a5eb0");
    expect(css).toContain("--pkv-mark-hover: #084d93");
    expect(css).toContain("--pkv-mark: #5aa9f5");
    // Square-leaning radii: equipment-panel feel, not pill buttons.
    expect(css).toMatch(/--pkv-radius-2:\s*5px/);
    expect(css).toMatch(/--pkv-radius-3:\s*6px/);
  });

  it("styles every modal family the UI emits", () => {
    // A modal family with no rule renders unstyled; this pins the set.
    for (const selector of [
      ".pkvsync-migrate-modal",
      ".pkvsync-migrate-status",
      ".pkvsync-migrate-scan",
      ".pkvsync-migrate-notice",
      ".pkvsync-migrate-progress",
      ".pkvsync-migrate-refused",
      ".pkvsync-rollback-confirm-modal",
      ".pkvsync-rollback-confirm-body",
      ".pkvsync-rollback-confirm-warning",
      ".pkvsync-rollback-confirm-prompt",
      ".pkvsync-rollback-confirm-actions",
      ".pkvsync-delete-conflicts-modal",
      ".pkvsync-delete-conflicts-body",
      ".pkvsync-delete-conflicts-actions",
      ".pkvsync-restore-body",
      ".pkvsync-history-loading",
      ".pkvsync-diff-loading",
      ".pkvsync-history-meta",
      ".pkvsync-conflict-error",
      ".pkvsync-conflicts-error",
      ".pkvsync-merge-marker-content",
      ".pkv-sync-help-link",
      ".pkv-sync-theme-field"
    ]) {
      expect(css, `missing rule for ${selector}`).toContain(`${selector}`);
    }
  });

  it("keeps store-bot css red lines", () => {
    expect(css).not.toContain("!important");
    expect(css).not.toContain(":has(");
  });
});
