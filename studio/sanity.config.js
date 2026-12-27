import React from "react";
import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { schemaTypes } from "./schemas/index.js";
import BulkImport from "./components/BulkImport.jsx";
import OriginalView, { PrintableView } from "./components/OriginalView.jsx";
import ResourceFormInput from "./components/ResourceFormInput.jsx";
import {
  Approve,
  RequestReview,
  guardedPublish,
  OpenPublishedResource,
  RetryJob,
} from "./components/ReviewActions.jsx";
const projectId = process.env.SANITY_STUDIO_PROJECT_ID || "configureme";
export default defineConfig({
  name: "paper-baobab",
  title: "Paper Baobab · Collection editor",
  projectId,
  dataset: process.env.SANITY_STUDIO_DATASET || "production",
  tools: [
    {
      name: "bulk-import",
      title: "Bulk import & digitise",
      component: BulkImport,
    },
  ],
  plugins: [
    structureTool({
      structure: (S) =>
        S.list()
          .title("The collection")
          .items([
            S.listItem()
              .title("Awaiting admin review")
              .child(
                S.documentList()
                  .title("Awaiting review")
                  .filter('_type=="resource" && reviewState=="review"'),
              ),
            S.listItem()
              .title("Original drafts")
              .child(
                S.documentList()
                  .title("Drafts")
                  .filter('_type=="resource" && reviewState=="draft"'),
              ),
            S.listItem()
              .title("Approved resources")
              .child(
                S.documentList()
                  .title("Approved resources")
                  .filter('_type=="resource" && (reviewState=="approved" || publication.version==1)'),
              ),
            S.listItem()
              .title("Website settings")
              .child(
                S.document()
                  .schemaType("websiteSettings")
                  .documentId("website-settings"),
              ),
            S.divider(),
            ...S.documentTypeListItems().filter(
              (item) => !["websiteSettings", "resourceReview"].includes(item.getId()),
            ),
          ]),
      defaultDocumentNode: (S, { schemaType }) =>
        schemaType === "resource"
          ? S.document().views([
              S.view.form().title("Edit & review"),
              S.view.component(PrintableView).title("Student PDF"),
              S.view.component(OriginalView).title("Uploaded source"),
            ])
          : S.document(),
    }),
  ],
  schema: { types: schemaTypes },
  form: { components: { input: ResourceFormInput } },
  document: {
    actions: (prev, context) =>
      context.schemaType === "resource"
        ? [
            Approve,
            RequestReview,
            ...prev
              .filter((x) => !["duplicate", "schedule"].includes(x.action))
              .map((action) =>
                action.action === "publish" ? guardedPublish(action) : action,
              ),
            OpenPublishedResource,
          ]
        : context.schemaType === "resourceReview"
          ? []
          : context.schemaType === "importJob"
          ? [RetryJob, ...prev.filter((x) => x.action === "delete")]
          : prev,
  },
});
