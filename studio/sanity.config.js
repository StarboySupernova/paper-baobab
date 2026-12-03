import React from "react";
import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { schemaTypes } from "./schemas/index.js";
import BulkImport from "./components/BulkImport.jsx";
import OriginalView from "./components/OriginalView.jsx";
import {
  Approve,
  RequestReview,
  guardedPublish,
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
              .title("Awaiting client review")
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
                  .filter('_type=="resource" && reviewState=="approved"'),
              ),
            S.divider(),
            ...S.documentTypeListItems(),
          ]),
      defaultDocumentNode: (S, { schemaType }) =>
        schemaType === "resource"
          ? S.document().views([
              S.view.form().title("Edit & review"),
              S.view.component(OriginalView).title("Original PDF"),
            ])
          : S.document(),
    }),
  ],
  schema: { types: schemaTypes },
  document: {
    actions: (prev, context) =>
      context.schemaType === "resource"
        ? [
            RequestReview,
            Approve,
            ...prev
              .filter((x) => !["duplicate", "schedule"].includes(x.action))
              .map((action) =>
                action.action === "publish" ? guardedPublish(action) : action,
              ),
          ]
        : context.schemaType === "importJob"
          ? [RetryJob, ...prev.filter((x) => x.action === "delete")]
          : prev,
  },
});
