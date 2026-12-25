/** Published CMS text overrides bundled topics; bundled styling is a fallback. */
export function mergeTopics(bundled, published = []) {
  const topics = new Map(bundled.map((topic) => [topic.slug, { ...topic }]));
  for (const topic of published) {
    if (!topic.slug) continue;
    const fallback = topics.get(topic.slug);
    topics.set(topic.slug, {
      ...fallback,
      ...topic,
      title: topic.title || fallback?.title || topic.slug,
      // Clearing the description in Studio must also clear the old bundled text.
      description: topic.description ?? "",
      color: topic.color || fallback?.color || "violet",
    });
  }
  return [...topics.values()];
}
