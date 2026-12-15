# Student reader and preview

The resource reader is a responsive exam workbook. It keeps Paper Baobab's brand, uses system serif text for questions, and offers a two-column book spread on wide screens with a single-column option. Phones always use one column. Questions stay visible; worked solutions are optional disclosures with a show/hide-all control. Numbering, part labels, marks, source references, diagrams and source-paper relationships remain attached to their questions. Self-referencing complete-paper links are replaced by useful original-page links.

## Research and design decisions

The publisher's actual public Redspot sample was rendered and inspected. Its running headings, topic hierarchy, question numbers, compact examination references, aligned marks and separation of question, method and solution informed the design. The web reader uses Paper Baobab content and an original responsive implementation. It does not depend on a flattened book-page image for its interface.

- Redspot's official sample: https://www.redspot.com.pk/download/sample/1
- Redspot's topical mathematics description: https://www.redspot.com.pk/o-level-mathematics-topical
- NN/G, in-page navigation: https://www.nngroup.com/articles/in-page-links-content-navigation/
- NN/G, accordion trade-offs: https://www.nngroup.com/articles/accordions-on-desktop/
- W3C, reflow: https://www.w3.org/WAI/WCAG22/Understanding/reflow
- W3C, target sizes: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum

These support navigable long-form content, keeping primary questions visible, revealing supplementary workings on demand, responsive reflow and usable controls. They do not establish a universally best layout or replace testing with real students. The two-column desktop option suits short practice sets; use Single column for long derivations. Print keeps the chosen question/solution state. Download PDF preserves the uploaded original; Save/print produces the current web layout.

## Preview, PDFs and deployment

See [the current operation guide](OPERATIONS.md) for terminal names, private previews, clean printable PDFs, domain detection, extraction correction and deployment. Studio offers Preview student page for published content and Preview unpublished changes for a saved draft. These use the same HTML reader. Student PDF and Uploaded source are separate editor views.
