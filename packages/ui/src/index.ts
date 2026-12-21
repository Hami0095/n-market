// ---- Utilities ----
export { cn } from "./lib/cn";
export {
  formatMoney,
  formatMoneyCompact,
  pkr,
  discountPercent,
  formatPhone,
  formatDate,
  formatDateTime,
  formatRelative,
  pluralize,
} from "./lib/format";

// ---- Motion ----
export {
  transitions,
  pageVariants,
  popoverVariants,
  modalVariants,
  overlayVariants,
  drawerVariants,
  staggerContainer,
  staggerItem,
  toastVariants,
  collapseVariants,
  pressable,
} from "./motion/variants";
export {
  MotionProvider,
  useOptionalMotion,
  useReducedMotion,
} from "./motion/motion-provider";
export {
  PageTransition,
  Stagger,
  StaggerItem,
  Reveal,
} from "./motion/page-transition";

// ---- Primitives ----
export { Button, buttonVariants } from "./button";
export type { ButtonProps } from "./button";
export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  cardVariants,
} from "./card";
export type { CardProps } from "./card";
export { Badge, badgeVariants } from "./badge";
export type { BadgeProps } from "./badge";
export { Skeleton, LoadingRegion } from "./skeleton";
export { Spinner } from "./spinner";
export { Separator } from "./separator";
export { Avatar, AvatarImage, AvatarFallback, initialsFrom } from "./avatar";
export { EmptyState } from "./empty-state";
export type { EmptyStateProps } from "./empty-state";

// ---- Forms ----
export { Label } from "./label";
export { Input, Textarea } from "./input";
export type { InputProps } from "./input";
export { Field } from "./field";
export type { FieldProps } from "./field";
export { Checkbox, CheckboxField } from "./checkbox";
export { Switch, SwitchRow } from "./switch";
export { RadioGroup, RadioGroupItem, RadioCard } from "./radio-group";
export { Slider } from "./slider";
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectLabel,
} from "./select";

// ---- Overlays ----
export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogPresence,
} from "./dialog";
export type { DialogContentProps } from "./dialog";
export { ConfirmDialog } from "./confirm-dialog";
export {
  Drawer,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerPresence,
} from "./drawer";
export type { DrawerContentProps, DrawerSide } from "./drawer";
export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioItem,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "./dropdown-menu";
export {
  Popover,
  PopoverTrigger,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
} from "./popover";
export {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  Hint,
} from "./tooltip";
export { Tabs, TabsList, TabsTrigger, TabsContent } from "./tabs";
export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "./accordion";
export { Toaster, toast } from "./toast";

// ---- Icons ----
export { InstagramGlyph } from "./icons/instagram";

// ---- Storefront theme engine ----
export {
  THEME_RECIPES,
  THEME_PRESET_OPTIONS,
  FONT_PRESET_LABELS,
  buildStorefrontTheme,
  normaliseHex,
  contrastOn,
} from "./storefront/theme-engine";
export type { ThemeRecipe } from "./storefront/theme-engine";
export {
  StorefrontRoot,
  StoreContainer,
  StoreHeading,
  StoreSection,
  StoreButton,
  StoreHeader,
  StoreFooter,
  presetLabel,
} from "./storefront/storefront-chrome";
export {
  StoreProductCard,
  StorefrontSectionView,
} from "./storefront/storefront-sections";
export type {
  StorefrontProduct,
  StorefrontCategory,
  SectionData,
} from "./storefront/storefront-sections";
export { SectionManager } from "./storefront/section-manager";
export { StorefrontPreview } from "./storefront/storefront-preview";
export { StorefrontDesigner } from "./storefront/storefront-designer";
