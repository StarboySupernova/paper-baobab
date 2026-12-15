import React from "react";
import { Button, Card, Stack, Text } from "@sanity/ui";
import { useEditState } from "sanity";
import { getPublishedResourceUrl } from "../../shared/published-link.mjs";
import { useWebsiteUrl } from "./useWebsiteUrl.js";
import DraftPreviewButton from "./DraftPreviewButton.jsx";

export function PublishedResourceCard({ published, siteUrl }) {
  if (!published || !siteUrl) return null;
  let url;
  try {
    url = getPublishedResourceUrl(published, siteUrl);
  } catch {
    return (
      <Card border padding={4} radius={2} tone="caution">
        <Text size={1}>
          Set a valid SANITY_STUDIO_SITE_URL, then restart or rebuild Studio to
          enable the website link.
        </Text>
      </Card>
    );
  }
  if (!url)
    return (
      <Card border padding={4} radius={2} tone="caution">
        <Text size={1}>
          A published record exists, but its approval or URL is not valid for
          the student website. Review it before publishing again.
        </Text>
      </Card>
    );
  return (
    <Card border padding={4} radius={2}>
      <Stack space={3}>
        <Text weight="semibold">Student preview</Text>
        <Button
          as="a"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          text="Preview student page ↗"
          mode="default"
          tone="primary"
          aria-label="Preview the published student page in a new tab"
        />
        <Text size={1} muted style={{ overflowWrap: "anywhere" }}>
          {url}
        </Text>
        <Text size={1} muted>
          Opens the main website exactly as students see it. Draft edits appear
          after review, publication and a website rebuild.
        </Text>
      </Stack>
    </Card>
  );
}

export default function PublishedResourceLink({ documentId }) {
  const websiteUrl = useWebsiteUrl();
  const { published, draft, ready } = useEditState(
    documentId.replace(/^drafts\./, ""),
    "resource",
  );
  if (!ready) return null;
  if (!websiteUrl)
    return (
      <Card border padding={4} tone="caution">
        <Text size={1}>
          Set the main website address in Website settings. This Studio is
          hosted separately, so its domain cannot identify the student website.
        </Text>
      </Card>
    );
  return (
    <Stack space={3}>
      <PublishedResourceCard published={published} siteUrl={websiteUrl} />
      {draft && (
        <Card border padding={4} radius={2}>
          <Stack space={3}>
            <Text weight="semibold">Draft student preview</Text>
            <DraftPreviewButton
              document={draft}
              siteUrl={websiteUrl}
              primary={!published}
            />
            <Text size={1} muted>
              Uses the same reader as the main site. The saved draft is sent
              directly between your browser windows; nothing is published.
            </Text>
          </Stack>
        </Card>
      )}
    </Stack>
  );
}
