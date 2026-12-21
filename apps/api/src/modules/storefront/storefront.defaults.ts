/**
 * Storefront defaults.
 *
 * The values themselves live in `@marketplace/validation/storefront-defaults`
 * so that the seller portal's live preview applies exactly the same preset
 * defaults the server would, rather than a second copy that can drift. This
 * file stays as the module's own entry point for them.
 */
export {
  PRESET_DEFAULTS,
  defaultTheme,
  defaultSections,
  defaultConfig,
} from "@marketplace/validation/storefront-defaults";
