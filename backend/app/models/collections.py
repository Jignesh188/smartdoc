"""
Official MongoDB Atlas Collection Registry & Relational Schema Map for SmartDoc.

All collections are user-scoped (`user_id` -> `users._id`) and linked via explicit
primary keys (`_id`) and foreign keys (`workspace_id`, `source_id`, `session_id`, `parent_id`).
"""

from __future__ import annotations


class Collections:
    USERS = "users"
    GOOGLE_CHALLENGES = "google_challenges"
    AUTH_SESSIONS = "auth_sessions"
    WORKSPACES = "workspaces"
    SOURCES = "sources"
    DOCUMENT_CHUNKS = "document_chunks"
    RAW_EVIDENCE = "raw_evidence"
    CHAT_SESSIONS = "chat_sessions"
    CHAT_MESSAGES = "chat_messages"
    RATE_LIMITS = "rate_limits"
    PDF_CLEANUP = "pdf_cleanup"
    PDF_PARTS = "pdf_parts"
    PDF_IMAGES = "pdf_images"
