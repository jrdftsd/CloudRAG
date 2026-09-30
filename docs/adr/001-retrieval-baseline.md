# ADR 001: Freeze the retrieval baseline

Status: accepted

Use the five dedicated S3 Terraform resource documents at provider v6.66.0,
plus three official AWS S3 Markdown snapshots. Separate immutable upstream
commits from content-addressed snapshots. Preserve original bytes.

Evidence IDs describe source sections, not chunk sizes. Use independent
embedding and generation provider abstractions in later implementation.
Milestone 1 uses Ollama/nomic-embed-text and Qdrant; generation is deferred.

Evaluate evidence-level Hit and Recall before adding generation or UI.
