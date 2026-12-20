"use client";

import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogPresence,
  EmptyState,
  Field,
  Input,
  PageTransition,
  Skeleton,
  pluralize,
  toast,
} from "@marketplace/ui";
import type { Category } from "@marketplace/types";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { FolderTree, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { adminApi } from "../../lib/api";
import { AdminHeading } from "../../components/layout/admin-shell";
import { PageBody } from "../../components/layout/page-body";

const categorySchema = z.object({
  name: z.string().min(2, "Give the category a name.").max(40),
  slug: z
    .string()
    .min(2, "Give the category a URL slug.")
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and hyphens only."),
});

type CategoryInput = z.infer<typeof categorySchema>;

/**
 * Category management.
 *
 * Categories are shared across every storefront, so deleting one affects
 * products that are not ours. Deletion asks for confirmation and names how
 * many products are attached.
 */
export default function CategoriesPage() {
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const queryClient = useQueryClient();

  const categories = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => adminApi.listCategories(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteCategory(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
      toast.success("Category deleted");
      setDeleting(null);
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete the category",
      ),
  });

  const rows = categories.data ?? [];

  return (
    <PageTransition>
      <PageBody>
        <AdminHeading
          title="Categories"
          description="The shared taxonomy every seller assigns their products to."
          actions={
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New category
            </Button>
          }
        />

        {categories.isLoading ? (
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<FolderTree className="h-5 w-5" aria-hidden="true" />}
            title="No categories exist yet"
            description="Sellers cannot classify their products until the platform defines a taxonomy. Create the first category to get started."
            action={
              <Button onClick={() => setCreating(true)}>New category</Button>
            }
          />
        ) : (
          <ul className="mt-6 space-y-2">
            <AnimatePresence initial={false}>
              {rows.map((category) => (
                <motion.li
                  key={category.id}
                  layout
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                >
                  <Card
                    padding="md"
                    className="flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {category.name}
                      </p>
                      <p className="truncate font-mono text-xs text-neutral-500">
                        /{category.slug}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-neutral-500">
                        {pluralize(category.productCount, "product")}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${category.name}`}
                        onClick={() => setDeleting(category)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </Card>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        <CreateDialog open={creating} onClose={() => setCreating(false)} />

        <Dialog
          open={deleting !== null}
          onOpenChange={(open) => !open && setDeleting(null)}
        >
          <DialogPresence open={deleting !== null}>
            <DialogContent
              title="Delete this category?"
              description={
                deleting
                  ? `${pluralize(deleting.productCount, "product")} across the marketplace are classified under "${deleting.name}". They will lose this category.`
                  : undefined
              }
              size="sm"
            >
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setDeleting(null)}>
                  Keep it
                </Button>
                <Button
                  variant="danger"
                  loading={remove.isPending}
                  onClick={() => deleting && remove.mutate(deleting.id)}
                >
                  Delete category
                </Button>
              </div>
            </DialogContent>
          </DialogPresence>
        </Dialog>
      </PageBody>
    </PageTransition>
  );
}

function CreateDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: "", slug: "" },
  });

  const create = useMutation({
    mutationFn: (input: CategoryInput) => adminApi.createCategory(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
      toast.success("Category created");
      form.reset();
      onClose();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not create the category",
      ),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPresence open={open}>
        <DialogContent title="New category" size="sm">
          <form
            onSubmit={form.handleSubmit((values) => create.mutate(values))}
            className="space-y-4"
          >
            <Field label="Name" error={form.formState.errors.name?.message}>
              {(field) => (
                <Input
                  {...field}
                  {...form.register("name")}
                  placeholder="Home & living"
                />
              )}
            </Field>
            <Field
              label="URL slug"
              hint="Appears in marketplace links."
              error={form.formState.errors.slug?.message}
            >
              {(field) => (
                <Input
                  {...field}
                  {...form.register("slug")}
                  placeholder="home-living"
                  className="font-mono"
                />
              )}
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={create.isPending}>
                Create category
              </Button>
            </div>
          </form>
        </DialogContent>
      </DialogPresence>
    </Dialog>
  );
}
