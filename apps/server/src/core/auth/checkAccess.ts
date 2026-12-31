import type { AccessRequest, Person } from "./types";

/**
 * The only place that decides "may this person do this". Routes and the job
 * service call it; no route compares ids itself.
 */
export function checkAccess(person: Person, request: AccessRequest): boolean {
  if (request.kind === "job") {
    // A row with no owner was made before sign-in existed: admins only.
    return request.ownerId === null
      ? person.role === "admin"
      : request.ownerId === person.id;
  }
  if (request.kind === "generate") {
    return request.mock || !person.mockOnly;
  }
  if (request.kind === "sync") {
    // Syncing is not generating: mock-only accounts sync too. The routes
    // file every document under the session's person, so a person only
    // ever syncs their own.
    return true;
  }
  if (request.kind === "doc") {
    // One person's documents are theirs alone; an admin is no exception.
    return request.ownerId === person.id;
  }
  if (request.kind === "media") {
    // An upload is not a generation: a mock-only account may store files.
    // A file is read by those who hold it; an admin holds only their own.
    return request.action === "upload" || request.holderIds.includes(person.id);
  }
  return person.role === "admin";
}
