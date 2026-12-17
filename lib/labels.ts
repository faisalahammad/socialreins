import { api } from "@/lib/auth";
import type { Post } from "@/lib/posts";

// A team's post label (brain's /v1/labels): a name and one of a fixed set of colours, put on posts to find them
// again. Owners and admins make them; any member puts them on posts.
export const LABEL_COLORS = ["gray", "red", "orange", "yellow", "green", "teal", "blue", "purple"] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];
export type Label = { id: string; name: string; color: LabelColor };
export const MAX_LABEL_NAME = 30;
// Most labels one post carries (brain's limit).
export const MAX_POST_LABELS = 10;

// The dot's colour. The name beside it is in the page's ink, so the text keeps its contrast in both themes.
export const labelHue: Record<LabelColor, string> = {
  gray: "#6b7280",
  red: "#dc2626",
  orange: "#ea580c",
  yellow: "#ca8a04",
  green: "#16a34a",
  teal: "#0d9488",
  blue: "#2563eb",
  purple: "#9333ea",
};
export const colorName = (c: string) => c[0]!.toUpperCase() + c.slice(1);

export const listLabels = () => api<Label[]>("/v1/labels");
export const createLabel = (l: { name: string; color: LabelColor }) => api<Label>("/v1/labels", "POST", l);
export const updateLabel = (id: string, l: { name: string; color: LabelColor }) => api<Label>(`/v1/labels/${encodeURIComponent(id)}`, "PUT", l);
export const deleteLabel = (id: string) => api(`/v1/labels/${encodeURIComponent(id)}`, "DELETE");
// Sets the labels of a post without editing it: its text, time and approval stay as they are.
export const setPostLabels = (postId: string, label_ids: string[]) => api<Post>(`/v1/posts/${encodeURIComponent(postId)}/labels`, "PUT", { label_ids });

// The labels of a post, by name; none for a brain from before labels.
export const labelsOf = (p: { labels?: Label[] | null }): Label[] => p.labels ?? [];
export const byName = (a: Label, b: Label) => a.name.localeCompare(b.name);
// The labels of a post made for several networks: one set for the whole group, so the union of its versions' (they match unless
// a version was labelled alone through the API).
export const unionLabels = (posts: { labels?: Label[] | null }[]): Label[] => [...new Map(posts.flatMap(labelsOf).map((l) => [l.id, l])).values()].sort(byName);
